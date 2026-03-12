import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Calendar, Clock, MapPin, BookOpen, Loader2 } from 'lucide-react';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface TimetableRow {
  id: string;
  course_id: string;
  course_code: string;
  course_name: string;
  lecturer_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  venue: string | null;
  semester: string | null;
}

export default function MyTimetable() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<TimetableRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) fetchTimetable();
  }, [user]);

  async function fetchTimetable() {
    try {
      // 1. Get the student's enrolled course IDs from manaual enrollments
      const { data: enrollments } = await supabase
        .from('course_enrollments')
        .select('course_id')
        .eq('student_id', user!.id)
        .eq('status', 'active');

      let courseIds = enrollments?.map(e => e.course_id) || [];

      // Only use the explicitly enrolled courses to strictly adhere to admin assignments
      if (courseIds.length === 0) {
        setEntries([]);
        setLoading(false);
        return;
      }

      if (courseIds.length === 0) {
        setEntries([]);
        setLoading(false);
        return;
      }

      // Get timetable entries for those courses
      const { data: ttData } = await supabase
        .from('timetable_entries')
        .select('*')
        .in('course_id', courseIds)
        .eq('is_active', true)
        .order('day_of_week');

      if (!ttData || ttData.length === 0) {
        setEntries([]);
        setLoading(false);
        return;
      }

      // Get course details Includes program details if needed for display
      const { data: courses } = await supabase
        .from('courses')
        .select('id, code, name, lecturer_id')
        .in('id', courseIds);

      // Get lecturer names
      const lecturerIds = [...new Set((ttData || []).map(t => t.lecturer_id).filter(Boolean))];
      let lecturerMap: Record<string, string> = {};
      if (lecturerIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, full_name')
          .in('user_id', lecturerIds);
        lecturerMap = Object.fromEntries((profiles || []).map(p => [p.user_id, p.full_name]));
      }

      const courseMap = Object.fromEntries((courses || []).map(c => [c.id, c]));

      const rows: TimetableRow[] = (ttData || []).map(t => {
        const course = courseMap[t.course_id];
        return {
          id: t.id,
          course_id: t.course_id,
          course_code: course?.code || '',
          course_name: course?.name || '',
          lecturer_name: lecturerMap[t.lecturer_id] || '-',
          day_of_week: t.day_of_week,
          start_time: t.start_time,
          end_time: t.end_time,
          venue: t.venue,
          semester: t.semester,
        };
      });

      setEntries(rows);
    } catch (error) {
      console.error('Error fetching timetable:', error);
    } finally {
      setLoading(false);
    }
  }

  // Group by day
  const grouped = DAYS.map((day, i) => ({
    day,
    index: i,
    items: entries.filter(e => e.day_of_week === i).sort((a, b) => a.start_time.localeCompare(b.start_time)),
  })).filter(g => g.items.length > 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Timetable</h1>
          <p className="text-muted-foreground">Your weekly class schedule based on enrolled courses</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : entries.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground font-medium">No timetable entries found</p>
              <p className="text-sm text-muted-foreground mt-1">You may not be enrolled in any courses yet, or the timetable hasn't been set up.</p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Card grid view */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {entries.map(entry => (
                <Card key={entry.id} className="border-l-4 border-l-primary transition-shadow hover:shadow-md">
                  <CardContent className="pt-4 pb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-mono text-xs">{entry.course_code}</Badge>
                      <Badge variant="secondary" className="text-xs">{DAYS[entry.day_of_week]}</Badge>
                    </div>
                    <p className="font-semibold text-sm leading-tight">{entry.course_name}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      <span>{entry.start_time.slice(0, 5)} – {entry.end_time.slice(0, 5)}</span>
                    </div>
                    {entry.venue && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        <span>{entry.venue}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <BookOpen className="h-3 w-3" />
                      <span>{entry.lecturer_name}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Table view grouped by day */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Calendar className="h-5 w-5" />
                  Weekly Schedule
                </CardTitle>
              </CardHeader>
              <CardContent>
                {grouped.map(g => (
                  <div key={g.index} className="mb-4 last:mb-0">
                    <h3 className="font-semibold text-sm text-primary mb-2">{g.day}</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[100px]">Time</TableHead>
                          <TableHead>Course</TableHead>
                          <TableHead>Lecturer</TableHead>
                          <TableHead>Venue</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {g.items.map(item => (
                          <TableRow key={item.id}>
                            <TableCell className="font-mono text-xs">{item.start_time.slice(0, 5)} – {item.end_time.slice(0, 5)}</TableCell>
                            <TableCell>
                              <span className="font-mono text-xs text-muted-foreground mr-1">{item.course_code}</span>
                              <span className="text-sm">{item.course_name}</span>
                            </TableCell>
                            <TableCell className="text-sm">{item.lecturer_name}</TableCell>
                            <TableCell className="text-sm">{item.venue || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
