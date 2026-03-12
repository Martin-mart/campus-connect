import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Calendar, Clock, MapPin, Plus, Trash2, Edit } from 'lucide-react';
import type { Course, Program } from '@/types/database';

interface TimetableEntry {
  id: string;
  course_id: string;
  lecturer_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  venue: string | null;
  semester: string | null;
  academic_year: string | null;
  course?: Course;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminTimetable() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  
  // Filters
  const [selectedProgram, setSelectedProgram] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedSemester, setSelectedSemester] = useState<string>('Semester 1');

  // Dialogs
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);

  // Form
  const [formData, setFormData] = useState({
    program_id: '',
    year_of_study: '1',
    course_id: '',
    day_of_week: '1',
    start_time: '08:00',
    end_time: '10:00',
    venue: '',
    semester: 'Semester 1',
    academic_year: '2024-2025',
  });

  useEffect(() => {
    fetchPrograms();
    fetchEntries();
    fetchCourses();
  }, []);

  const fetchPrograms = async () => {
    const { data } = await supabase.from('programs').select('*').order('name');
    if (data) setPrograms(data);
  };

  const fetchCourses = async () => {
    const { data } = await supabase.from('courses').select('*');
    if (data) setCourses(data);
  };

  const fetchEntries = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('timetable_entries')
        .select(`
          *,
          course:course_id (*)
        `)
        .eq('is_active', true);
      
      if (error) throw error;
      setEntries(data as unknown as TimetableEntry[] || []);
    } catch (error) {
      console.error(error);
      toast({ title: 'Error', description: 'Failed to fetch timetable', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // Filtered Logic
  const filteredEntries = entries.filter(entry => {
    const course = entry.course;
    if (!course) return false;

    // Filter by Program
    if (selectedProgram !== 'all') {
      if (course.program_id !== selectedProgram) return false;
    }

    // Filter by Year
    if (selectedYear !== 'all') {
      if (String(course.year_of_study) !== selectedYear) return false;
    }

    // Filter by Semester
    if (selectedSemester !== 'all') {
        // Use entry semester if available, fallback to course? usually entry has semester
        if ((entry.semester || course.semester) !== selectedSemester) return false;
    }

    return true;
  });

  const getFilteredCoursesForForm = () => {
     // Filter courses based on selected program and year in the form
     return courses.filter(c => {
         const progMatch = formData.program_id === 'general' ? !c.program_id : c.program_id === formData.program_id;
         const yearMatch = String(c.year_of_study) === formData.year_of_study;
         return progMatch && yearMatch;
     });
  };

  const handleSubmit = async () => {
    if (!formData.course_id) {
        toast({ title: 'Error', description: 'Please select a course', variant: 'destructive' });
        return;
    }
    
    setIsSubmitting(true);
    try {
        const payload = {
            course_id: formData.course_id,
            day_of_week: parseInt(formData.day_of_week),
            start_time: formData.start_time,
            end_time: formData.end_time,
            venue: formData.venue,
            semester: formData.semester,
            academic_year: formData.academic_year,
            is_active: true
        };

        if (editingEntry) {
            const { error } = await supabase.from('timetable_entries').update(payload).eq('id', editingEntry.id);
            if (error) throw error;
            toast({ title: 'Success', description: 'Entry updated' });
        } else {
            const { error } = await supabase.from('timetable_entries').insert(payload);
            if (error) throw error;
            toast({ title: 'Success', description: 'Entry created' });
        }
        setIsDialogOpen(false);
        fetchEntries();
    } catch (error: any) {
        toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
      if (!confirm('Are you sure you want to delete this entry?')) return;
      try {
          const { error } = await supabase.from('timetable_entries').delete().eq('id', id);
          if (error) throw error;
          toast({ title: 'Success', description: 'Entry deleted' });
          fetchEntries();
      } catch (error: any) {
          toast({ title: 'Error', description: error.message, variant: 'destructive' });
      }
  };

  const openEdit = (entry: TimetableEntry) => {
      setEditingEntry(entry);
      setFormData({
          program_id: entry.course?.program_id || 'general',
          year_of_study: String(entry.course?.year_of_study || '1'),
          course_id: entry.course_id,
          day_of_week: String(entry.day_of_week),
          start_time: entry.start_time,
          end_time: entry.end_time,
          venue: entry.venue || '',
          semester: entry.semester || 'Semester 1',
          academic_year: entry.academic_year || '2024-2025',
      });
      setIsDialogOpen(true);
  };

  const openCreate = () => {
      setEditingEntry(null);
      setFormData({
        program_id: selectedProgram !== 'all' ? selectedProgram : '',
        year_of_study: selectedYear !== 'all' ? selectedYear : '1',
        course_id: '',
        day_of_week: '1',
        start_time: '08:00',
        end_time: '10:00',
        venue: '',
        semester: selectedSemester !== 'all' ? selectedSemester : 'Semester 1',
        academic_year: '2024-2025',
      });
      setIsDialogOpen(true);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
                <h1 className="text-3xl font-bold">Admin Timetable</h1>
                <p className="text-muted-foreground">Manage and view master schedule</p>
            </div>
            <Button onClick={openCreate} className="bg-primary"><Plus className="mr-2 h-4 w-4" /> Add Entry</Button>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4 bg-card p-4 rounded-lg border shadow-sm">
            <div className="space-y-1 flex-1">
                <Label>Program</Label>
                <Select value={selectedProgram} onValueChange={setSelectedProgram}>
                    <SelectTrigger><SelectValue placeholder="All Programs" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Programs</SelectItem>
                        {programs.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-1 w-[150px]">
                <Label>Year</Label>
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger><SelectValue placeholder="All Years" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {[1, 2, 3, 4, 5, 6].map(y => <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-1 w-[180px]">
                <Label>Semester</Label>
                <Select value={selectedSemester} onValueChange={setSelectedSemester}>
                    <SelectTrigger><SelectValue placeholder="Semester" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Semesters</SelectItem>
                        <SelectItem value="Semester 1">Semester 1</SelectItem>
                        <SelectItem value="Semester 2">Semester 2</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>

        <div className="overflow-x-auto">
            <div className="min-w-[1000px] border rounded-lg bg-card shadow-sm">
                <div className="grid grid-cols-8 divide-x border-b bg-muted/50">
                    <div className="p-3 text-sm font-medium text-center text-muted-foreground">Time</div>
                    {DAYS.map((day, i) => i > 0 && (
                        <div key={day} className="p-3 text-sm font-medium text-center text-muted-foreground">{day}</div>
                    ))}
                    <div className="hidden"></div> {/* Correct grid count */}
                </div>
                
                {/* Simple Vertical Stack for now, or true Time Grid? 
                    Let's do a grouped by day vertical list for simplicity in "Professional View" request context usually means seeing it clearly. 
                    But User asked for "Professional Timetable". A grid is best.
                */}
                <div className="divide-y">
                     {/* 
                       A true time grid is complex to render dynamically. 
                       Lets render Day columns. 
                     */}
                     <div className="grid grid-cols-8 divide-x min-h-[600px]">
                        {/* Time Labels Column */}
                        <div className="bg-muted/10">
                            {Array.from({ length: 13 }).map((_, i) => {
                                const hour = i + 7; // 7am to 7pm
                                return (
                                    <div key={hour} className="h-20 border-b text-xs text-muted-foreground p-2 text-right">
                                        {hour > 12 ? hour - 12 : hour} {hour >= 12 ? 'PM' : 'AM'}
                                    </div>
                                );
                            })}
                        </div>
                        
                        {/* Days Columns */}
                        {DAYS.map((day, dayIndex) => {
                            if (dayIndex === 0) return null; // Skip Sunday for standard view
                            const dayEntries = filteredEntries.filter(e => e.day_of_week === dayIndex);
                            
                            return (
                                <div key={day} className="relative bg-background">
                                    {/* Grid Lines */}
                                    {Array.from({ length: 13 }).map((_, i) => (
                                        <div key={i} className="h-20 border-b border-dashed border-muted/30" />
                                    ))}
                                    
                                    {/* Entries */}
                                    {dayEntries.map(entry => {
                                        const startHour = parseInt(entry.start_time.split(':')[0]);
                                        const startMin = parseInt(entry.start_time.split(':')[1]);
                                        const endHour = parseInt(entry.end_time.split(':')[0]);
                                        const endMin = parseInt(entry.end_time.split(':')[1]);
                                        
                                        // Calculate position: 7am is top (0).
                                        // One hour = 80px (h-20)
                                        const top = ((startHour - 7) * 80) + ((startMin / 60) * 80);
                                        const height = (((endHour * 60 + endMin) - (startHour * 60 + startMin)) / 60) * 80;

                                        return (
                                            <div
                                                key={entry.id}
                                                className="absolute left-1 right-1 rounded-md p-2 text-xs border bg-accent/10 border-accent/20 hover:bg-accent/20 cursor-pointer overflow-hidden z-10 shadow-sm transition-all"
                                                style={{ top: `${top}px`, height: `${height}px` }}
                                                onClick={() => openEdit(entry)}
                                            >
                                                <div className="font-semibold truncate text-accent-foreground">{entry.course?.code}</div>
                                                <div className="truncate text-muted-foreground scale-90 origin-top-left">{entry.venue}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}
                     </div>
                </div>
            </div>
        </div>

        {/* Create/Edit Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{editingEntry ? 'Edit Schedule' : 'New Schedule'}</DialogTitle>
                    <DialogDescription>Define the time and location for this course.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Program</Label>
                            <Select value={formData.program_id} onValueChange={(v) => {
                                setFormData({ ...formData, program_id: v, course_id: '' }); // Reset course on program change
                            }}>
                                <SelectTrigger><SelectValue placeholder="Select Program" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="general">General / No Program</SelectItem>
                                    {programs.map(p => <SelectItem key={p.id} value={p.id}>{p.code}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Year</Label>
                            <Select value={formData.year_of_study} onValueChange={(v) => {
                                setFormData({ ...formData, year_of_study: v, course_id: '' });
                            }}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {[1, 2, 3, 4, 5, 6].map(y => <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Course *</Label>
                        <Select value={formData.course_id} onValueChange={(v) => setFormData({ ...formData, course_id: v })}>
                            <SelectTrigger><SelectValue placeholder={formData.program_id ? "Select Course" : "Select Program & Year first"} /></SelectTrigger>
                            <SelectContent>
                                {getFilteredCoursesForForm().map(c => (
                                    <SelectItem key={c.id} value={c.id}>{c.code} - {c.name}</SelectItem>
                                ))}
                                {getFilteredCoursesForForm().length === 0 && <SelectItem value="none" disabled>No courses found for selection</SelectItem>}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Day</Label>
                            <Select value={formData.day_of_week} onValueChange={(v) => setFormData({ ...formData, day_of_week: v })}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {DAYS.map((d, i) => i > 0 && <SelectItem key={i} value={String(i)}>{d}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2"><Label>Venue</Label><Input value={formData.venue} onChange={e => setFormData({...formData, venue: e.target.value})} placeholder="Room 101" /></div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>Start</Label><Input type="time" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} /></div>
                        <div className="space-y-2"><Label>End</Label><Input type="time" value={formData.end_time} onChange={e => setFormData({...formData, end_time: e.target.value})} /></div>
                    </div>
                </div>
                <DialogFooter className="flex justify-between sm:justify-between">
                    {editingEntry ? (
                        <Button variant="destructive" type="button" onClick={() => handleDelete(editingEntry.id)}><Trash2 className="h-4 w-4 mr-2" /> Delete</Button>
                    ) : <div></div>}
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? 'Saving...' : 'Save'}</Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
