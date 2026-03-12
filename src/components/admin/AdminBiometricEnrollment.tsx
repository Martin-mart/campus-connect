import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Fingerprint, Camera, Key, AlertCircle, Check, RefreshCw, Loader } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { FaceRecognition } from '@/components/biometric/FaceRecognition';
import { supabase } from '@/integrations/supabase/client';
import type { Profile } from '@/types/database';

interface AdminBiometricEnrollmentProps {
  isOpen: boolean;
  user: Profile | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface BioState {
  face: boolean;
  fingerprint: boolean;
  pin: string;
  confirmPin: string;
}

const defaultBioState: BioState = {
  face: false,
  fingerprint: false,
  pin: '',
  confirmPin: '',
};

export function AdminBiometricEnrollment({ isOpen, user, onClose, onSuccess }: AdminBiometricEnrollmentProps) {
  const [bioForm, setBioForm] = useState<BioState>(defaultBioState);
  const [saving, setSaving] = useState(false);
  const [enrollingFingerprintMode, setEnrollingFingerprintMode] = useState(false);
  const [enrollingFaceMode, setEnrollingFaceMode] = useState(false);
  const [fingerprintAttempts, setFingerprintAttempts] = useState(0);
  const [credentialId, setCredentialId] = useState<string | null>(null);

  // Initialize form with existing biometric status
  const handleDialogOpen = () => {
    if (user) {
      setBioForm({
        face: user.face_embedding_registered || false,
        fingerprint: user.fingerprint_registered || false,
        pin: '',
        confirmPin: '',
      });
      setEnrollingFingerprintMode(false);
      setFingerprintAttempts(0);
      setCredentialId(null);
    }
  };

  const handleDialogClose = () => {
    setBioForm(defaultBioState);
    setEnrollingFingerprintMode(false);
    setEnrollingFaceMode(false);
    setFingerprintAttempts(0);
    setCredentialId(null);
    onClose();
  };

  const handleFaceCapture = (imageData: string) => {
    setBioForm(prev => ({ ...prev, face: true }));
    setEnrollingFaceMode(false);
    toast({ title: 'Success', description: 'Face captured successfully.' });
  };

  async function handleEnrollFingerprint() {
    if (!user) return;

    setEnrollingFingerprintMode(true);
    setFingerprintAttempts(prev => prev + 1);

    try {
      // Check if WebAuthn is supported
      if (!window.PublicKeyCredential) {
        throw new Error('WebAuthn is not supported on this device');
      }

      // Generate a more realistic credential for fingerprint enrollment
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      
      const createOptions: CredentialCreationOptions = {
        publicKey: {
          challenge,
          rp: {
            name: 'University Attendance System',
            id: window.location.hostname,
          },
          user: {
            id: new TextEncoder().encode(user.user_id),
            name: user.email || 'user',
            displayName: user.full_name || 'User',
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },   // ES256
            { alg: -257, type: 'public-key' }, // RS256
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred',
          },
          timeout: 60000,
          attestation: 'direct',
        },
      };

      const credential = await navigator.credentials.create(createOptions) as PublicKeyCredential;
      
      if (!credential) {
        throw new Error('Fingerprint enrollment failed. Please try again.');
      }

      // Encode credential ID for storage
      const enrolledCredentialId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
      
      setCredentialId(enrolledCredentialId);
      setBioForm(prev => ({ ...prev, fingerprint: true }));
      
      toast({ 
        title: 'Success', 
        description: `Fingerprint enrolled successfully for ${user.full_name}` 
      });

      setEnrollingFingerprintMode(false);
    } catch (error: any) {
      console.error('Fingerprint enrollment error:', error);
      
      if (fingerprintAttempts >= 3) {
        toast({ 
          title: 'Enrollment Failed', 
          description: 'Too many failed attempts. Please try again later.', 
          variant: 'destructive' 
        });
        setEnrollingFingerprintMode(false);
      } else {
        toast({ 
          title: 'Fingerprint Enrollment Failed', 
          description: error.message || 'Failed to enroll fingerprint. Please try again.',
          variant: 'destructive' 
        });
      }
    }
  }

