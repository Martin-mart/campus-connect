import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { FaceRecognition } from '@/components/biometric/FaceRecognition';
import { WebAuthnFingerprint } from '@/components/biometric/WebAuthnFingerprint';
import { PinAuthentication } from '@/components/biometric/PinAuthentication';
import { IDScanner } from '@/components/biometric/IDScanner';
import { Fingerprint, Camera, Key, Scan, QrCode, Check, X, Plus, Shield } from 'lucide-react';
import QRCodeReact from 'qrcode.react';

interface EnrolledBiometric {
  type: 'face' | 'fingerprint' | 'pin' | 'id_scan' | 'qr_code';
  enrolled: boolean;
  enrolledAt?: string;
}

export default function StudentBiometricRegistration() {
  const { user, profile } = useAuth();
  const [enrolledMethods, setEnrolledMethods] = useState<EnrolledBiometric[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentQRCode, setStudentQRCode] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('overview');

  useEffect(() => {
    if (user) {
      fetchEnrolledMethods();
      fetchQRCode();
    }
  }, [user]);

  async function fetchEnrolledMethods() {
    try {
      const { data, error } = await supabase
        .from('student_biometric_registrations')
        .select('biometric_type, created_at')
        .eq('student_id', user?.id)
        .eq('is_active', true);

      if (error) throw error;

      const enrolled: EnrolledBiometric[] = [
        { type: 'face', enrolled: false },
        { type: 'fingerprint', enrolled: false },
        { type: 'pin', enrolled: false },
        { type: 'id_scan', enrolled: false },
        { type: 'qr_code', enrolled: true }, // QR code is auto-generated
      ];

      data?.forEach((item) => {
        const method = enrolled.find((m) => m.type === item.biometric_type);
        if (method) {
          method.enrolled = true;
          method.enrolledAt = item.created_at;
        }
      });

      setEnrolledMethods(enrolled);
    } catch (error: any) {
      console.error('Error fetching biometric enrollments:', error);
      toast({
        title: 'Error',
        description: 'Failed to load biometric registrations.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  async function fetchQRCode() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('student_qr_code')
        .eq('user_id', user?.id)
        .maybeSingle();

      if (error) throw error;

      if (data?.student_qr_code) {
        setStudentQRCode(data.student_qr_code);
      } else {
        // Trigger QR code generation via profile update
        await supabase
          .from('profiles')
          .update({ biometric_enrolled: true })
          .eq('user_id', user?.id);
        
        // Fetch again
        const { data: newData } = await supabase
          .from('profiles')
          .select('student_qr_code')
          .eq('user_id', user?.id)
          .maybeSingle();
        
        if (newData?.student_qr_code) {
          setStudentQRCode(newData.student_qr_code);
        }
      }
    } catch (error: any) {
      console.error('Error fetching QR code:', error);
    }
  }

  async function handleFaceRegistration(imageData: string) {
    try {
      if (!user?.id) throw new Error('Not authenticated');

      // Convert base64 data URL to a Blob for upload
      const base64 = imageData.split(',')[1];
      const byteCharacters = atob(base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'image/jpeg' });

      // Upload to Supabase Storage: face-photos/{userId}/face.jpg
      const filePath = `${user.id}/face.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('face-photos')
        .upload(filePath, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      // Get a signed URL (valid 10 years) so other devices can fetch the photo
      const { data: urlData } = await supabase.storage
        .from('face-photos')
        .createSignedUrl(filePath, 60 * 60 * 24 * 365 * 10);

      const facePhotoUrl = urlData?.signedUrl ?? null;
      const photoHash = await hashData(imageData);

      // Save registration row with the photo URL
      const { error: dbError } = await supabase
        .from('student_biometric_registrations')
        .upsert({
          student_id: user.id,
          biometric_type: 'face',
          biometric_data_hash: photoHash,
          face_photo_url: facePhotoUrl,
          is_active: true,
        } as any);

      if (dbError) throw dbError;

      toast({ title: 'Success', description: 'Face registered successfully!' });
      fetchEnrolledMethods();
      setActiveTab('overview');
    } catch (error: any) {
      console.error('Face registration error:', error);
      toast({
        title: 'Error',
        description: error.message ?? 'Failed to register face.',
        variant: 'destructive',
      });
    }
  }

  async function handleFingerprintRegistration(credentialId?: string) {
    try {
      await supabase
        .from('student_biometric_registrations')
        .upsert({
          student_id: user?.id,
          biometric_type: 'fingerprint',
          biometric_data_hash: credentialId || 'fingerprint_registered',
          is_active: true,
        });

      toast({ title: 'Success', description: 'Fingerprint registered successfully!' });
      fetchEnrolledMethods();
      setActiveTab('overview');
    } catch (error: any) {
      console.error('Fingerprint registration error:', error);
      toast({
        title: 'Error',
        description: 'Failed to register fingerprint.',
        variant: 'destructive',
      });
    }
  }

  async function handlePinRegistration() {
    try {
      // PIN is stored in pin_credentials table
      // We just need to mark it as enrolled in student_biometric_registrations
      await supabase
        .from('student_biometric_registrations')
        .upsert({
          student_id: user?.id,
          biometric_type: 'pin',
          biometric_data_hash: 'pin_registered',
          is_active: true,
        });

      toast({ title: 'Success', description: 'PIN registered successfully!' });
      fetchEnrolledMethods();
      setActiveTab('overview');
    } catch (error: any) {
      console.error('PIN registration error:', error);
    }
  }

  async function handleIDRegistration(idData: { idNumber: string; photoHash: string }) {
    try {
      // Store in id_credentials table
      await supabase
        .from('id_credentials')
        .upsert({
          user_id: user?.id,
          id_number: idData.idNumber,
          id_photo_hash: idData.photoHash,
          id_type: 'university_id',
          is_verified: true,
          is_active: true,
        });

      // Mark as enrolled
      await supabase
        .from('student_biometric_registrations')
        .upsert({
          student_id: user?.id,
          biometric_type: 'id_scan',
          biometric_data_hash: idData.idNumber,
          is_active: true,
        });

      toast({ title: 'Success', description: `ID Card registered: ${idData.idNumber}` });
      fetchEnrolledMethods();
      setActiveTab('overview');
    } catch (error: any) {
      console.error('ID registration error:', error);
      toast({
        title: 'Error',
        description: 'Failed to register ID card.',
        variant: 'destructive',
      });
    }
  }

  async function hashData(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function removeMethod(type: string) {
    try {
      await supabase
        .from('student_biometric_registrations')
        .update({ is_active: false })
        .eq('student_id', user?.id)
        .eq('biometric_type', type);

      toast({ title: 'Removed', description: 'Biometric method removed.' });
      fetchEnrolledMethods();
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to remove method.',
        variant: 'destructive',
      });
    }
  }

  function downloadQRCode() {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `student-qr-${profile?.student_id || 'code'}.png`;
      link.href = url;
      link.click();
    }
  }

  const biometricMethods = [
    {
      type: 'face',
      icon: Camera,
      title: 'Face Recognition',
      description: 'Use your face to mark attendance',
      color: 'text-blue-500',
      bgColor: 'bg-blue-500/10',
    },
    {
      type: 'fingerprint',
      icon: Fingerprint,
      title: 'Fingerprint',
      description: 'Use your fingerprint sensor',
      color: 'text-purple-500',
      bgColor: 'bg-purple-500/10',
    },
    {
      type: 'pin',
      icon: Key,
      title: 'PIN Code',
      description: 'Use a 4-6 digit PIN',
      color: 'text-green-500',
      bgColor: 'bg-green-500/10',
    },
    {
      type: 'id_scan',
      icon: Scan,
      title: 'ID Card Scan',
      description: 'Scan your university ID',
      color: 'text-orange-500',
      bgColor: 'bg-orange-500/10',
    },
    {
      type: 'qr_code',
      icon: QrCode,
      title: 'QR Code',
      description: 'Automatically generated',
      color: 'text-pink-500',
      bgColor: 'bg-pink-500/10',
    },
  ];

  if (loading) {
    return (
      <div className="container max-w-4xl py-8">
        <div className="text-center">Loading...</div>
      </div>
    );
  }

  return (
    <div className="container max-w-4xl py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Biometric Registration</h1>
        <p className="text-muted-foreground mt-2">
          Register your biometric methods to mark attendance during class sessions
        </p>
      </div>

      <div className="flex items-start gap-3 p-4 bg-accent/10 border border-accent/30 rounded-lg">
        <Shield className="h-5 w-5 text-accent flex-shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-medium">Why register biometrics?</p>
          <p className="text-muted-foreground mt-1">
            When a lecturer starts a class session, you'll use one of these methods to quickly and securely mark your attendance.
            Register at least one method to participate in sessions.
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="face">Face</TabsTrigger>
          <TabsTrigger value="fingerprint">Finger</TabsTrigger>
          <TabsTrigger value="pin">PIN</TabsTrigger>
          <TabsTrigger value="id">ID Card</TabsTrigger>
          <TabsTrigger value="qr">QR Code</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Enrolled Methods</CardTitle>
              <CardDescription>
                {enrolledMethods.filter(m => m.enrolled).length} of {enrolledMethods.length} methods registered
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {biometricMethods.map((method) => {
                  const enrolled = enrolledMethods.find(m => m.type === method.type);
                  const Icon = method.icon;
                  
                  return (
                    <div
                      key={method.type}
                      className="flex items-center justify-between p-4 border rounded-lg"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`p-3 rounded-lg ${method.bgColor}`}>
                          <Icon className={`h-6 w-6 ${method.color}`} />
                        </div>
                        <div>
                          <p className="font-medium">{method.title}</p>
                          <p className="text-sm text-muted-foreground">{method.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {enrolled?.enrolled ? (
                          <>
                            <Badge variant="default" className="bg-green-500">
                              <Check className="h-3 w-3 mr-1" /> Enrolled
                            </Badge>
                            {method.type !== 'qr_code' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeMethod(method.type)}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setActiveTab(method.type)}
                          >
                            <Plus className="h-4 w-4 mr-1" /> Enroll
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="face" className="space-y-4 mt-6">
          <FaceRecognition
            mode="register"
            onCapture={handleFaceRegistration}
          />
        </TabsContent>

        <TabsContent value="fingerprint" className="space-y-4 mt-6">
          <WebAuthnFingerprint
            mode="register"
            onSuccess={handleFingerprintRegistration}
            onFailure={(error) => console.error(error)}
          />
        </TabsContent>

        <TabsContent value="pin" className="space-y-4 mt-6">
          <PinAuthentication
            mode="register"
            onSuccess={handlePinRegistration}
            onFailure={(error) => console.error(error)}
          />
        </TabsContent>

        <TabsContent value="id" className="space-y-4 mt-6">
          <IDScanner
            mode="register"
            onSuccess={handleIDRegistration}
            onFailure={(error) => console.error(error)}
          />
        </TabsContent>

        <TabsContent value="qr" className="space-y-4 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Your Student QR Code</CardTitle>
              <CardDescription>
                This QR code is unique to you. Use it to quickly mark attendance.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {studentQRCode ? (
                <>
                  <div className="flex flex-col items-center gap-4 p-8 bg-white rounded-lg">
                    <QRCodeReact
                      value={studentQRCode}
                      size={256}
                      level="H"
                      includeMargin
                    />
                    <p className="text-sm font-mono text-gray-600">{studentQRCode}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={downloadQRCode} variant="outline" className="flex-1">
                      Download QR Code
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground text-center">
                    Save this QR code or show it to mark attendance during sessions
                  </p>
                </>
              ) : (
                <p className="text-center text-muted-foreground">Generating QR code...</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
