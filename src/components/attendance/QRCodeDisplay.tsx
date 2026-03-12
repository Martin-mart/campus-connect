import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { QrCode, RefreshCw, Copy, Check, MapPin, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface QRCodeDisplayProps {
  sessionId: string;
  sessionTitle?: string;
  expiresAt?: Date;
  onRefresh?: () => void;
}

export function QRCodeDisplay({ sessionId, sessionTitle, expiresAt, onRefresh }: QRCodeDisplayProps) {
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  // Capture classroom location when component mounts
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocError('Geolocation not supported on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLocation({ lat, lng });
        // Save to class_sessions for server-side geofence reference
        try {
          await supabase
            .from('class_sessions')
            .update({ location_lat: lat, location_lng: lng })
            .eq('id', sessionId);
        } catch {
          // non-fatal: columns may not exist, QR still works
        }
      },
      (err) => {
        setLocError('Location unavailable — geofencing disabled');
        console.warn('Geolocation error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [sessionId]);

  // QR payload includes lat/lng so the scanner can verify proximity
  const qrValue = JSON.stringify({
    type: 'attendance',
    sessionId,
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
    timestamp: Date.now(),
    nonce: Math.random().toString(36).substring(7),
  });

  useEffect(() => {
    if (!expiresAt) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0 && onRefresh) onRefresh();
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onRefresh]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(sessionId);
      setCopied(true);
      toast({ title: 'Copied!', description: 'Session code copied to clipboard' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Error', description: 'Failed to copy code', variant: 'destructive' });
    }
  }

  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5" />
            Attendance QR Code
          </div>
          {timeLeft !== null && (
            <Badge variant={timeLeft < 30 ? 'destructive' : 'secondary'}>
              Expires in {formatTime(timeLeft)}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center space-y-4">
        {sessionTitle && (
          <p className="text-sm text-muted-foreground text-center">{sessionTitle}</p>
        )}

        <div className="bg-white p-4 rounded-xl shadow-inner">
          <QRCodeSVG
            value={qrValue}
            size={200}
            level="H"
            includeMargin
            imageSettings={{
              src: '/favicon.ico',
              height: 24,
              width: 24,
              excavate: true,
            }}
          />
        </div>

        {/* Geolocation status */}
        {location ? (
          <div className="flex items-center gap-1.5 text-xs text-green-600">
            <MapPin className="h-3.5 w-3.5" />
            Location captured — 50 m geofence active
          </div>
        ) : locError ? (
          <div className="flex items-center gap-1.5 text-xs text-amber-600">
            <AlertCircle className="h-3.5 w-3.5" />
            {locError}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
            <MapPin className="h-3.5 w-3.5" />
            Capturing classroom location…
          </div>
        )}

        <div className="flex items-center gap-2">
          <code className="bg-muted px-3 py-2 rounded-lg font-mono text-lg">
            {sessionId.slice(0, 8).toUpperCase()}
          </code>
          <Button variant="outline" size="icon" onClick={copyCode}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>

        {onRefresh && (
          <Button variant="outline" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Generate New Code
          </Button>
        )}

        <p className="text-xs text-muted-foreground text-center max-w-xs">
          Students scan this QR code within 50 m of the classroom to mark attendance.
        </p>
      </CardContent>
    </Card>
  );
}