  async function handleSave() {
    if (!user) return;

    if (bioForm.pin && bioForm.pin !== bioForm.confirmPin) {
      toast({ 
        title: 'Error', 
        description: 'PIN codes do not match', 
        variant: 'destructive' 
      });
      return;
    }

    if (bioForm.pin && bioForm.pin.length < 4) {
      toast({ 
        title: 'Error', 
        description: 'PIN must be at least 4 digits', 
        variant: 'destructive' 
      });
      return;
    }

    setSaving(true);

    try {
      // Update profile biometric status
      const { error: profileErr } = await supabase
        .from('profiles')
        .update({
          face_embedding_registered: bioForm.face,
          fingerprint_registered: bioForm.fingerprint,
          pin_registered: bioForm.pin ? true : user.pin_registered,
        })
        .eq('user_id', user.user_id);

      if (profileErr) throw profileErr;

      // Upsert biometric credentials
      const { data: existingCred } = await supabase
        .from('biometric_credentials')
        .select('id')
        .eq('user_id', user.user_id)
        .maybeSingle();

      const fingerprintHash = bioForm.fingerprint ? (credentialId || 'enrolled_by_admin') : null;

      if (existingCred) {
        const { error: updateErr } = await supabase
          .from('biometric_credentials')
          .update({
            face_template_hash: bioForm.face ? 'enrolled_by_admin' : null,
            fingerprint_template_hash: fingerprintHash,
            is_active: true,
          })
          .eq('user_id', user.user_id);

        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase
          .from('biometric_credentials')
          .insert({
            user_id: user.user_id,
            face_template_hash: bioForm.face ? 'enrolled_by_admin' : null,
            fingerprint_template_hash: fingerprintHash,
            is_active: true,
          });

        if (insertErr) throw insertErr;
      }

      // Save PIN if provided
      if (bioForm.pin) {
        const { data: existingPin } = await supabase
          .from('pin_credentials')
          .select('id')
          .eq('user_id', user.user_id)
          .maybeSingle();

        if (existingPin) {
          await supabase
            .from('pin_credentials')
            .update({ pin_hash: bioForm.pin, is_active: true })
            .eq('user_id', user.user_id);
        } else {
          await supabase
            .from('pin_credentials')
            .insert({ user_id: user.user_id, pin_hash: bioForm.pin, is_active: true });
        }
      }

      toast({ 
        title: 'Success', 
        description: `Biometrics updated successfully for ${user.full_name}` 
      });
      
      onSuccess();
      handleDialogClose();
    } catch (error: any) {
      console.error('Save error:', error);
      toast({ 
        title: 'Error', 
        description: error.message || 'Failed to save biometrics', 
        variant: 'destructive' 
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (open) {
        handleDialogOpen();
      } else {
        handleDialogClose();
      }
    }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Fingerprint className="h-5 w-5" />
            Biometric Enrollment
          </DialogTitle>
          <DialogDescription>
            Register biometric data for {user?.full_name}
          </DialogDescription>
        </DialogHeader>

        {user && (
          <div className="space-y-5">
            {/* User Info Card */}
            <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
              <Avatar className="h-10 w-10">
                <AvatarImage src={user.avatar_url || ''} />
                <AvatarFallback>{user.full_name.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <div className="font-medium">{user.full_name}</div>
                <div className="text-sm text-muted-foreground">{user.email}</div>
              </div>
            </div>

            {/* Face Recognition */}
            <Card className="border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Camera className="h-4 w-4" />
                  Face Recognition
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {enrollingFaceMode ? (
                  <FaceRecognition
                    mode="register"
                    onCapture={handleFaceCapture}
                  />
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-muted-foreground">
                        {bioForm.face ? 'Facial template is registered' : 'Register facial template'}
                      </div>
                      <div className="flex gap-2">
                        {bioForm.face && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setBioForm(prev => ({ ...prev, face: false }))}
                          >
                           Remove
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={bioForm.face ? "default" : "outline"}
                          onClick={() => setEnrollingFaceMode(true)}
                        >
                          {bioForm.face ? <><RefreshCw className="h-4 w-4 mr-1" />Retake</> : 'Enroll Face'}
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Fingerprint Registration */}
            <Card className="border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Fingerprint className="h-4 w-4" />
                  Fingerprint (WebAuthn)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {enrollingFingerprintMode ? (
                  <Alert>
                    <Loader className="h-4 w-4 animate-spin" />
                    <AlertDescription>
                      Please provide your fingerprint on your device's biometric sensor...
                    </AlertDescription>
                  </Alert>
                ) : credentialId ? (
                  <Alert className="border-green-200 bg-green-50">
                    <Check className="h-4 w-4 text-green-600" />
                    <AlertDescription className="text-green-700">
                      Fingerprint successfully enrolled and stored
                    </AlertDescription>
                  </Alert>
                ) : user.fingerprint_registered && !credentialId ? (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Fingerprint already enrolled for this user
                    </AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex gap-2">
                  <Button 
                    onClick={handleEnrollFingerprint}
                    disabled={enrollingFingerprintMode || (!!bioForm.fingerprint && !!credentialId)}
                    className="flex-1"
                  >
                    {enrollingFingerprintMode ? (
                      <><Loader className="h-4 w-4 mr-2 animate-spin" />Scanning...</>
                    ) : credentialId ? (
                      <><Check className="h-4 w-4 mr-2" />Enrolled</>
                    ) : (
                      <><Fingerprint className="h-4 w-4 mr-2" />Enroll Fingerprint</>
                    )}
                  </Button>
                  {credentialId && (
                    <Button 
                      onClick={() => {
                        setCredentialId(null);
                        setBioForm(prev => ({ ...prev, fingerprint: false }));
                        setFingerprintAttempts(0);
                      }}
                      variant="outline"
                      size="icon"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                {fingerprintAttempts > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Attempts: {fingerprintAttempts}/3
                  </p>
                )}

                <p className="text-xs text-muted-foreground">
                  WebAuthn uses the device's biometric sensor to securely store and verify fingerprints.
                </p>
              </CardContent>
            </Card>

            {/* PIN Code */}
            <div className="p-3 border rounded-lg space-y-3">
              <div className="flex items-center gap-3">
                <Key className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="font-medium text-sm">PIN Code</p>
                  <p className="text-xs text-muted-foreground">
                    {user.pin_registered ? 'PIN already set — enter new to change' : 'Set a 4+ digit PIN'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input 
                  type="password" 
                  placeholder="Enter PIN" 
                  value={bioForm.pin} 
                  onChange={(e) => setBioForm({ ...bioForm, pin: e.target.value })} 
                  maxLength={8} 
                />
                <Input 
                  type="password" 
                  placeholder="Confirm PIN" 
                  value={bioForm.confirmPin} 
                  onChange={(e) => setBioForm({ ...bioForm, confirmPin: e.target.value })} 
                  maxLength={8} 
                />
              </div>
            </div>

            {/* Footer */}
            <DialogFooter>
              <Button variant="outline" onClick={handleDialogClose}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || enrollingFingerprintMode || enrollingFaceMode}>
                {saving ? 'Saving...' : 'Save Biometrics'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
