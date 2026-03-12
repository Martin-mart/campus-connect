import { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { toast } from '@/hooks/use-toast';
import { format, getMonth } from 'date-fns';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  BookOpen,
  Loader2,
  TrendingUp,
} from 'lucide-react';

interface AttendanceSession {
  session_id: string;
  session_title: string | null;
  scheduled_start: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  check_in_time: string | null;
  verification_method: string | null;
  course_code: string;
  course_name: string;
}

interface CourseGroup {
  course_code: string;
  course_name: string;
  semester: string;
  year: number;
  sessions: AttendanceSession[];
  presentCount: number;
  totalCount: number;
  percentage: number;
}

const statusConfig = {
  present: { label: 'Present', icon: CheckCircle2, color: 'text-green-600' },
  absent:  { label: 'Absent',  icon: XCircle,       color: 'text-red-600'   },
  late:    { label: 'Late',    icon: Clock,          color: 'text-amber-600' },
  excused: { label: 'Excused', icon: AlertCircle,   color: 'text-blue-600'  },
};

function getSemester(date: Date): string {
  const month = getMonth(date); // 0-indexed
  return month < 6 ? 'Semester 1 (Jan–Jun)' : 'Semester 2 (Jul–Dec)';
}

function getPercentageBadgeClass(pct: number): string {
  if (pct >= 75) return 'bg-green-500/10 text-green-700 border-green-300';
  if (pct >= 50) return 'bg-amber-500/10 text-amber-700 border-amber-300';
  return 'bg-red-500/10 text-red-700 border-red-300';
}

