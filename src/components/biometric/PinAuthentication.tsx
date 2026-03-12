import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Key, Check, X, Eye, EyeOff } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

/** Convert string to SHA-256 hash using Web Crypto API */
async function hashPin(pin: string, salt: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(pin + salt);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

interface PinAuthenticationProps {
  mode: 'register' | 'verify';
  onSuccess: () => void;
  onFailure: (error: string) => void;
}

export function PinAuthentication({ mode, onSuccess, onFailure }: PinAuthenticationProps) {
  const { user } = useAuth();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [attempts, setAttempts] = useState(0);

  async function handleRegister() {
    if (!user) {
      onFailure('User not authenticated');
      return;
    }

    if (pin.length < 4 || pin.length > 6) {
      toast({ title: 'Invalid PIN', description: 'PIN must be 4-6 digits', variant: 'destructive' });
      return;
    }

    if (pin !== confirmPin) {
      toast({ title: 'PIN Mismatch', description: 'PINs do not match', variant: 'destructive' });
      return;
    }

    setStatus('processing');

    try {
      // Hash the PIN properly
      const pinHash = await hashPin(pin, user.id);

      // Store PIN in database
      await supabase
        .from('pin_credentials')
        .upsert({
          user_id: user.id,
          pin_hash: pinHash,
          is_active: true
        });

      // Update profile
      await supabase
        .from('profiles')
        .update({ pin_registered: true })
        .eq('user_id', user.id);

      setStatus('success');
      toast({ title: 'Success', description: 'PIN registered successfully!' });
      onSuccess();
    } catch (error: any) {
      setStatus('error');
      onFailure(error.message);
    }
  }

  async function handleVerify() {
    if (!user) {
      onFailure('User not authenticated');
      return;
    }

    setStatus('processing');
    setAttempts(prev => prev + 1);

    try {
      const pinHash = await hashPin(pin, user.id);

      const { data, error } = await supabase
        .from('pin_credentials')
        .select('pin_hash')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;

      if (data?.pin_hash === pinHash) {
        setStatus('success');
        toast({ title: 'Success', description: 'PIN verified!' });
        onSuccess();
      } else {
        setStatus('error');
        
        if (attempts >= 2) {
          // Log failed attempt after 3 tries
          await supabase.from('failed_attempts').insert({
            user_id: user.id,
            attempt_type: 'pin',
            user_agent: navigator.userAgent
          });
          
          toast({ 
            title: 'Security Alert', 
            description: 'Multiple failed attempts detected.', 
            variant: 'destructive' 
          });
        }
        
        onFailure('Invalid PIN');
      }
    } catch (error: any) {
      setStatus('error');
      onFailure(error.message);
    }
  }

  function reset() {
    setPin('');
    setConfirmPin('');
    setStatus('idle');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-5 w-5" />
          {mode === 'register' ? 'Set PIN Code' : 'PIN Verification'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-4">
          <div className="relative">
            <Label htmlFor="pin">
              {mode === 'register' ? 'Enter PIN (4-6 digits)' : 'Enter your PIN'}
            </Label>
            <div className="relative">
              <Input
                id="pin"
                type={showPin ? 'text' : 'password'}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                maxLength={6}
                className="pr-10 text-2xl tracking-widest text-center font-mono"
                disabled={status === 'processing' || status === 'success'}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full"
                onClick={() => setShowPin(!showPin)}
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <Label htmlFor="confirmPin">Confirm PIN</Label>
              <Input
                id="confirmPin"
                type={showPin ? 'text' : 'password'}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                maxLength={6}
                className="pr-10 text-2xl tracking-widest text-center font-mono"
                disabled={status === 'processing' || status === 'success'}
              />
            </div>
          )}
        </div>

        {status === 'success' && (
          <div className="flex items-center justify-center gap-2 text-green-500">
            <Check className="h-5 w-5" />
            <span>{mode === 'register' ? 'PIN registered!' : 'PIN verified!'}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="flex items-center justify-center gap-2 text-red-500">
            <X className="h-5 w-5" />
            <span>Invalid PIN. Attempt {attempts} of 3</span>
          </div>
        )}

        <div className="flex gap-2 justify-center">
          {status === 'idle' || status === 'error' ? (
            <Button 
              onClick={mode === 'register' ? handleRegister : handleVerify}
              disabled={pin.length < 4 || (mode === 'register' && confirmPin.length < 4)}
              className="w-full"
            >
              {mode === 'register' ? 'Set PIN' : 'Verify PIN'}
            </Button>
          ) : status === 'processing' ? (
            <Button disabled className="w-full">
              Processing...
            </Button>
          ) : (
            <Button variant="outline" onClick={reset} className="w-full">
              {mode === 'register' ? 'Change PIN' : 'Try Again'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
