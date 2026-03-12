import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SharedDeviceAttendance } from '@/components/attendance/SharedDeviceAttendance';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Calendar,
  Plus,
  Search,
  Clock,
  MapPin,
  Play,
  Square,
  Loader2,
  Users,
  Fingerprint,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Course {
  id: string;
  code: string;
  name: string;
}

interface Session {
  id: string;
  course_id: string;
  lecturer_id: string;
  title: string | null;
  scheduled_start: string;
  scheduled_end: string;
  actual_start: string | null;
  actual_end: string | null;
  location: string | null;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  notes: string | null;
  courses?: Course;
}

const statusConfig = {
  scheduled: { label: 'Scheduled', className: 'bg-info/15 text-info border-info/30' },
  active: { label: 'In Progress', className: 'bg-success/15 text-success border-success/30' },
  completed: { label: 'Completed', className: 'bg-muted text-muted-foreground border-muted' },
  cancelled: { label: 'Cancelled', className: 'bg-destructive/15 text-destructive border-destructive/30' },
};

export default function Sessions() {
  const { role, user } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New session form state
  const [newSession, setNewSession] = useState({
    course_id: '',
    title: '',
    scheduled_start: '',
    scheduled_end: '',
    location: '',
  });

  // Shared-device attendance dialog state
  const [attendanceSigningOpen, setAttendanceSigningOpen] = useState(false);
  const [attendanceSession, setAttendanceSession] = useState<Session | null>(null);

  useEffect(() => {
    fetchSessions();
    fetchCourses();
  }, []);

  const fetchSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('class_sessions')
        .select(`
          *,
          courses (id, code, name)
        `)
        .order('scheduled_start', { ascending: false });

      if (error) throw error;
      setSessions(data || []);
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('id, code, name')
        .order('name');

      if (error) throw error;
      setCourses(data || []);
    } catch (error) {
      console.error('Error fetching courses:', error);
    }
  };

  const handleCreateSession = async () => {
    if (!newSession.course_id || !newSession.scheduled_start || !newSession.scheduled_end) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('class_sessions').insert({
        course_id: newSession.course_id,
        lecturer_id: user?.id,
        title: newSession.title || null,
        scheduled_start: newSession.scheduled_start,
        scheduled_end: newSession.scheduled_end,
        location: newSession.location || null,
        status: 'scheduled',
      });

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Session created successfully',
      });
      setIsDialogOpen(false);
      setNewSession({
        course_id: '',
        title: '',
        scheduled_start: '',
        scheduled_end: '',
        location: '',
      });
      fetchSessions();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to create session',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from('class_sessions')
        .update({
          status: 'active',
          actual_start: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) throw error;

      toast({
        title: 'Session Started',
        description: 'Attendance is now being recorded',
      });
      fetchSessions();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleEndSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from('class_sessions')
        .update({
          status: 'completed',
          actual_end: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) throw error;

      toast({
        title: 'Session Ended',
        description: 'Attendance has been finalized',
      });
      fetchSessions();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const filteredSessions = sessions.filter((session) => {
    const searchLower = searchQuery.toLowerCase();
    return (
      session.title?.toLowerCase().includes(searchLower) ||
      session.courses?.name.toLowerCase().includes(searchLower) ||
      session.courses?.code.toLowerCase().includes(searchLower) ||
      session.location?.toLowerCase().includes(searchLower)
    );
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">
              Class Sessions
            </h1>
            <p className="text-muted-foreground">
              Manage and track attendance sessions
            </p>
          </div>
          {(role === 'admin' || role === 'lecturer') && (
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-accent hover:bg-accent/90">
                  <Plus className="mr-2 h-4 w-4" />
                  New Session
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[525px]">
                <DialogHeader>
                  <DialogTitle className="font-display">Schedule New Session</DialogTitle>
                  <DialogDescription>
                    Create a new class session for attendance tracking
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="course">Course *</Label>
                    <Select
                      value={newSession.course_id}
                      onValueChange={(value) =>
                        setNewSession({ ...newSession, course_id: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a course" />
                      </SelectTrigger>
                      <SelectContent>
                        {courses.map((course) => (
                          <SelectItem key={course.id} value={course.id}>
                            {course.code} - {course.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="title">Session Title (optional)</Label>
                    <Input
                      id="title"
                      placeholder="e.g., Week 1 - Introduction"
                      value={newSession.title}
                      onChange={(e) =>
                        setNewSession({ ...newSession, title: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="start">Start Time *</Label>
                      <Input
                        id="start"
                        type="datetime-local"
                        value={newSession.scheduled_start}
                        onChange={(e) =>
                          setNewSession({
                            ...newSession,
                            scheduled_start: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="end">End Time *</Label>
                      <Input
                        id="end"
                        type="datetime-local"
                        value={newSession.scheduled_end}
                        onChange={(e) =>
                          setNewSession({
                            ...newSession,
                            scheduled_end: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="location">Location</Label>
                    <Input
                      id="location"
                      placeholder="e.g., Room 101, Building A"
                      value={newSession.location}
                      onChange={(e) =>
                        setNewSession({ ...newSession, location: e.target.value })
                      }
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleCreateSession}
                    disabled={isSubmitting}
                    className="bg-accent hover:bg-accent/90"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      'Create Session'
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search sessions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Sessions List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-accent" />
          </div>
        ) : filteredSessions.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">No sessions found</p>
              {(role === 'admin' || role === 'lecturer') && (
                <p className="text-sm text-muted-foreground/70">
                  Schedule your first session to start tracking attendance
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredSessions.map((session) => (
              <Card
                key={session.id}
                className={cn(
                  'transition-all duration-200 hover:shadow-md',
                  session.status === 'active' && 'border-l-4 border-l-success'
                )}
              >
                <CardContent className="p-6">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-3">
                        <Badge
                          variant="outline"
                          className={cn('text-xs', statusConfig[session.status].className)}
                        >
                          {session.status === 'active' && (
                            <span className="w-2 h-2 rounded-full bg-success mr-1.5 animate-pulse" />
                          )}
                          {statusConfig[session.status].label}
                        </Badge>
                        <Badge variant="secondary" className="text-xs font-mono">
                          {session.courses?.code}
                        </Badge>
                      </div>
                      <h3 className="text-lg font-display font-semibold">
                        {session.title || session.courses?.name}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {session.courses?.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-4 w-4" />
                          <span>
                            {format(new Date(session.scheduled_start), 'MMM d, yyyy')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-4 w-4" />
                          <span>
                            {format(new Date(session.scheduled_start), 'h:mm a')} -{' '}
                            {format(new Date(session.scheduled_end), 'h:mm a')}
                          </span>
                        </div>
                        {session.location && (
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-4 w-4" />
                            <span>{session.location}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {(role === 'admin' || role === 'lecturer') && (
                      <div className="flex items-center gap-2">
                        {session.status === 'scheduled' && (
                          <Button
                            onClick={() => handleStartSession(session.id)}
                            className="bg-success hover:bg-success/90"
                          >
                            <Play className="mr-2 h-4 w-4" />
                            Start Session
                          </Button>
                        )}
                        {session.status === 'active' && (
                          <>
                            <Button
                              onClick={() => {
                                setAttendanceSession(session);
                                setAttendanceSigningOpen(true);
                              }}
                              className="bg-green-600 hover:bg-green-700"
                            >
                              <Fingerprint className="mr-2 h-4 w-4" />
                              Open Attendance
                            </Button>
                            <Button
                              onClick={() => handleEndSession(session.id)}
                              variant="destructive"
                            >
                              <Square className="mr-2 h-4 w-4" />
                              End Session
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        {/* Shared Device Attendance Dialog */}
        <Dialog open={attendanceSigningOpen} onOpenChange={setAttendanceSigningOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Fingerprint className="h-5 w-5" />
                Student Attendance Signing
              </DialogTitle>
              <DialogDescription>
                Students can verify their identity to sign attendance
              </DialogDescription>
            </DialogHeader>
            {attendanceSession && (
              <SharedDeviceAttendance
                sessionId={attendanceSession.id}
                courseId={attendanceSession.course_id}
                onClose={() => setAttendanceSigningOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
