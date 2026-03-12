import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { QRCodeDisplay } from '@/components/attendance/QRCodeDisplay';
import { KioskOverlay, type KioskSession } from '@/components/attendance/KioskOverlay';
import { WebAuthnFingerprint } from '@/components/biometric/WebAuthnFingerprint';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useUserRole } from '@/hooks/useUserRole';
import { Navigate } from 'react-router-dom';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { AttendanceChart } from '@/components/dashboard/AttendanceChart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  Play, 
  Square, 
  Users, 
  Clock, 
  QrCode, 
  CheckCircle2, 
  XCircle,
  Fingerprint,
  BookOpen
} from 'lucide-react';
import type { ClassSession, Unit, AttendanceRecord } from '@/types/database';

export default function LecturerSessions() {
  const { user } = useAuth();
  const { isLecturer, isAdmin, loading: roleLoading } = useUserRole();
  const [units, setUnits] = useState<Unit[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [activeSession, setActiveSession] = useState<ClassSession | null>(null);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  // Kiosk mode — fullscreen student attendance overlay
  const [kioskSession, setKioskSession] = useState<KioskSession | null>(null);
  
  // Trends tab state
  const [trendsCourse, setTrendsCourse] = useState<string>('all');
  const [chartData, setChartData] = useState<{ date: string; attendance: number; total: number }[]>([]);

  // Derived filtered chart data
  useEffect(() => {
    if (sessions.length === 0) return;
    const now = new Date();
    // Default semester logic (Jan-Jun vs Jul-Dec of current year)
    const isSem1 = now.getMonth() < 6;
    const semStart = new Date(now.getFullYear(), isSem1 ? 0 : 6, 1);
    
    // Filter sessions to current semester and selected course
    const filtered = sessions.filter(s => {
      const d = new Date(s.scheduled_start);
      if (d < semStart) return false;
      if (trendsCourse !== 'all' && s.course_id !== trendsCourse) return false;
      return true;
    });

    // We need attendance records to build the chart accurately, 
    // but without fetching all records for all past sessions, we can just aggregate session status if we had counts.
    // Let's fetch the attendance for these filtered sessions to build the chart.
    if (filtered.length > 0) {
      const sessionIds = filtered.map(s => s.id);
      supabase.from('attendance_records').select('*').in('session_id', sessionIds).then(({ data }) => {
        const records = data || [];
        const dayMap = new Map<string, { present: number; absent: number }>();
        filtered.forEach(s => {
          const d = format(new Date(s.scheduled_start), 'MMM d');
          if (!dayMap.has(d)) dayMap.set(d, { present: 0, absent: 0 });
          const entry = dayMap.get(d)!;
          const sr = records.filter(r => r.session_id === s.id);
          const p = sr.filter(r => r.status === 'present' || r.status === 'late').length;
          entry.present += p;
          entry.absent += (sr.length - p);
        });
        setChartData(Array.from(dayMap.entries()).map(([date, v]) => ({
          date,
          attendance: v.present,
          total: v.present + v.absent
        })).reverse());
      });
    } else {
      setChartData([]);
    }
  }, [sessions, trendsCourse]);

  useEffect(() => {
    if (user && (isLecturer || isAdmin)) {
      fetchData();
    }
  }, [user, isLecturer, isAdmin]);

  useEffect(() => {
    if (activeSession) {
      fetchAttendance(activeSession.id);
      
      // Subscribe to real-time attendance updates
      const channel = supabase
        .channel('attendance_updates')
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'attendance_records',
          filter: `session_id=eq.${activeSession.id}`
        }, () => {
          fetchAttendance(activeSession.id);
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [activeSession]);

  async function fetchData() {
    try {
      // Fetch courses assigned to this lecturer
      const { data: coursesData, error: coursesError } = await supabase
        .from('courses')
        .select('*')
        .eq('lecturer_id', user?.id);

      if (coursesError) throw coursesError;

      // Convert courses to unit-like objects for session compatibility
      const courseUnits = (coursesData || []).map(c => ({
        id: c.id,
        code: c.code,
        name: c.name,
        description: c.description,
        credits: c.credits || 3,
        semester: null,
        year_of_study: null,
        lecturer_id: c.lecturer_id,
        is_active: true,
        created_at: c.created_at,
        updated_at: c.updated_at,
      })) as Unit[];
      setUnits(courseUnits);

      // Fetch recent sessions
      const { data: sessionsData, error: sessionsError } = await supabase
        .from('class_sessions')
        .select('*')
        .eq('lecturer_id', user?.id)
        .order('scheduled_start', { ascending: false })
        .limit(20);

      if (sessionsError) throw sessionsError;
      setSessions(sessionsData as ClassSession[] || []);

      const active = sessionsData?.find(s => s.status === 'active');
      if (active) {
        setActiveSession(active as ClassSession);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchAttendance(sessionId: string) {
    const { data, error } = await supabase
      .from('attendance_records')
      .select('*')
      .eq('session_id', sessionId);

    if (!error) {
      setAttendanceRecords(data as AttendanceRecord[] || []);
    }
  }

  function initiateStartSession(unit: Unit) {
    setSelectedUnit(unit);
    setVerificationOpen(true);
  }

  async function startSession() {
    if (!user || !selectedUnit) return;

    try {
      const now = new Date();
      const endTime = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hour session

      // Fetch sign-in window duration from settings (default 10 mins)
      let signInMinutes = 10;
      try {
        const { data: setting } = await supabase
          .from('settings')
          .select('value')
          .eq('key', 'sign_in_duration_minutes')
          .maybeSingle();
        if (setting) signInMinutes = parseInt((setting as any).value, 10) || 10;
      } catch { /* fallback to 10 */ }

      const { data, error } = await supabase
        .from('class_sessions')
        .insert({
          course_id: selectedUnit.id,
          unit_id: null,
          lecturer_id: user.id,
          title: `${selectedUnit.code} - ${selectedUnit.name}`,
          scheduled_start: now.toISOString(),
          scheduled_end: endTime.toISOString(),
          actual_start: now.toISOString(),
          status: 'active',
          qr_code: crypto.randomUUID(),
          is_qr_enabled: true
        })
        .select()
        .single();

      if (error) throw error;

      setActiveSession(data as ClassSession);
      setVerificationOpen(false);
      toast({ title: 'Session Started', description: 'Kiosk mode opening for student sign-in.' });
      fetchData();

      // Launch fullscreen kiosk mode immediately
      setKioskSession({
        sessionId: data.id,
        courseId: selectedUnit.id,
        courseTitle: `${selectedUnit.code} - ${selectedUnit.name}`,
        lecturerId: user.id,
        expiresAt: Date.now() + signInMinutes * 60 * 1000,
      });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function endSession() {
    if (!activeSession) return;

    try {
      const { error } = await supabase
        .from('class_sessions')
        .update({
          status: 'completed',
          actual_end: new Date().toISOString()
        })
        .eq('id', activeSession.id);

      if (error) throw error;

      setActiveSession(null);
      toast({ title: 'Session Ended', description: 'Attendance has been recorded.' });
      fetchData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  if (roleLoading || loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isLecturer && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Class Sessions</h1>
          <p className="text-muted-foreground">
            Manage your class sessions and track attendance in real-time.
          </p>
        </div>

        <Tabs defaultValue="sessions" className="space-y-6">
          <TabsList>
            <TabsTrigger value="sessions">Active & Recent Sessions</TabsTrigger>
            <TabsTrigger value="trends">Attendance Trends</TabsTrigger>
          </TabsList>

          <TabsContent value="sessions" className="space-y-6">

        {/* Active Session Card */}
        {activeSession && (
          <Card className="border-green-200 bg-green-50">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-green-800">
                    <div className="h-3 w-3 bg-green-500 rounded-full animate-pulse" />
                    Active Session
                  </CardTitle>
                  <CardDescription className="text-green-700">
                    {activeSession.title}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setQrDialogOpen(true)}
                  >
                    <QrCode className="h-4 w-4 mr-2" />
                    Show QR
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={endSession}
                  >
                    <Square className="h-4 w-4 mr-2" />
                    End Session
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-green-600" />
                  <span className="text-sm">Started: {format(new Date(activeSession.actual_start!), 'HH:mm')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-green-600" />
                  <span className="text-sm">{attendanceRecords.filter(r => r.status === 'present').length} Present</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <span className="text-sm">{attendanceRecords.length} Total Check-ins</span>
                </div>
              </div>

              {/* Prominent Open Kiosk Button — re-open if closed */}
              <button
                onClick={() => {
                  if (activeSession) {
                    // Re-open kiosk with whatever time is left in the session (estimate)
                    setKioskSession({
                      sessionId: activeSession.id,
                      courseId: activeSession.course_id,
                      courseTitle: activeSession.title || 'Session',
                      lecturerId: user?.id || '',
                      expiresAt: Date.now() + 10 * 60 * 1000, // 10 min default re-open
                    });
                  }
                }}
                className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-dashed border-green-500/50 bg-green-500/5 hover:bg-green-500/10 hover:border-green-500 transition-all cursor-pointer group"
              >
                <div className="p-3 rounded-xl bg-green-500/20 group-hover:bg-green-500/30 transition-colors">
                  <Fingerprint className="h-8 w-8 text-green-600" />
                </div>
                <div className="text-left flex-1">
                  <p className="font-semibold text-green-800 text-lg">Open Kiosk Sign-In</p>
                  <p className="text-sm text-green-700/80">
                    Tap to re-open the fullscreen student attendance panel
                  </p>
                </div>
                <CheckCircle2 className="h-6 w-6 text-green-500 opacity-50 group-hover:opacity-100 transition-opacity" />
              </button>

              {/* Live Attendance Table */}
              <div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceRecords.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>{record.student_id.slice(0, 8)}...</TableCell>
                        <TableCell>
                          {record.check_in_time && format(new Date(record.check_in_time), 'HH:mm:ss')}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{record.verification_method || 'N/A'}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={record.status === 'present' ? 'default' : 'secondary'}>
                            {record.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    {attendanceRecords.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                          Waiting for students to check in...
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Start Session - Unit Selection */}
        {!activeSession && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                Start a New Session
              </CardTitle>
              <CardDescription>
                Select a course to start an attendance session.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {units.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No courses assigned. Contact admin to assign courses to your account.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {units.map((unit) => (
                    <Card key={unit.id} className="cursor-pointer hover:border-primary transition-colors">
                      <CardContent className="pt-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <h4 className="font-semibold">{unit.code}</h4>
                            <p className="text-sm text-muted-foreground">{unit.name}</p>
                          </div>
                          <Button size="sm" onClick={() => initiateStartSession(unit)}>
                            <Play className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Recent Sessions History */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Attendance</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.filter(s => s.status !== 'active').slice(0, 10).map((session) => (
                  <TableRow key={session.id}>
                    <TableCell>{format(new Date(session.scheduled_start), 'PP')}</TableCell>
                    <TableCell>{session.title}</TableCell>
                    <TableCell>
                      {session.actual_start && session.actual_end ? (
                        `${Math.round((new Date(session.actual_end).getTime() - new Date(session.actual_start).getTime()) / 60000)} min`
                      ) : '-'}
                    </TableCell>
                    <TableCell>-</TableCell>
                    <TableCell>
                      <Badge variant={session.status === 'completed' ? 'default' : 'secondary'}>
                        {session.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {sessions.filter(s => s.status !== 'active').length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No session history yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        </TabsContent>

        <TabsContent value="trends" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-1">
                <CardTitle>Semester Attendance Trends</CardTitle>
                <CardDescription>View your attendance rates for the current semester</CardDescription>
              </div>
              <Select value={trendsCourse} onValueChange={setTrendsCourse}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="All My Courses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All My Courses</SelectItem>
                  {units.map(u => <SelectItem key={u.id} value={u.id}>{u.code}</SelectItem>)}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="pt-4">
              <AttendanceChart data={chartData} title="" />
              {chartData.length === 0 && (
                <p className="text-center text-muted-foreground mt-4 py-8 border border-dashed rounded-lg">
                  No sessions recorded for the current semester yet. Charts will appear here automatically.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

        {/* Fingerprint Verification Dialog */}
        <Dialog open={verificationOpen} onOpenChange={setVerificationOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Fingerprint className="h-5 w-5" />
                Verify Your Identity
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground mb-4">
              Please verify your fingerprint to start the session for <strong>{selectedUnit?.code}</strong>.
            </p>
            <WebAuthnFingerprint
              mode="verify"
              onSuccess={startSession}
              onFailure={(error) => {
                toast({ title: 'Verification Failed', description: error, variant: 'destructive' });
              }}
            />
          </DialogContent>
        </Dialog>

        {/* QR Code Dialog */}
        <Dialog open={qrDialogOpen} onOpenChange={setQrDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Attendance QR Code</DialogTitle>
            </DialogHeader>
            {activeSession && (
              <QRCodeDisplay
                sessionId={activeSession.id}
                sessionTitle={activeSession.title || undefined}
              />
            )}
          </DialogContent>
        </Dialog>

        {/* Fullscreen Kiosk Overlay — covers entire screen like a smart door panel */}
        {kioskSession && (
          <KioskOverlay
            session={kioskSession}
            onExit={() => setKioskSession(null)}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
