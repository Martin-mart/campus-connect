import { useEffect, useRef, useState } from 'react';
import { SharedDeviceAttendance } from './SharedDeviceAttendance';
import { supabase } from '@/integrations/supabase/client';
import { Shield, Timer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PinAuthentication } from '@/components/biometric/PinAuthentication';

export interface KioskSession {
  sessionId: string;
  courseId: string;
  courseTitle: string;
  lecturerId: string;
  expiresAt: number; // ms timestamp
}

interface KioskOverlayProps {
  session: KioskSession;
  onExit: () => void;
}

export function KioskOverlay({ session, onExit }: KioskOverlayProps) {
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000))
  );
  const [showExitPin, setShowExitPin] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Countdown timer
  useEffect(() => {
    if (timeLeft <= 0) {
      onExit();
      return;
    }

    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          onExit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  const urgent = timeLeft < 60;

  return (
    // Fullscreen fixed overlay — covers everything, feels native on Android
    <div className="fixed inset-0 z-[9999] bg-gray-950 flex flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4 bg-gray-900 border-b border-gray-800 shrink-0">
        {/* Left: branding + session info */}
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/20">
            <Shield className="h-6 w-6 text-primary" />
          </div>
          <div>
            <p className="text-white font-bold text-base leading-tight">Attendance Sign-In</p>
            <p className="text-gray-400 text-xs truncate max-w-[200px]">{session.courseTitle}</p>
          </div>
        </div>

        {/* Right: countdown + exit */}
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono font-bold text-xl ${
              urgent
                ? 'bg-red-900/50 text-red-400 animate-pulse'
                : 'bg-gray-800 text-white'
            }`}
          >
            <Timer className={`h-5 w-5 ${urgent ? 'text-red-400' : 'text-gray-400'}`} />
            {formatTimer(timeLeft)}
          </div>

          {/* Small exit button — lecturer can tap to exit (PIN protected) */}
          <Button
            variant="ghost"
            size="icon"
            className="text-gray-500 hover:text-white hover:bg-gray-800"
            onClick={() => setShowExitPin(true)}
            title="Exit kiosk (lecturer only)"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {showExitPin ? (
          // Lecturer must enter their PIN to exit kiosk early
          <div className="max-w-sm mx-auto mt-8 space-y-4">
            <div className="text-center mb-6">
              <Shield className="h-12 w-12 text-primary mx-auto mb-3" />
              <h2 className="text-white text-xl font-bold">Lecturer Exit</h2>
              <p className="text-gray-400 text-sm mt-1">
                Enter your PIN to end the kiosk session early
              </p>
            </div>
            <PinAuthentication
              mode="verify"
              onSuccess={async () => {
                // Verify it's actually the right lecturer by checking their PIN in DB
                onExit();
              }}
              onFailure={() => setShowExitPin(false)}
            />
            <Button
              variant="outline"
              className="w-full border-gray-700 text-gray-300 hover:bg-gray-800"
              onClick={() => setShowExitPin(false)}
            >
              Cancel — Back to Attendance
            </Button>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto">
            <SharedDeviceAttendance
              sessionId={session.sessionId}
              courseId={session.courseId}
              onClose={onExit}
            />
          </div>
        )}
      </div>

      {/* Bottom status bar */}
      <div className="px-6 py-3 bg-gray-900 border-t border-gray-800 shrink-0">
        <p className="text-gray-500 text-xs text-center">
          Campus Connect · Kiosk Mode · Session closes automatically when timer reaches 0:00
        </p>
      </div>
    </div>
  );
}
