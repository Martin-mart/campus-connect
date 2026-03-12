import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { Calendar, Plus, Trash2, Clock, MapPin, Square } from 'lucide-react';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface TimetableRow {
  id: string;
  course_id: string;
  lecturer_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  venue: string | null;
  semester: string | null;
  academic_year: string | null;
  is_active: boolean;
}

interface ActiveSession {
  id: string;
  title: string | null;
  status: string;
  actual_start: string | null;
  lecturer_id: string;
  course_id: string;
}

export function AdminTimetable() {
  const [entries, setEntries] = useState<TimetableRow[]>([]);
  const [courses, setCourses] = useState<{ id: string; code: string; name: string; lecturer_id: string | null }[]>([]);
  const [lecturers, setLecturers] = useState<{ user_id: string; full_name: string }[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    course_id: '', lecturer_id: '', day_of_week: 1,
    start_time: '08:00', end_time: '10:00', venue: '',
    semester: '', academic_year: '',
  });

  useEffect(() => { fetchAll(); }, []);

  async function fetchAll() {
    try {
      const [ttRes, cRes, sessRes] = await Promise.all([
        supabase.from('timetable_entries').select('*').order('day_of_week'),
        supabase.from('courses').select('id, code, name, lecturer_id').order('code'),
        supabase.from('class_sessions').select('id, title, status, actual_start, lecturer_id, course_id').eq('status', 'active'),
      ]);

      setEntries((ttRes.data || []) as TimetableRow[]);
      setCourses(cRes.data || []);
      setActiveSessions((sessRes.data || []) as ActiveSession[]);

      // Fetch lecturers
      const { data: roles } = await supabase.from('user_roles').select('user_id').eq('role', 'lecturer');
      if (roles && roles.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('user_id, full_name').in('user_id', roles.map(r => r.user_id));
        setLecturers(profiles || []);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!formData.course_id) {
      toast({ title: 'Error', description: 'Select a course', variant: 'destructive' });
      return;
    }
    try {
      const course = courses.find(c => c.id === formData.course_id);
      const { error } = await supabase.from('timetable_entries').insert({
        course_id: formData.course_id,
        lecturer_id: formData.lecturer_id || course?.lecturer_id || '',
        day_of_week: formData.day_of_week,
        start_time: formData.start_time,
        end_time: formData.end_time,
        venue: formData.venue || null,
        semester: formData.semester || null,
        academic_year: formData.academic_year || null,
      });
      if (error) throw error;
      toast({ title: 'Success', description: 'Timetable entry created' });
      setDialogOpen(false);
      setFormData({ course_id: '', lecturer_id: '', day_of_week: 1, start_time: '08:00', end_time: '10:00', venue: '', semester: '', academic_year: '' });
      fetchAll();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this timetable entry?')) return;
    const { error } = await supabase.from('timetable_entries').delete().eq('id', id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Deleted', description: 'Timetable entry removed' });
      fetchAll();
    }
  }

  async function handleStopSession(sessionId: string) {
    try {
      const { error } = await supabase.from('class_sessions').update({
        status: 'completed',
        actual_end: new Date().toISOString(),
      }).eq('id', sessionId);
      if (error) throw error;
      toast({ title: 'Session Stopped', description: 'Attendance session has been ended.' });
      fetchAll();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  const getCourseName = (id: string) => {
    const c = courses.find(c => c.id === id);
    return c ? `${c.code} - ${c.name}` : id;
  };
  const getLecturerName = (id: string) => lecturers.find(l => l.user_id === id)?.full_name || '-';

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  }

  return (
    <div className="space-y-6">
      {/* Active Sessions - Admin can stop */}
      {activeSessions.length > 0 && (
        <Card className="border-green-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-green-700">
              <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse" />
              Active Sessions ({activeSessions.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Session</TableHead>
                  <TableHead>Lecturer</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeSessions.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.title || getCourseName(s.course_id)}</TableCell>
                    <TableCell>{getLecturerName(s.lecturer_id)}</TableCell>
                    <TableCell>{s.actual_start ? new Date(s.actual_start).toLocaleTimeString() : '-'}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="destructive" onClick={() => handleStopSession(s.id)}>
                        <Square className="h-3 w-3 mr-1" />
                        Stop
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Timetable Management */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Timetable Management
          </CardTitle>
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Entry
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Lecturer</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Venue</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead className="w-[60px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map(entry => (
                <TableRow key={entry.id}>
                  <TableCell><Badge variant="outline">{DAYS[entry.day_of_week]}</Badge></TableCell>
                  <TableCell className="font-medium">{getCourseName(entry.course_id)}</TableCell>
                  <TableCell>{getLecturerName(entry.lecturer_id)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 text-sm">
                      <Clock className="h-3 w-3" />
                      {entry.start_time?.slice(0, 5)} - {entry.end_time?.slice(0, 5)}
                    </div>
                  </TableCell>
                  <TableCell>
                    {entry.venue ? (
                      <div className="flex items-center gap-1 text-sm"><MapPin className="h-3 w-3" />{entry.venue}</div>
                    ) : '-'}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{entry.semester || '-'}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(entry.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {entries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No timetable entries. Add courses first, then create timetable entries.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Timetable Entry</DialogTitle>
            <DialogDescription>Schedule a course session for the timetable</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <Label>Course *</Label>
              <Select value={formData.course_id || 'none'} onValueChange={(v) => {
                const course = courses.find(c => c.id === v);
                setFormData({ ...formData, course_id: v === 'none' ? '' : v, lecturer_id: course?.lecturer_id || '' });
              }}>
                <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select</SelectItem>
                  {courses.map(c => <SelectItem key={c.id} value={c.id}>{c.code} - {c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Lecturer</Label>
              <Select value={formData.lecturer_id || 'none'} onValueChange={(v) => setFormData({ ...formData, lecturer_id: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="Select lecturer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Use course lecturer</SelectItem>
                  {lecturers.map(l => <SelectItem key={l.user_id} value={l.user_id}>{l.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Day *</Label>
                <Select value={String(formData.day_of_week)} onValueChange={(v) => setFormData({ ...formData, day_of_week: parseInt(v) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DAYS.map((day, i) => <SelectItem key={i} value={String(i)}>{day}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Start Time</Label><Input type="time" value={formData.start_time} onChange={(e) => setFormData({ ...formData, start_time: e.target.value })} /></div>
              <div><Label>End Time</Label><Input type="time" value={formData.end_time} onChange={(e) => setFormData({ ...formData, end_time: e.target.value })} /></div>
            </div>
            <div><Label>Venue</Label><Input value={formData.venue} onChange={(e) => setFormData({ ...formData, venue: e.target.value })} placeholder="Room 101" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Semester</Label><Input value={formData.semester} onChange={(e) => setFormData({ ...formData, semester: e.target.value })} placeholder="Fall 2026" /></div>
              <div><Label>Academic Year</Label><Input value={formData.academic_year} onChange={(e) => setFormData({ ...formData, academic_year: e.target.value })} placeholder="2025-2026" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Create Entry</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
