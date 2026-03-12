import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Fingerprint, Check, X, RefreshCw, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

interface WebAuthnFingerprintProps {
  mode: 'register' | 'verify';
  onSuccess: (credentialId?: string) => void;
  onFailure: (error: string) => void;
}

export function WebAuthnFingerprint({ mode, onSuccess, onFailure }: WebAuthnFingerprintProps) {
  const { user } = useAuth();
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [attempts, setAttempts] = useState(0);

  async function handleRegister() {
    if (!user) {
      onFailure('User not authenticated');
      return;
    }

    setStatus('scanning');
    setErrorMessage('');

    try {
      // Check if WebAuthn is supported
      if (!window.PublicKeyCredential) {
        throw new Error('WebAuthn is not supported on this device');
      }

      // Create credential options
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      
      const createOptions: CredentialCreationOptions = {
        publicKey: {
          challenge,
          rp: {
            name: 'University Attendance System',
            id: window.location.hostname,
          },
          user: {
            id: new TextEncoder().encode(user.id),
            name: user.email || 'user',
            displayName: user.email || 'User',
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred',
          },
          timeout: 60000,
          attestation: 'none',
        },
      };

      const credential = await navigator.credentials.create(createOptions) as PublicKeyCredential;
      
      if (!credential) {
        throw new Error('Failed to create credential');
      }

      // Get credential ID
      const credentialId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
      
      // Update profile to mark fingerprint as registered
      await supabase
        .from('profiles')
        .update({ fingerprint_registered: true })
        .eq('user_id', user.id);

      // Store in biometric_credentials table
      await supabase
        .from('biometric_credentials')
        .upsert({
          user_id: user.id,
          fingerprint_template_hash: credentialId,
          is_active: true
        });

      setStatus('success');
      toast({ title: 'Success', description: 'Fingerprint registered successfully!' });
      onSuccess(credentialId);
    } catch (error: any) {
      console.error('Registration error:', error);
      setStatus('error');
      setErrorMessage(error.message || 'Registration failed');
      onFailure(error.message);
    }
  }

  async function handleVerify() {
    if (!user) {
      onFailure('User not authenticated');
      return;
    }

    setStatus('scanning');
    setErrorMessage('');
    setAttempts(prev => prev + 1);

    try {
      if (!window.PublicKeyCredential) {
        throw new Error('WebAuthn is not supported on this device');
      }

      const challenge = crypto.getRandomValues(new Uint8Array(32));

      const getOptions: CredentialRequestOptions = {
        publicKey: {
          challenge,
          timeout: 60000,
          rpId: window.location.hostname,
          userVerification: 'required',
        },
      };

      const credential = await navigator.credentials.get(getOptions) as PublicKeyCredential;
      
      if (!credential) {
        throw new Error('Failed to get credential');
      }

      const credentialId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
      
      setStatus('success');
      toast({ title: 'Success', description: 'Fingerprint verified!' });
      onSuccess(credentialId);
    } catch (error: any) {
      console.error('Authentication error:', error);
      setStatus('error');
      setErrorMessage(error.message || 'Verification failed');
      
      if (attempts >= 2) {
        // After 3 failed attempts, flag the account
        toast({ 
          title: 'Security Alert', 
          description: 'Multiple failed attempts detected. Account may be locked.', 
          variant: 'destructive' 
        });
        
        // Log failed attempt
        await supabase.from('failed_attempts').insert({
          user_id: user.id,
          attempt_type: 'fingerprint',
          user_agent: navigator.userAgent
        });
      }
      
      onFailure(error.message);
    }
  }

  function reset() {
    setStatus('idle');
    setErrorMessage('');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Fingerprint className="h-5 w-5" />
          {mode === 'register' ? 'Register Fingerprint' : 'Fingerprint Verification'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col items-center py-8">
          {/* Fingerprint scanner animation */}
          <div className={`relative w-32 h-40 rounded-2xl border-4 transition-all duration-500 ${
            status === 'scanning' ? 'border-blue-500 animate-pulse' :
            status === 'success' ? 'border-green-500' :
            status === 'error' ? 'border-red-500' :
            'border-muted-foreground/30'
          }`}>
            <Fingerprint className={`absolute inset-0 m-auto h-20 w-20 transition-colors ${
              status === 'scanning' ? 'text-blue-500 animate-pulse' :
              status === 'success' ? 'text-green-500' :
              status === 'error' ? 'text-red-500' :
              'text-muted-foreground/50'
            }`} />
            
            {/* Scanning line animation */}
            {status === 'scanning' && (
              <div className="absolute inset-x-0 h-1 bg-blue-500 animate-scan" 
                   style={{ animation: 'scan 2s ease-in-out infinite' }} />
            )}
            
            {/* Status icons */}
            {status === 'success' && (
              <div className="absolute -top-3 -right-3 bg-green-500 rounded-full p-1">
                <Check className="h-5 w-5 text-white" />
              </div>
            )}
            {status === 'error' && (
              <div className="absolute -top-3 -right-3 bg-red-500 rounded-full p-1">
                <X className="h-5 w-5 text-white" />
              </div>
            )}
          </div>

          {/* Status message */}
          <p className={`mt-4 text-sm font-medium ${
            status === 'scanning' ? 'text-blue-500' :
            status === 'success' ? 'text-green-500' :
            status === 'error' ? 'text-red-500' :
            'text-muted-foreground'
          }`}>
            {status === 'idle' && 'Ready to scan'}
            {status === 'scanning' && 'Place your finger on the sensor...'}
            {status === 'success' && 'Fingerprint recognized!'}
            {status === 'error' && errorMessage}
          </p>

          {attempts > 0 && status === 'error' && (
            <p className="text-xs text-muted-foreground mt-2">
              Attempt {attempts} of 3
            </p>
          )}
        </div>

        <div className="flex gap-2 justify-center">
          {status === 'idle' && (
            <Button 
              onClick={mode === 'register' ? handleRegister : handleVerify}
              size="lg"
            >
              <Fingerprint className="h-5 w-5 mr-2" />
              {mode === 'register' ? 'Register Fingerprint' : 'Verify Now'}
            </Button>
          )}

          {status === 'scanning' && (
            <Button variant="outline" onClick={reset}>
              <X className="h-5 w-5 mr-2" />
              Cancel
            </Button>
          )}

          {(status === 'success' || status === 'error') && (
            <>
              <Button variant="outline" onClick={reset}>
                <RefreshCw className="h-5 w-5 mr-2" />
                Try Again
              </Button>
            </>
          )}
        </div>

        {mode === 'register' && (
          <div className="flex items-start gap-2 p-3 bg-muted rounded-lg text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 text-muted-foreground" />
            <p className="text-muted-foreground">
              Your device's built-in fingerprint sensor will be used. Make sure your finger is clean and dry.
            </p>
          </div>
        )}
      </CardContent>

      <style>{`
        @keyframes scan {
          0%, 100% { top: 0; }
          50% { top: calc(100% - 4px); }
        }
      `}</style>
    </Card>
  );
}