export default function StudentAttendance() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');

  useEffect(() => {
    fetchMyAttendance();
    const channel = supabase
      .channel('student_attendance_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_records' }, () => {
        fetchMyAttendance();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  async function fetchMyAttendance() {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('attendance_records')
        .select(`
          session_id,
          status,
          check_in_time,
          verification_method,
          class_sessions (
            title,
            scheduled_start,
            courses ( code, name )
          )
        `)
        .eq('student_id', user.id)
        .order('class_sessions(scheduled_start)', { ascending: false });

      if (error) throw error;

      const mapped: AttendanceSession[] = (data || []).map((r: any) => ({
        session_id: r.session_id,
        session_title: r.class_sessions?.title ?? null,
        scheduled_start: r.class_sessions?.scheduled_start ?? '',
        status: r.status,
        check_in_time: r.check_in_time,
        verification_method: r.verification_method,
        course_code: r.class_sessions?.courses?.code ?? 'Unknown',
        course_name: r.class_sessions?.courses?.name ?? 'Unknown Course',
      }));
      setSessions(mapped);
    } catch (err) {
      console.error('Error fetching attendance:', err);
      toast({ title: 'Error', description: 'Failed to load attendance.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  // Build unique year and semester lists for filters
  const availableYears = useMemo(() => {
    const years = new Set(sessions.map(s => new Date(s.scheduled_start).getFullYear()));
    return Array.from(years).sort((a, b) => b - a);
  }, [sessions]);

  // Group into CourseGroup objects
  const groupedCourses = useMemo((): CourseGroup[] => {
    const map = new Map<string, CourseGroup>();

    for (const s of sessions) {
      if (!s.scheduled_start) continue;
      const date = new Date(s.scheduled_start);
      const year = date.getFullYear();
      const semester = getSemester(date);
      const key = `${s.course_code}||${semester}||${year}`;

      if (!map.has(key)) {
        map.set(key, {
          course_code: s.course_code,
          course_name: s.course_name,
          semester,
          year,
          sessions: [],
          presentCount: 0,
          totalCount: 0,
          percentage: 0,
        });
      }
      const group = map.get(key)!;
      group.sessions.push(s);
      group.totalCount++;
      if (s.status === 'present' || s.status === 'late') group.presentCount++;
    }

    // Compute percentages
    for (const g of map.values()) {
      g.percentage = g.totalCount > 0 ? Math.round((g.presentCount / g.totalCount) * 100) : 0;
    }

    return Array.from(map.values()).sort((a, b) =>
      b.year - a.year || b.semester.localeCompare(a.semester) || a.course_code.localeCompare(b.course_code)
    );
  }, [sessions]);

  const filteredGroups = useMemo(() =>
    groupedCourses.filter(g => {
      const yearOk = yearFilter === 'all' || g.year.toString() === yearFilter;
      const semOk  = semesterFilter === 'all' || g.semester === semesterFilter;
      return yearOk && semOk;
    }),
  [groupedCourses, yearFilter, semesterFilter]);

  const overallPct = useMemo(() => {
    const total   = sessions.length;
    const present = sessions.filter(s => s.status === 'present' || s.status === 'late').length;
    return total > 0 ? Math.round((present / total) * 100) : 0;
  }, [sessions]);

  function toggleExpand(key: string) {
    setExpandedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-accent" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Attendance</h1>
          <p className="text-muted-foreground">Your attendance record grouped by course and semester.</p>
        </div>

        {/* Overall Summary */}
        {sessions.length > 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-2 rounded-lg bg-accent/10">
                  <TrendingUp className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Overall Rate</p>
                  <p className="text-2xl font-bold">{overallPct}%</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-2 rounded-lg bg-green-500/10">
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Present / Total</p>
                  <p className="text-2xl font-bold">
                    {sessions.filter(s => s.status === 'present' || s.status === 'late').length}
                    <span className="text-base font-normal text-muted-foreground"> / {sessions.length}</span>
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center gap-4">
                <div className="p-2 rounded-lg bg-primary/10">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Courses Tracked</p>
                  <p className="text-2xl font-bold">{groupedCourses.length}</p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Years</SelectItem>
              {availableYears.map(y => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={semesterFilter} onValueChange={setSemesterFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Semester" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Semesters</SelectItem>
              <SelectItem value="Semester 1 (Jan–Jun)">Semester 1 (Jan–Jun)</SelectItem>
              <SelectItem value="Semester 2 (Jul–Dec)">Semester 2 (Jul–Dec)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Course Cards */}
        {filteredGroups.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16">
              <BookOpen className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold">No Attendance Records</h3>
              <p className="text-muted-foreground text-center max-w-md mt-1">
                Your attendance records will appear here after sessions are held and marked.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredGroups.map(group => {
              const key = `${group.course_code}||${group.semester}||${group.year}`;
              const isExpanded = expandedKeys.has(key);
              return (
                <Card key={key} className="overflow-hidden">
                  <button
                    className="w-full text-left"
                    onClick={() => toggleExpand(key)}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          {isExpanded
                            ? <ChevronDown className="h-5 w-5 text-muted-foreground shrink-0" />
                            : <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                          }
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="secondary" className="font-mono shrink-0">{group.course_code}</Badge>
                              <span className="font-semibold truncate">{group.course_name}</span>
                            </div>
                            <p className="text-sm text-muted-foreground mt-0.5">
                              {group.semester} · {group.year} · {group.totalCount} sessions
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {/* Progress bar */}
                          <div className="hidden sm:flex flex-col items-end gap-1">
                            <div className="flex items-center gap-2">
                              <div className="w-28 bg-muted rounded-full h-2 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    group.percentage >= 75
                                      ? 'bg-green-500'
                                      : group.percentage >= 50
                                      ? 'bg-amber-500'
                                      : 'bg-red-500'
                                  }`}
                                  style={{ width: `${group.percentage}%` }}
                                />
                              </div>
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className={`text-sm font-bold min-w-[3.5rem] justify-center ${getPercentageBadgeClass(group.percentage)}`}
                          >
                            {group.percentage}%
                          </Badge>
                          <span className="text-sm text-muted-foreground whitespace-nowrap">
                            {group.presentCount}/{group.totalCount}
                          </span>
                        </div>
                      </div>
                    </CardHeader>
                  </button>

                  {/* Expanded sessions */}
                  {isExpanded && (
                    <CardContent className="pt-0">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Session</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Method</TableHead>
                            <TableHead>Check-in</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {group.sessions.map(s => {
                            const cfg = statusConfig[s.status];
                            const Icon = cfg.icon;
                            return (
                              <TableRow key={s.session_id}>
                                <TableCell className="text-sm">
                                  {s.scheduled_start
                                    ? format(new Date(s.scheduled_start), 'MMM d, yyyy')
                                    : '-'}
                                </TableCell>
                                <TableCell className="text-sm max-w-[160px] truncate">
                                  {s.session_title || 'Class Session'}
                                </TableCell>
                                <TableCell>
                                  <div className={`flex items-center gap-1.5 text-sm font-medium ${cfg.color}`}>
                                    <Icon className="h-3.5 w-3.5" />
                                    {cfg.label}
                                  </div>
                                </TableCell>
                                <TableCell className="text-sm capitalize text-muted-foreground">
                                  {s.verification_method || 'N/A'}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {s.check_in_time
                                    ? format(new Date(s.check_in_time), 'h:mm a')
                                    : '-'}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
