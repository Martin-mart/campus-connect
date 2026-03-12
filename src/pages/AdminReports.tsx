import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { Navigate } from 'react-router-dom';
import { BarChart3, Download, Users, BookOpen, Calendar, TrendingUp, Filter, X } from 'lucide-react';
import { AttendanceChart } from '@/components/dashboard/AttendanceChart';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';

interface ReportData {
  totalSessions: number;
  totalAttendance: number;
  averageRate: number;
  courseBreakdown: { course: string; sessions: number; rate: number }[];
  recentRecords: { date: string; course: string; present: number; absent: number; status: string }[];
}

interface CourseOption { id: string; code: string; name: string; }
interface ProgramOption { id: string; name: string; }

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);

function getSemesterRange(year: number, semester: string): { gte: string; lte: string } | null {
  if (semester === 'sem1') {
    return { gte: `${year}-01-01T00:00:00Z`, lte: `${year}-06-30T23:59:59Z` };
  }
  if (semester === 'sem2') {
    return { gte: `${year}-07-01T00:00:00Z`, lte: `${year}-12-31T23:59:59Z` };
  }
  return { gte: `${year}-01-01T00:00:00Z`, lte: `${year}-12-31T23:59:59Z` };
}

export default function AdminReports() {
  const { isAdmin, loading: roleLoading } = useUserRole();

  // Filters
  const [yearFilter, setYearFilter]       = useState<string>(CURRENT_YEAR.toString());
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [programFilter, setProgramFilter]  = useState<string>('all');
  const [courseFilter, setCourseFilter]    = useState<string>('all');

  // Options
  const [programs, setPrograms]  = useState<ProgramOption[]>([]);
  const [courses, setCourses]    = useState<CourseOption[]>([]);

  // Report data
  const [data, setData] = useState<ReportData>({
    totalSessions: 0, totalAttendance: 0, averageRate: 0,
    courseBreakdown: [], recentRecords: [],
  });
  const [chartData, setChartData] = useState<{ date: string; attendance: number; total: number }[]>([]);
  const [loading, setLoading] = useState(true);

  // Load programs on mount
  useEffect(() => {
    if (!isAdmin) return;
    supabase.from('programs').select('id, name').order('name').then(({ data }) => {
      setPrograms(data || []);
    });
  }, [isAdmin]);

  // Load courses when program changes
  useEffect(() => {
    if (!isAdmin) return;
    let query = supabase.from('courses').select('id, code, name').order('code');
    if (programFilter !== 'all') query = query.eq('program_id', programFilter);
    query.then(({ data }) => setCourses(data || []));
    setCourseFilter('all'); // reset course when program changes
  }, [isAdmin, programFilter]);

  // Fetch report when any filter changes
  useEffect(() => {
    if (isAdmin) fetchReports();
  }, [isAdmin, yearFilter, semesterFilter, programFilter, courseFilter]);

  async function fetchReports() {
    setLoading(true);
    try {
      const year = parseInt(yearFilter);
      const semRange = getSemesterRange(year, semesterFilter);

      // Build sessions query
      let sessionsQuery = supabase
        .from('class_sessions')
        .select('id, title, scheduled_start, status, course_id')
        .order('scheduled_start', { ascending: false });

      if (semRange) {
        sessionsQuery = sessionsQuery
          .gte('scheduled_start', semRange.gte)
          .lte('scheduled_start', semRange.lte);
      }

      // Filter by course if selected
      if (courseFilter !== 'all') {
        sessionsQuery = sessionsQuery.eq('course_id', courseFilter);
      } else if (programFilter !== 'all') {
        // Filter by all courses in this program
        const courseIds = courses.map(c => c.id);
        if (courseIds.length > 0) {
          sessionsQuery = sessionsQuery.in('course_id', courseIds);
        }
      }

      const { data: sessions, error: sessionsErr } = await sessionsQuery;
      if (sessionsErr) throw sessionsErr;

      // Fetch attendance records
      const sessionIds = (sessions || []).map(s => s.id);
      let records: any[] = [];
      if (sessionIds.length > 0) {
        const { data: att, error: attErr } = await supabase
          .from('attendance_records')
          .select('*')
          .in('session_id', sessionIds);
        if (attErr) throw attErr;
        records = att || [];
      }

      const presentCount = records.filter(r => r.status === 'present' || r.status === 'late').length;
      const totalCount   = records.length;
      const rate         = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

      // Course breakdown
      const courseMap = new Map<string, { sessions: number; present: number; total: number }>();
      for (const session of sessions || []) {
        const label = session.title || 'Unknown';
        if (!courseMap.has(label)) courseMap.set(label, { sessions: 0, present: 0, total: 0 });
        const c = courseMap.get(label)!;
        c.sessions++;
        const sr = records.filter(r => r.session_id === session.id);
        c.total   += sr.length;
        c.present += sr.filter(r => r.status === 'present' || r.status === 'late').length;
      }
      const courseBreakdown = Array.from(courseMap.entries()).map(([course, v]) => ({
        course,
        sessions: v.sessions,
        rate: v.total > 0 ? Math.round((v.present / v.total) * 100) : 0,
      }));

      // Chart data — group by week or month depending on range
      const semLabel = semesterFilter === 'sem1' ? 'Semester 1' : semesterFilter === 'sem2' ? 'Semester 2' : 'Full Year';
      const monthsInRange = semesterFilter === 'all' ? 12 : 6;
      const startMonth = semesterFilter === 'sem2' ? 6 : 0;
      const dayMap = new Map<string, { present: number; absent: number }>();
      for (let m = 0; m < monthsInRange; m++) {
        const d = format(new Date(year, startMonth + m, 1), 'MMM yy');
        dayMap.set(d, { present: 0, absent: 0 });
      }
      for (const r of records) {
        const d = format(new Date(r.created_at), 'MMM yy');
        if (dayMap.has(d)) {
          const entry = dayMap.get(d)!;
          if (r.status === 'present' || r.status === 'late') entry.present++;
          else entry.absent++;
        }
      }
      setChartData(Array.from(dayMap.entries()).map(([date, v]) => ({
        date,
        attendance: v.present,
        total: v.present + v.absent,
      })));

      // Recent session records
      const recentRecords = (sessions || []).slice(0, 15).map(s => {
        const sr = records.filter(r => r.session_id === s.id);
        const p  = sr.filter(r => r.status === 'present' || r.status === 'late').length;
        return {
          date: format(new Date(s.scheduled_start), 'PP'),
          course: s.title || 'N/A',
          present: p,
          absent: sr.length - p,
          status: s.status,
        };
      });

      setData({ totalSessions: (sessions || []).length, totalAttendance: totalCount, averageRate: rate, courseBreakdown, recentRecords });
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    setYearFilter(CURRENT_YEAR.toString());
    setSemesterFilter('all');
    setProgramFilter('all');
    setCourseFilter('all');
  }

  function exportCSV() {
    const rows = [
      ['Date', 'Course', 'Present', 'Absent', 'Status'],
      ...data.recentRecords.map(r => [r.date, r.course, r.present.toString(), r.absent.toString(), r.status]),
    ];
    const csv  = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `attendance_report_${yearFilter}_${semesterFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (roleLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const hasActiveFilters =
    yearFilter !== CURRENT_YEAR.toString() ||
    semesterFilter !== 'all' ||
    programFilter !== 'all' ||
    courseFilter !== 'all';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Reports &amp; Analytics</h1>
            <p className="text-muted-foreground">Attendance data and insights across the institution.</p>
          </div>
          <Button variant="outline" onClick={exportCSV}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>

        {/* Filter Bar */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4" />
              Filters
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters} className="ml-auto h-7 px-2 text-xs">
                  <X className="h-3 w-3 mr-1" /> Reset
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Year */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Year</label>
                <Select value={yearFilter} onValueChange={setYearFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {YEAR_OPTIONS.map(y => (
                      <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Semester */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Semester</label>
                <Select value={semesterFilter} onValueChange={setSemesterFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Both Semesters</SelectItem>
                    <SelectItem value="sem1">Semester 1 (Jan–Jun)</SelectItem>
                    <SelectItem value="sem2">Semester 2 (Jul–Dec)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Program */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Program</label>
                <Select value={programFilter} onValueChange={setProgramFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All Programs" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Programs</SelectItem>
                    {programs.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Course */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Course</label>
                <Select value={courseFilter} onValueChange={setCourseFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All Courses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Courses</SelectItem>
                    {courses.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.code} — {c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { label: 'Total Sessions',      value: data.totalSessions,           icon: Calendar,    },
            { label: 'Attendance Records',  value: data.totalAttendance,          icon: Users,       },
            { label: 'Average Rate',        value: `${data.averageRate}%`,        icon: TrendingUp,  },
            { label: 'Active Courses',      value: data.courseBreakdown.length,   icon: BookOpen,    },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <Icon className="h-8 w-8 text-accent" />
                  <div>
                    <p className="text-2xl font-bold">{loading ? '—' : value}</p>
                    <p className="text-sm text-muted-foreground">{label}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Chart */}
        <AttendanceChart
          data={chartData}
          title={`Attendance Trend — ${yearFilter}${semesterFilter !== 'all' ? ` ${semesterFilter === 'sem1' ? 'Sem 1' : 'Sem 2'}` : ''}`}
        />

        {/* Course Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Course Breakdown</CardTitle>
            <CardDescription>Attendance rates by course for the selected period</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Sessions</TableHead>
                  <TableHead>Attendance Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.courseBreakdown.map((row, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{row.course}</TableCell>
                    <TableCell>{row.sessions}</TableCell>
                    <TableCell>
                      <Badge variant={row.rate >= 75 ? 'default' : row.rate >= 50 ? 'secondary' : 'destructive'}>
                        {row.rate}%
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data.courseBreakdown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                      No data for the selected filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Recent Sessions */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Present</TableHead>
                  <TableHead>Absent</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentRecords.map((row, i) => (
                  <TableRow key={i}>
                    <TableCell>{row.date}</TableCell>
                    <TableCell>{row.course}</TableCell>
                    <TableCell className="text-green-600">{row.present}</TableCell>
                    <TableCell className="text-red-600">{row.absent}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === 'completed' ? 'default' : 'secondary'}>{row.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {data.recentRecords.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No sessions in the selected period.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}