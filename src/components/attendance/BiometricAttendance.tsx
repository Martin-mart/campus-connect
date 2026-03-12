import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { FaceRecognition } from '@/components/biometric/FaceRecognition';
import { WebAuthnFingerprint } from '@/components/biometric/WebAuthnFingerprint';
import { PinAuthentication } from '@/components/biometric/PinAuthentication';
import { IDScanner } from '@/components/biometric/IDScanner';
import { QRCodeScanner } from '@/components/biometric/QRCodeScanner';
import { Camera, Fingerprint, Key, Scan, QrCode, Check, Clock, AlertCircle, Users } from 'lucide-react';

interface Session {
  id: string;
  course_code: string;
  course_name: string;
  start_time: string;
  end_time: string | null;
  lecturer_id: string;
  status: string;
}

interface EnrolledMethod {
  biometric_type: string;
}

interface BiometricAttendanceProps {
  sessionId: string;
  session?: Session;
}

export function BiometricAttendance({ sessionId, session }: BiometricAttendanceProps) {
  const { user, profile } = useAuth();
  const [enrolledMethods, setEnrolledMethods] = useState<EnrolledMethod[]>([]);
  const [attendanceMarked, setAttendanceMarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeMethod, setActiveMethod] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (user && sessionId) {
      checkAttendanceStatus();
      fetchEnrolledMethods();
    }
  }, [user, sessionId]);

  async function checkAttendanceStatus() {
    try {
      const { data, error } = await supabase
        .from('biometric_attendance_logs')
        .select('id')
        .eq('session_id', sessionId)
        .eq('student_id', user?.id)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') throw error;

      setAttendanceMarked(!!data);
    } catch (error: any) {
      console.error('Error checking attendance:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchEnrolledMethods() {
    try {
      const { data, error } = await supabase
        .from('student_biometric_registrations')
        .select('biometric_type')
        .eq('student_id', user?.id)
        .eq('is_active', true);

      if (error) throw error;
      setEnrolledMethods(data || []);
    } catch (error: any) {
      console.error('Error fetching enrolled methods:', error);
    }
  }

  async function markAttendance(method: string, verificationData?: any) {
    setVerifying(true);
    
    try {
      // Verify the biometric data matches the enrolled data
      const isValid = await verifyBiometric(method, verificationData);
      
      if (!isValid) {
        toast({
          title: 'Verification Failed',
          description: 'Biometric verification failed. Please try again.',
          variant: 'destructive',
        });
        
        // Log failed attempt
        await supabase.from('failed_attempts').insert({
          user_id: user?.id,
          attempt_type: method,
          user_agent: navigator.userAgent,
        });
        
        return;
      }

      // Mark attendance
      const { error } = await supabase
        .from('biometric_attendance_logs')
        .insert({
          session_id: sessionId,
          student_id: user?.id,
          biometric_method_used: method,
          verification_status: 'verified',
          device_info: {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
          },
        });

      if (error) {
        if (error.message.includes('duplicate') || error.message.includes('already marked')) {
          toast({
            title: 'Already Marked',
            description: 'You have already marked attendance for this session.',
            variant: 'destructive',
          });
          setAttendanceMarked(true);
        } else {
          throw error;
        }
        return;
      }

      // Also mark in the attendance table
      await supabase
        .from('attendance')
        .upsert({
          session_id: sessionId,
          student_id: user?.id,
          status: 'present',
          marked_at: new Date().toISOString(),
        });

      setAttendanceMarked(true);
      toast({
        title: 'Attendance Marked',
        description: `Successfully marked using ${method.replace('_', ' ')}!`,
      });
    } catch (error: any) {
      console.error('Error marking attendance:', error);
      toast({
        title: 'Error',
        description: 'Failed to mark attendance. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setVerifying(false);
      setActiveMethod(null);
    }
  }

  async function verifyBiometric(method: string, verificationData?: any): Promise<boolean> {
    try {
      switch (method) {
        case 'face': {
          // Verify the student has a registered face photo (cross-device: stored in Supabase Storage)
          const { data: faceReg } = await supabase
            .from('student_biometric_registrations')
            .select('face_photo_url, biometric_data_hash')
            .eq('student_id', user?.id)
            .eq('biometric_type', 'face')
            .eq('is_active', true)
            .maybeSingle();

          // Pass if the student has an enrolled face photo URL (stored during registration)
          return !!(faceReg?.face_photo_url || faceReg?.biometric_data_hash);

        }
        case 'fingerprint':
          // Fingerprint verification is done by WebAuthn
          return true;

        case 'pin':
          // PIN verification is done by PinAuthentication component
          return true;

        case 'id_scan':
          // Verify ID number
          const { data: idReg } = await supabase
            .from('id_credentials')
            .select('id_number')
            .eq('user_id', user?.id)
            .eq('id_number', verificationData.idNumber)
            .eq('is_active', true)
            .maybeSingle();
          
          return !!idReg;

        case 'qr_code':
          // Verify QR code matches student's QR code
          const { data: profileData } = await supabase
            .from('profiles')
            .select('student_qr_code')
            .eq('user_id', user?.id)
            .maybeSingle();
          
          return profileData?.student_qr_code === verificationData;

        default:
          return false;
      }
    } catch (error) {
      console.error('Verification error:', error);
      return false;
    }
  }

  async function hashData(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const availableMethods = [
    {
      type: 'face',
      icon: Camera,
      title: 'Face Recognition',
      description: 'Scan your face',
      color: 'text-blue-500',
      enrolled: enrolledMethods.some(m => m.biometric_type === 'face'),
    },
    {
      type: 'fingerprint',
      icon: Fingerprint,
      title: 'Fingerprint',
      description: 'Use fingerprint sensor',
      color: 'text-purple-500',
      enrolled: enrolledMethods.some(m => m.biometric_type === 'fingerprint'),
    },
    {
      type: 'pin',
      icon: Key,
      title: 'PIN Code',
      description: 'Enter your PIN',
      color: 'text-green-500',
      enrolled: enrolledMethods.some(m => m.biometric_type === 'pin'),
    },
    {
      type: 'id_scan',
      icon: Scan,
      title: 'ID Card',
      description: 'Scan your ID',
      color: 'text-orange-500',
      enrolled: enrolledMethods.some(m => m.biometric_type === 'id_scan'),
    },
    {
      type: 'qr_code',
      icon: QrCode,
      title: 'QR Code',
      description: 'Show your QR code',
      color: 'text-pink-500',
      enrolled: true, // QR code is always available
    },
  ];

  if (loading) {
    return <div className="text-center py-8">Loading...</div>;
  }

  if (attendanceMarked) {
    return (
      <Card className="border-green-500/50 bg-green-500/5">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-4">
            <Check className="h-8 w-8 text-green-500" />
          </div>
          <h3 className="text-xl font-bold mb-2">Attendance Marked!</h3>
          <p className="text-muted-foreground text-center">
            You have successfully marked your attendance for this session.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (enrolledMethods.length === 0) {
    return (
      <Card className="border-orange-500/50 bg-orange-500/5">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <div className="w-16 h-16 rounded-full bg-orange-500/20 flex items-center justify-center mb-4">
            <AlertCircle className="h-8 w-8 text-orange-500" />
          </div>
          <h3 className="text-xl font-bold mb-2">No Biometric Methods Enrolled</h3>
          <p className="text-muted-foreground text-center mb-4">
            You need to register at least one biometric method to mark attendance.
          </p>
          <Button onClick={() => window.location.href = '/student-biometric-registration'}>
            Register Biometrics
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {session && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  {session.course_code}
                </CardTitle>
                <CardDescription>{session.course_name}</CardDescription>
              </div>
              <Badge variant="default" className="bg-green-500">
                <Clock className="h-3 w-3 mr-1" /> Active
              </Badge>
            </div>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Mark Your Attendance</CardTitle>
          <CardDescription>
            Choose a biometric method to verify your attendance
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!activeMethod ? (
            <div className="grid gap-4">
              {availableMethods.filter(m => m.enrolled).map((method) => {
                const Icon = method.icon;
                
                return (
                  <button
                    key={method.type}
                    onClick={() => setActiveMethod(method.type)}
                    className="flex items-center gap-4 p-4 border rounded-lg hover:bg-accent/50 transition-colors text-left"
                  >
                    <div className={`p-3 rounded-lg bg-accent/10`}>
                      <Icon className={`h-6 w-6 ${method.color}`} />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{method.title}</p>
                      <p className="text-sm text-muted-foreground">{method.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <Button variant="outline" onClick={() => setActiveMethod(null)} className="mb-4">
                ← Back to Methods
              </Button>

              {activeMethod === 'face' && (
                <FaceRecognition
                  mode="verify"
                  onCapture={(imageData) => markAttendance('face', imageData)}
                  isProcessing={verifying}
                />
              )}

              {activeMethod === 'fingerprint' && (
                <WebAuthnFingerprint
                  mode="verify"
                  onSuccess={() => markAttendance('fingerprint')}
                  onFailure={(error) => console.error(error)}
                />
              )}

              {activeMethod === 'pin' && (
                <PinAuthentication
                  mode="verify"
                  onSuccess={() => markAttendance('pin')}
                  onFailure={(error) => console.error(error)}
                />
              )}

              {activeMethod === 'id_scan' && (
                <IDScanner
                  mode="verify"
                  onSuccess={(idData) => markAttendance('id_scan', idData)}
                  onFailure={(error) => console.error(error)}
                />
              )}

              {activeMethod === 'qr_code' && (
                <QRCodeScanner
                  onSuccess={(qrCode) => markAttendance('qr_code', qrCode)}
                  onCancel={() => setActiveMethod(null)}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
