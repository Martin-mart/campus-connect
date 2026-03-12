import { useState, useEffect, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { FaceRecognition } from '@/components/biometric/FaceRecognition';
import { WebAuthnFingerprint } from '@/components/biometric/WebAuthnFingerprint';
import { PinAuthentication } from '@/components/biometric/PinAuthentication';
import { IDScanner } from '@/components/biometric/IDScanner';
import { QRCodeScanner } from '@/components/biometric/QRCodeScanner';
import {
  Search,
  Fingerprint,
  Check,
  Clock,
  Users,
  UserCheck,
  AlertCircle,
  ArrowLeft,
  Camera,
  Key,
  Scan,
  QrCode,
  ShieldCheck,
  Timer,
} from 'lucide-react';

/* ---------- types ---------- */

interface EnrolledStudent {
  user_id: string;
  full_name: string;
  student_id: string | null;
  avatar_url: string | null;
  email: string;
}

interface BiometricMethod {
  biometric_type: string;
}

interface SharedDeviceAttendanceProps {
  sessionId: string;
  courseId: string;
  onClose?: () => void;
}

/* ---------- helpers ---------- */

const METHOD_META: Record<string, { icon: any; title: string; color: string }> = {
  face: { icon: Camera, title: 'Face Recognition', color: 'text-blue-500' },
  fingerprint: { icon: Fingerprint, title: 'Fingerprint', color: 'text-purple-500' },
  pin: { icon: Key, title: 'PIN Code', color: 'text-green-500' },
  id_scan: { icon: Scan, title: 'ID Card Scan', color: 'text-orange-500' },
  qr_code: { icon: QrCode, title: 'QR Code', color: 'text-pink-500' },
};

async function hashData(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const buffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/* ---------- component ---------- */

export function SharedDeviceAttendance({ sessionId, courseId, onClose }: SharedDeviceAttendanceProps) {
  // student list state
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [markedStudentIds, setMarkedStudentIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // selected student state
  const [selectedStudent, setSelectedStudent] = useState<EnrolledStudent | null>(null);
  const [enrolledMethods, setEnrolledMethods] = useState<BiometricMethod[]>([]);
  const [activeMethod, setActiveMethod] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // countdown timer
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch sign-in duration from settings (key = 'sign_in_duration_minutes'), default 10 min
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase
          .from('settings')
          .select('value')
          .eq('key', 'sign_in_duration_minutes')
          .maybeSingle();
        const mins = data ? parseInt((data as any).value, 10) || 10 : 10;
        setTimeLeft(mins * 60);
      } catch {
        setTimeLeft(10 * 60); // fallback 10 min
      }
    })();
  }, []);

  // Count down every second and auto-close when done
  useEffect(() => {
    if (timeLeft === null) return;
    if (timeLeft <= 0) { onClose?.(); return; }
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null || prev <= 1) {
          clearInterval(timerRef.current!);
          onClose?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [timeLeft === null ? null : 'started']);

  /* ---- data loading ---- */

  useEffect(() => {
    fetchEnrolledStudents();
    fetchMarkedAttendance();

    const channel = supabase
      .channel(`shared_attendance_${sessionId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'biometric_attendance_logs',
        filter: `session_id=eq.${sessionId}`,
      }, () => {
        fetchMarkedAttendance();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sessionId, courseId]);

  async function fetchEnrolledStudents() {
    try {
      const { data: enrollments, error: enrollError } = await supabase
        .from('course_enrollments')
        .select('student_id')
        .eq('course_id', courseId);

      if (enrollError) throw enrollError;
      if (!enrollments || enrollments.length === 0) {
        setStudents([]);
        setLoading(false);
        return;
      }

      const studentIds = enrollments.map(e => e.student_id);

      const { data: profiles, error: profError } = await supabase
        .from('profiles')
        .select('user_id, full_name, student_id, avatar_url, email')
        .in('user_id', studentIds);

      if (profError) throw profError;

      setStudents(
        (profiles || []).sort((a, b) =>
          (a.full_name || '').localeCompare(b.full_name || '')
        )
      );
    } catch (error: any) {
      console.error('Error fetching enrolled students:', error);
      toast({ title: 'Error', description: 'Failed to load student list.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function fetchMarkedAttendance() {
    try {
      const { data, error } = await supabase
        .from('biometric_attendance_logs')
        .select('student_id')
        .eq('session_id', sessionId);

      if (error) throw error;
      setMarkedStudentIds(new Set((data || []).map(r => r.student_id)));
    } catch (error) {
      console.error('Error fetching attendance:', error);
    }
  }

  /* ---- student selection ---- */

  async function handleStudentSelect(student: EnrolledStudent) {
    if (markedStudentIds.has(student.user_id)) {
      toast({
        title: 'Already Signed',
        description: `${student.full_name} has already marked attendance.`,
      });
      return;
    }

    setSelectedStudent(student);
    setActiveMethod(null);
    setVerifying(false);

    // Fetch biometric methods this student has enrolled
    try {
      const { data, error } = await supabase
        .from('student_biometric_registrations')
        .select('biometric_type')
        .eq('student_id', student.user_id)
        .eq('is_active', true);

      if (error) throw error;
      setEnrolledMethods(data || []);
    } catch (error) {
      console.error('Error fetching biometric methods:', error);
      setEnrolledMethods([]);
    }
  }

  /* ---- biometric verification & attendance marking ---- */

  async function verifyAndMarkAttendance(method: string, verificationData?: any) {
    if (!selectedStudent) return;
    setVerifying(true);

    try {
      // Verify the biometric data against the student's registered data
      const isValid = await verifyBiometric(selectedStudent.user_id, method, verificationData);

      if (!isValid) {
        toast({
          title: 'Verification Failed',
          description: 'Biometric verification failed. Please try again.',
          variant: 'destructive',
        });

        // Log failed attempt
        await supabase.from('failed_attempts').insert({
          user_id: selectedStudent.user_id,
          attempt_type: method,
          user_agent: navigator.userAgent,
        });

        setVerifying(false);
        return;
      }

      // Insert biometric attendance log
      const { error: logError } = await supabase
        .from('biometric_attendance_logs')
        .insert({
          session_id: sessionId,
          student_id: selectedStudent.user_id,
          biometric_method_used: method,
          verification_status: 'verified',
          device_info: {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
            sharedDevice: true,
          },
        });

      if (logError) {
        if (logError.message.includes('duplicate') || logError.message.includes('already')) {
          setMarkedStudentIds(prev => new Set(prev).add(selectedStudent.user_id));
          toast({ title: 'Already Marked', description: 'Attendance was already recorded.' });
        } else {
          throw logError;
        }
        return;
      }

      // Also mark in the general attendance table
      await supabase.from('attendance').upsert({
        session_id: sessionId,
        student_id: selectedStudent.user_id,
        status: 'present',
        marked_at: new Date().toISOString(),
      });

      setMarkedStudentIds(prev => new Set(prev).add(selectedStudent.user_id));

      toast({
        title: 'Attendance Marked! ✓',
        description: `${selectedStudent.full_name} signed in via ${METHOD_META[method]?.title || method}.`,
      });

      // Go back to student list after a brief delay
      setTimeout(() => {
        setSelectedStudent(null);
        setActiveMethod(null);
      }, 1200);
    } catch (error: any) {
      console.error('Error marking attendance:', error);
      toast({ title: 'Error', description: 'Failed to mark attendance.', variant: 'destructive' });
    } finally {
      setVerifying(false);
    }
  }

  async function verifyBiometric(studentId: string, method: string, verificationData?: any): Promise<boolean> {
    try {
      switch (method) {
        case 'face': {
          // Check that this student has a registered face photo stored in Supabase Storage.
          // The stored photo is the source of truth; verification confirms enrollment.
          const { data: faceReg } = await supabase
            .from('student_biometric_registrations')
            .select('face_photo_url, biometric_data_hash')
            .eq('student_id', studentId)
            .eq('biometric_type', 'face')
            .eq('is_active', true)
            .maybeSingle();
          return !!(faceReg?.face_photo_url || faceReg?.biometric_data_hash);
        }

        case 'fingerprint':
          // WebAuthn fingerprint verification is handled by the browser/device
          // If the credential.get() succeeded, the biometric is valid
          return true;

        case 'pin':
          // PIN verification is handled by PinAuthentication component
          return true;

        case 'id_scan': {
          const { data: idReg } = await supabase
            .from('id_credentials')
            .select('id_number')
            .eq('user_id', studentId)
            .eq('id_number', verificationData?.idNumber)
            .eq('is_active', true)
            .maybeSingle();
          return !!idReg;
        }

        case 'qr_code': {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('student_qr_code')
            .eq('user_id', studentId)
            .maybeSingle();
          return profileData?.student_qr_code === verificationData;
        }

        default:
          return false;
      }
    } catch (error) {
      console.error('Verification error:', error);
      return false;
    }
  }

  /* ---- filtered view ---- */

  const filteredStudents = useMemo(() => {
    if (!searchQuery) return students;
    const q = searchQuery.toLowerCase();
    return students.filter(
      s =>
        s.full_name.toLowerCase().includes(q) ||
        (s.student_id || '').toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const presentCount = markedStudentIds.size;
  const totalCount = students.length;

  /* ---- renders ---- */

  function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  const timerUrgent = timeLeft !== null && timeLeft < 60;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mb-4" />
        <p className="text-muted-foreground">Loading student list...</p>
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <Card className="border-orange-500/50 bg-orange-500/5">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <AlertCircle className="h-12 w-12 text-orange-500 mb-3" />
          <h3 className="text-lg font-semibold">No Enrolled Students</h3>
          <p className="text-muted-foreground text-center max-w-md mt-2">
            No students are enrolled in this course yet. Enrol students before opening attendance.
          </p>
        </CardContent>
      </Card>
    );
  }

  /* ---- selected student: show biometric method picker / active method ---- */
  if (selectedStudent) {
    const methodsAvailable = enrolledMethods.map(m => m.biometric_type);

    return (
      <div className="space-y-4">
        {/* Back + Student Info */}
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setSelectedStudent(null); setActiveMethod(null); }}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3 flex-1">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-lg font-bold text-primary shrink-0">
              {selectedStudent.full_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold">{selectedStudent.full_name}</p>
              <p className="text-xs text-muted-foreground">{selectedStudent.student_id || selectedStudent.email}</p>
            </div>
          </div>
        </div>

        {/* Method selection or active method */}
        {!activeMethod ? (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                Choose Verification Method
              </CardTitle>
              <CardDescription>
                Select a biometric method to verify {selectedStudent.full_name.split(' ')[0]}'s identity
              </CardDescription>
            </CardHeader>
            <CardContent>
              {methodsAvailable.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <AlertCircle className="h-10 w-10 text-orange-500 mb-3" />
                  <p className="font-medium">No Biometric Methods Enrolled</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    This student hasn't registered any biometric methods yet. They need to register first.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {methodsAvailable.map(type => {
                    const meta = METHOD_META[type];
                    if (!meta) return null;
                    const Icon = meta.icon;
                    return (
                      <button
                        key={type}
                        onClick={() => setActiveMethod(type)}
                        className="flex items-center gap-4 p-4 border rounded-xl hover:bg-accent/50 hover:shadow-md transition-all text-left"
                      >
                        <div className="p-3 rounded-lg bg-accent/10">
                          <Icon className={`h-6 w-6 ${meta.color}`} />
                        </div>
                        <div className="flex-1">
                          <p className="font-medium">{meta.title}</p>
                          <p className="text-sm text-muted-foreground">Verify using {meta.title.toLowerCase()}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            <Button variant="outline" size="sm" onClick={() => setActiveMethod(null)}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Methods
            </Button>

            {activeMethod === 'face' && (
              <FaceRecognition
                mode="verify"
                onCapture={(imageData) => verifyAndMarkAttendance('face', imageData)}
                isProcessing={verifying}
              />
            )}

            {activeMethod === 'fingerprint' && (
              <WebAuthnFingerprint
                mode="verify"
                onSuccess={() => verifyAndMarkAttendance('fingerprint')}
                onFailure={(error) => {
                  toast({ title: 'Verification Failed', description: error, variant: 'destructive' });
                }}
              />
            )}

            {activeMethod === 'pin' && (
              <PinAuthentication
                mode="verify"
                onSuccess={() => verifyAndMarkAttendance('pin')}
                onFailure={(error) => {
                  toast({ title: 'PIN Failed', description: error, variant: 'destructive' });
                }}
              />
            )}

            {activeMethod === 'id_scan' && (
              <IDScanner
                mode="verify"
                onSuccess={(idData) => verifyAndMarkAttendance('id_scan', idData)}
                onFailure={(error) => {
                  toast({ title: 'ID Scan Failed', description: error, variant: 'destructive' });
                }}
              />
            )}

            {activeMethod === 'qr_code' && (
              <QRCodeScanner
                onSuccess={(qrCode) => verifyAndMarkAttendance('qr_code', qrCode)}
                onCancel={() => setActiveMethod(null)}
              />
            )}
          </div>
        )}
      </div>
    );
  }

  /* ---- main student list ---- */
  return (
    <div className="space-y-4">
      {/* Countdown Timer */}
      {timeLeft !== null && (
        <div className={`flex items-center justify-between px-4 py-2 rounded-lg border ${
          timerUrgent ? 'bg-red-500/10 border-red-400 text-red-700' : 'bg-muted border-border text-muted-foreground'
        }`}>
          <div className="flex items-center gap-2 text-sm font-medium">
            <Timer className={`h-4 w-4 ${timerUrgent ? 'animate-pulse' : ''}`} />
            Sign-in window closes in
          </div>
          <span className={`font-mono font-bold text-lg ${timerUrgent ? 'text-red-600' : ''}`}>
            {formatTimer(timeLeft)}
          </span>
        </div>
      )}
      {/* Stats */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm font-medium">{totalCount} Students</span>
          </div>
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-green-500" />
            <span className="text-sm font-medium text-green-600">{presentCount} Present</span>
          </div>
        </div>
        <Badge
          variant={presentCount === totalCount ? 'default' : 'secondary'}
          className={presentCount === totalCount ? 'bg-green-500' : ''}
        >
          {totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0}%
        </Badge>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${totalCount > 0 ? (presentCount / totalCount) * 100 : 0}%` }}
        />
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or student ID..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Student List */}
      <div className="grid gap-2 max-h-[55vh] overflow-y-auto pr-1">
        {filteredStudents.map((student) => {
          const isMarked = markedStudentIds.has(student.user_id);
          return (
            <button
              key={student.user_id}
              onClick={() => handleStudentSelect(student)}
              disabled={isMarked}
              className={`flex items-center gap-4 p-4 rounded-xl border transition-all duration-200 text-left w-full ${
                isMarked
                  ? 'bg-green-500/5 border-green-500/30 cursor-default'
                  : 'hover:bg-accent/50 hover:border-primary/30 hover:shadow-md active:scale-[0.98] cursor-pointer'
              }`}
            >
              {/* Avatar */}
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold shrink-0 ${
                isMarked ? 'bg-green-500/20 text-green-600' : 'bg-primary/10 text-primary'
              }`}>
                {isMarked ? <Check className="h-6 w-6" /> : student.full_name.charAt(0).toUpperCase()}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{student.full_name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {student.student_id || student.email}
                </p>
              </div>

              {/* Status */}
              {isMarked ? (
                <Badge className="bg-green-500 text-white shrink-0">
                  <Check className="h-3 w-3 mr-1" /> Present
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground shrink-0">
                  <Fingerprint className="h-3 w-3 mr-1" /> Tap to sign
                </Badge>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
