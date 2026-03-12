import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useUserRole } from '@/hooks/useUserRole';
import { BookOpen, Plus, Search, Users, Calendar, Loader2, Clock, MapPin, Building2, GraduationCap } from 'lucide-react';
import type { Course, Program, Department } from '@/types/database';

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
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Courses() {
  const { user } = useAuth();
  const { isAdmin, isLecturer, isStudent } = useUserRole();
  const { toast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTimetableDialogOpen, setIsTimetableDialogOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [lecturers, setLecturers] = useState<{ user_id: string; full_name: string }[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [newCourse, setNewCourse] = useState({
    code: '', name: '', description: '', department: '', credits: 3, semester: '', academic_year: '', max_students: 50, lecturer_id: '',
    program_id: '', year_of_study: 1
  });

  const [newTimetable, setNewTimetable] = useState({
    day_of_week: 1, start_time: '08:00', end_time: '10:00', venue: '', semester: '', academic_year: '', lecturer_id: '',
  });

  useEffect(() => { 
    fetchCourses(); 
    fetchLecturers();
    fetchPrograms();
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
      const { data } = await supabase.from('departments').select('*').order('name');
      if (data) setDepartments(data);
  };

  const fetchPrograms = async () => {
    const { data } = await supabase.from('programs').select('*').order('name');
    if (data) setPrograms(data);
  };

  const fetchCourses = async () => {
    try {
      let query = supabase.from('courses').select('*, program:program_id(name)').order('created_at', { ascending: false });
      
      // If lecturer, show only their assigned courses
      if (isLecturer && !isAdmin && user) {
        query = query.eq('lecturer_id', user.id);
      }
      
      // If student, show courses they're enrolled in OR courses assigned to their program/year
      if (isStudent && !isAdmin && user) {
        // 1. Get manually enrolled courses
        const { data: enrollments } = await supabase
          .from('course_enrollments')
          .select('course_id')
          .eq('student_id', user.id);
        const enrolledIds = enrollments?.map(e => e.course_id) || [];

        // 2. Get student's program and year
        const { data: studentEnrollment } = await supabase
          .from('student_enrollments')
          .select('program_id, year_of_study')
          .eq('student_id', user.id)
          .eq('status', 'active')
          .maybeSingle();

        if (studentEnrollment) {
           // We can't do complex ORs easily with this query builder in one go for "enrolled OR (program=X AND year=Y)"
           // So we'll fetch all matching courses and client-side filter or combine IDs?
           // Actually, let's fetch program courses first.
           const { data: programCourses } = await supabase
             .from('courses')
             .select('id')
             .eq('program_id', studentEnrollment.program_id)
             .eq('year_of_study', studentEnrollment.year_of_study);
           
           const programCourseIds = programCourses?.map(c => c.id) || [];
           const allIds = Array.from(new Set([...enrolledIds, ...programCourseIds]));
           
           if (allIds.length > 0) {
             query = query.in('id', allIds);
           } else {
             // If no relevant courses, return empty (or handle as "no courses")
             // Here filtering by ID lists is safest.
             // If list is empty, query.in('id', []) will return empty.
             // But supabase might error on empty list?
             // It usually returns empty.
             query = query.in('id', ['00000000-0000-0000-0000-000000000000']); // Dummy ID
           }
        } else if (enrolledIds.length > 0) {
            query = query.in('id', enrolledIds);
        } else {
            // No enrollment info, show all? Or none? Original logic showed all.
            // keeping original logic of "Show all" if no specific filters apply might be too noisy.
            // But let's stick to original behavior if no student profile found.
             query = supabase.from('courses').select('*, program:program_id(name)').order('created_at', { ascending: false });
        }
      }

      const { data, error } = await query;
      if (error) throw error;
      setCourses(data as unknown as Course[] || []);

      // Fetch timetable entries
      const { data: ttData } = await supabase.from('timetable_entries').select('*').eq('is_active', true);
      setTimetable(ttData || []);
    } catch (error) {
      console.error('Error fetching courses:', error);
      toast({ title: 'Error', description: 'Failed to fetch courses', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const fetchLecturers = async () => {
    const { data: roles } = await supabase.from('user_roles').select('user_id').eq('role', 'lecturer');
    if (roles && roles.length > 0) {
      const userIds = roles.map(r => r.user_id);
      const { data: profiles } = await supabase.from('profiles').select('user_id, full_name').in('user_id', userIds);
      setLecturers(profiles || []);
    }
  };

  const handleCreateCourse = async () => {
    if (!newCourse.code || !newCourse.name) {
      toast({ title: 'Validation Error', description: 'Course code and name are required', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('courses').insert({
        ...newCourse,
        lecturer_id: newCourse.lecturer_id || null,
        program_id: newCourse.program_id || null,
      });
      if (error) throw error;
      toast({ title: 'Success', description: 'Course created successfully' });
      setIsDialogOpen(false);
      setNewCourse({ code: '', name: '', description: '', department: '', credits: 3, semester: '', academic_year: '', max_students: 50, lecturer_id: '', program_id: '', year_of_study: 1 });
      fetchCourses();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Failed to create course', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddTimetableEntry = async () => {
    if (!selectedCourse) return;
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('timetable_entries').insert({
        course_id: selectedCourse.id,
        lecturer_id: newTimetable.lecturer_id || selectedCourse.lecturer_id || user?.id || '',
        day_of_week: newTimetable.day_of_week,
        start_time: newTimetable.start_time,
        end_time: newTimetable.end_time,
        venue: newTimetable.venue || null,
        semester: newTimetable.semester || null,
        academic_year: newTimetable.academic_year || null,
      });
      if (error) throw error;
      toast({ title: 'Success', description: 'Timetable entry added' });
      setIsTimetableDialogOpen(false);
      setNewTimetable({ day_of_week: 1, start_time: '08:00', end_time: '10:00', venue: '', semester: '', academic_year: '', lecturer_id: '' });
      fetchCourses();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const [filterProgram, setFilterProgram] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterSemester, setFilterSemester] = useState('all');

  const filteredCourses = courses.filter((course: any) => {
    const matchesSearch = course.name.toLowerCase().includes(searchQuery.toLowerCase()) || course.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesProgram = filterProgram === 'all' || course.program_id === filterProgram;
    const matchesYear = filterYear === 'all' || String(course.year_of_study) === filterYear;
    const matchesSemester = filterSemester === 'all' || course.semester === filterSemester;
    return matchesSearch && matchesProgram && matchesYear && matchesSemester;
  });

  const getCourseTimetable = (courseId: string) => timetable.filter(t => t.course_id === courseId);
  const getLecturerName = (lecturerId: string | null) => {
    if (!lecturerId) return null;
    return lecturers.find(l => l.user_id === lecturerId)?.full_name;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Courses</h1>
            <p className="text-muted-foreground">
              {isAdmin ? 'Manage all courses in the system' : isLecturer ? 'Your assigned courses' : 'Your enrolled courses'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
             {isAdmin && (
                <Button onClick={() => window.location.href = '/admin/timetable'} variant="outline">
                    <Calendar className="mr-2 h-4 w-4" /> Manage Timetable
                </Button>
            )}
            {isAdmin && (
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                    <Button className="bg-accent hover:bg-accent/90"><Plus className="mr-2 h-4 w-4" />Add Course</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                    <DialogTitle>Create New Course</DialogTitle>
                    <DialogDescription>Add a new course to the system and assign it to a program/year.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      {/* Form Fields */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Label>Course Code *</Label><Input placeholder="CS101" value={newCourse.code} onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })} /></div>
                        <div className="space-y-2"><Label>Credits</Label><Input type="number" min={1} max={12} value={newCourse.credits} onChange={(e) => setNewCourse({ ...newCourse, credits: parseInt(e.target.value) || 3 })} /></div>
                      </div>
                      <div className="space-y-2"><Label>Course Name *</Label><Input placeholder="Introduction to Computer Science" value={newCourse.name} onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })} /></div>
                      <div className="space-y-2"><Label>Description</Label><Textarea placeholder="Course description..." value={newCourse.description} onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })} /></div>
                      
                      {/* Program and Year Assignment */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Program</Label>
                            <Select value={newCourse.program_id || 'none'} onValueChange={(v) => setNewCourse({ ...newCourse, program_id: v === 'none' ? '' : v })}>
                            <SelectTrigger><SelectValue placeholder="Select Program" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">General / No Program</SelectItem>
                                {programs.map(p => (
                                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                                ))}
                            </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Year of Study</Label>
                            <Select value={String(newCourse.year_of_study)} onValueChange={(v) => setNewCourse({ ...newCourse, year_of_study: parseInt(v) })}>
                            <SelectTrigger><SelectValue placeholder="Year" /></SelectTrigger>
                            <SelectContent>
                                {[1, 2, 3, 4, 5, 6].map(y => (
                                    <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>
                                ))}
                            </SelectContent>
                            </Select>
                        </div>
                      </div>
    
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Department</Label>
                            <Select value={newCourse.department} onValueChange={(v) => setNewCourse({ ...newCourse, department: v })}>
                                <SelectTrigger><SelectValue placeholder="Select Department" /></SelectTrigger>
                                <SelectContent>
                                    {departments.map((dept) => (
                                        <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2"><Label>Max Students</Label><Input type="number" min={1} value={newCourse.max_students} onChange={(e) => setNewCourse({ ...newCourse, max_students: parseInt(e.target.value) || 50 })} /></div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Semester</Label>
                            <Select value={newCourse.semester} onValueChange={(v) => setNewCourse({ ...newCourse, semester: v })}>
                                <SelectTrigger><SelectValue placeholder="Select Semester" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Semester 1">Semester 1</SelectItem>
                                    <SelectItem value="Semester 2">Semester 2</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Academic Year</Label>
                            <Select value={newCourse.academic_year} onValueChange={(v) => setNewCourse({ ...newCourse, academic_year: v })}>
                                <SelectTrigger><SelectValue placeholder="Select Year" /></SelectTrigger>
                                <SelectContent>
                                    {['2023-2024', '2024-2025', '2025-2026', '2026-2027'].map(year => (
                                        <SelectItem key={year} value={year}>{year}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Assign Lecturer</Label>
                        <Select value={newCourse.lecturer_id || 'none'} onValueChange={(v) => setNewCourse({ ...newCourse, lecturer_id: v === 'none' ? '' : v })}>
                        <SelectTrigger><SelectValue placeholder="Select lecturer" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">No lecturer assigned</SelectItem>
                            {lecturers.map(l => (
                            <SelectItem key={l.user_id} value={l.user_id}>{l.full_name}</SelectItem>
                            ))}
                        </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <DialogFooter>
                    <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSubmitting}>Cancel</Button>
                    <Button onClick={handleCreateCourse} disabled={isSubmitting} className="bg-accent hover:bg-accent/90">
                        {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creating...</> : 'Create Course'}
                    </Button>
                    </DialogFooter>
                </DialogContent>
                </Dialog>
            )}
          </div>
        </div>

        {/* Filters and Search - PLACED HERE CORRECTLY */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search courses..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
          </div>
          
          <Select value={filterProgram} onValueChange={setFilterProgram}>
            <SelectTrigger className="w-[200px]"><SelectValue placeholder="Filter Program" /></SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Programs</SelectItem>
                {programs.map(p => <SelectItem key={p.id} value={p.id}>{p.code}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filterYear} onValueChange={setFilterYear}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Filter Year" /></SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                {[1, 2, 3, 4, 5, 6].map(y => <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filterSemester} onValueChange={setFilterSemester}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Filter Semester" /></SelectTrigger>
            <SelectContent>
                <SelectItem value="all">All Semesters</SelectItem>
                <SelectItem value="Semester 1">Semester 1</SelectItem>
                <SelectItem value="Semester 2">Semester 2</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-accent" /></div>
        ) : filteredCourses.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <BookOpen className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">{isAdmin ? 'No courses found' : 'No courses assigned to you yet'}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => {
              const schedule = getCourseTimetable(course.id);
              const lecturerName = getLecturerName(course.lecturer_id);
              // Safely access program name if available from join
              const programName = (course as any).program?.name;

              return (
                <Card key={course.id} className="group cursor-pointer transition-all duration-200 hover:shadow-lg hover:border-accent/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <Badge variant="secondary" className="text-xs font-mono">{course.code}</Badge>
                      <Badge variant="outline" className="text-xs">{course.credits} credits</Badge>
                    </div>
                    <CardTitle className="text-lg mt-2 group-hover:text-accent transition-colors">{course.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {course.description && <p className="text-sm text-muted-foreground line-clamp-2">{course.description}</p>}
                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                      {course.department && <div className="flex items-center gap-1.5"><Building2 className="h-4 w-4" /><span>{course.department}</span></div>}
                      <div className="flex items-center gap-1.5"><Users className="h-4 w-4" /><span>Max {course.max_students}</span></div>
                      {course.semester && <div className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /><span>{course.semester}</span></div>}
                    </div>
                      
                    {/* Program/Year Badge */}
                    {(programName || course.year_of_study) && (
                        <div className="flex items-center gap-1.5 text-xs bg-muted/50 p-1.5 rounded-md">
                            <GraduationCap className="h-3 w-3" />
                            <span className="font-medium">
                                {programName || 'Unknown Program'} 
                                {course.year_of_study ? ` • Year ${course.year_of_study}` : ''}
                            </span>
                        </div>
                    )}

                    {lecturerName && (
                      <p className="text-sm text-muted-foreground">Lecturer: <span className="font-medium text-foreground">{lecturerName}</span></p>
                    )}
                    {/* Timetable for this course */}
                    {schedule.length > 0 && (
                      <div className="space-y-1 pt-2 border-t">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Schedule</p>
                        {schedule.map(s => (
                          <div key={s.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            <span>{DAYS[s.day_of_week]} {s.start_time.slice(0, 5)}-{s.end_time.slice(0, 5)}</span>
                            {s.venue && <><MapPin className="h-3 w-3 ml-1" /><span>{s.venue}</span></>}
                          </div>
                        ))}
                      </div>
                    )}
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full mt-2"
                        onClick={() => { setSelectedCourse(course); setNewTimetable({ ...newTimetable, lecturer_id: course.lecturer_id || '' }); setIsTimetableDialogOpen(true); }}
                      >
                        <Calendar className="h-3 w-3 mr-1" />
                        Add Schedule
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Add Timetable Dialog */}
        <Dialog open={isTimetableDialogOpen} onOpenChange={setIsTimetableDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Timetable Entry</DialogTitle>
              <DialogDescription>Schedule for {selectedCourse?.code} - {selectedCourse?.name}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Day</Label>
                  <Select value={String(newTimetable.day_of_week)} onValueChange={(v) => setNewTimetable({ ...newTimetable, day_of_week: parseInt(v) })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DAYS.map((day, i) => <SelectItem key={i} value={String(i)}>{day}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Venue</Label>
                  <Input value={newTimetable.venue || ''} onChange={(e) => setNewTimetable({ ...newTimetable, venue: e.target.value })} placeholder="Room 101" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Start Time</Label><Input type="time" value={newTimetable.start_time} onChange={(e) => setNewTimetable({ ...newTimetable, start_time: e.target.value })} /></div>
                <div className="space-y-2"><Label>End Time</Label><Input type="time" value={newTimetable.end_time} onChange={(e) => setNewTimetable({ ...newTimetable, end_time: e.target.value })} /></div>
              </div>
              <div className="space-y-2">
                <Label>Lecturer</Label>
                <Select value={newTimetable.lecturer_id || 'none'} onValueChange={(v) => setNewTimetable({ ...newTimetable, lecturer_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Select lecturer" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Use course lecturer</SelectItem>
                    {lecturers.map(l => <SelectItem key={l.user_id} value={l.user_id}>{l.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label>Semester</Label>
                    <Select value={newTimetable.semester || ''} onValueChange={(v) => setNewTimetable({ ...newTimetable, semester: v })}>
                        <SelectTrigger><SelectValue placeholder="Select Semester" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Semester 1">Semester 1</SelectItem>
                            <SelectItem value="Semester 2">Semester 2</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Academic Year</Label>
                    <Select value={newTimetable.academic_year || ''} onValueChange={(v) => setNewTimetable({ ...newTimetable, academic_year: v })}>
                        <SelectTrigger><SelectValue placeholder="Select Year" /></SelectTrigger>
                        <SelectContent>
                            {['2023-2024', '2024-2025', '2025-2026', '2026-2027'].map(year => (
                                <SelectItem key={year} value={year}>{year}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsTimetableDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleAddTimetableEntry} disabled={isSubmitting}>
                {isSubmitting ? 'Adding...' : 'Add Entry'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
