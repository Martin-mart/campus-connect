import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCode, X, Check, Camera, AlertCircle, MapPin, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

interface QRCodeScannerProps {
  onSuccess: (qrCode: string) => void;
  onCancel: () => void;
  /** If provided, the scanner also marks attendance directly */
  sessionId?: string;
}

/** Haversine distance in metres between two lat/lng pairs */
function haversineMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000; // Earth radius in m
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function QRCodeScanner({ onSuccess, onCancel, sessionId }: QRCodeScannerProps) {
  const { user } = useAuth();
  const [isScanning, setIsScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    return () => {
      if (isScanning) stopScanner();
    };
  }, [isScanning]);

  async function getStudentLocation(): Promise<{ lat: number; lng: number } | null> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        ()  => resolve(null),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }

  async function handleQRResult(rawValue: string) {
    setChecking(true);
    try {
      // Parse QR payload
      let payload: { type?: string; sessionId?: string; lat?: number | null; lng?: number | null } = {};
      try { payload = JSON.parse(rawValue); } catch { payload = {}; }

      // If classroom lat/lng are embedded, do geofence check
      if (payload.lat != null && payload.lng != null) {
        const studentPos = await getStudentLocation();
        if (studentPos) {
          const dist = haversineMetres(studentPos.lat, studentPos.lng, payload.lat, payload.lng);
          if (dist > 50) {
            toast({
              title: "Too Far Away",
              description: `You are ${Math.round(dist)} m from the classroom. Must be within 50 m.`,
              variant: "destructive",
            });
            setChecking(false);
            return;
          }
        } else {
          toast({
            title: "Location Required",
            description: "Please enable location services to sign in via QR code.",
            variant: "destructive",
          });
          setChecking(false);
          return;
        }
      }

      // Geofence passed (or no location in QR — lecturer may have not enabled GPS)
      const resolvedSessionId = payload.sessionId ?? sessionId;
      setScannedCode(rawValue);

      // Mark attendance if we have a session ID and user
      if (resolvedSessionId && user) {
        const { error } = await supabase.from('attendance_records').upsert({
          session_id: resolvedSessionId,
          student_id: user.id,
          status: 'present',
          verification_method: 'qr_code',
          check_in_time: new Date().toISOString(),
        }, { onConflict: 'student_id,session_id' });

        if (error) throw error;
        toast({ title: "Attendance Marked ✓", description: "You have been marked present via QR code." });
      } else {
        toast({ title: "QR Code Scanned", description: "Verifying attendance…" });
      }

      onSuccess(resolvedSessionId ?? rawValue);
      await stopScanner();
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to process QR code.", variant: "destructive" });
    } finally {
      setChecking(false);
    }
  }

  async function startScanner() {
    try {
      const { camera } = await BarcodeScanner.requestPermissions();
      if (camera !== "granted") {
        toast({
          title: "Camera Permission Required",
          description: "Please grant camera permission to scan QR codes.",
          variant: "destructive",
        });
        return;
      }

      document.body.classList.add("qr-scanner-active");
      setIsScanning(true);

      await BarcodeScanner.addListener("barcodesScanned", async (result) => {
        const barcode = result.barcodes[0];
        if (barcode?.rawValue) {
          await handleQRResult(barcode.rawValue);
        }
      });

      await BarcodeScanner.startScan();
    } catch (error: any) {
      console.error("QR Scanner error:", error);
      toast({
        title: "Scanner Error",
        description: error.message || "Failed to scan QR code.",
        variant: "destructive",
      });
      stopScanner();
    }
  }

  async function stopScanner() {
    try {
      await BarcodeScanner.stopScan();
      await BarcodeScanner.removeAllListeners();
      document.body.classList.remove("qr-scanner-active");
      setIsScanning(false);
    } catch (e) {
      console.error("Error stopping scanner", e);
    }
  }

  function handleCancel() {
    stopScanner();
    onCancel();
  }

  return (
    <>
      {isScanning ? (
        <div className="fixed inset-0 z-50 bg-black/0">
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {/* Scanner frame */}
            <div className="relative w-64 h-64 border-4 border-white/50 rounded-2xl">
              <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-accent rounded-tl-xl"></div>
              <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-accent rounded-tr-xl"></div>
              <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-accent rounded-bl-xl"></div>
              <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-accent rounded-br-xl"></div>

              <div className="absolute inset-0 overflow-hidden">
                <div
                  className="h-1 bg-accent animate-scan-line"
                  style={{ animation: "scanLine 2s ease-in-out infinite" }}
                />
              </div>
            </div>

            {checking ? (
              <div className="flex items-center gap-2 text-white mt-8">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-lg font-medium">Verifying location…</span>
              </div>
            ) : (
              <p className="text-white text-lg font-medium mt-8 drop-shadow-md">
                Position QR Code in frame
              </p>
            )}

            <div className="flex items-center gap-2 mt-3 text-white/70 text-sm">
              <MapPin className="h-4 w-4" />
              Must be within 50 m of classroom
            </div>

            <Button
              variant="outline"
              onClick={handleCancel}
              className="mt-8 bg-white/10 hover:bg-white/20 text-white border-white/30 backdrop-blur-sm"
            >
              <X className="h-5 w-5 mr-2" />
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5" />
              Scan QR Code
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-lg">
              <QrCode className="h-24 w-24 text-muted-foreground/50 mb-4" />
              <p className="text-sm text-muted-foreground text-center mb-1">
                Scan the QR code displayed by your lecturer to mark attendance
              </p>
              <p className="text-xs text-muted-foreground/70 text-center mb-4 flex items-center gap-1">
                <MapPin className="h-3 w-3" /> You must be within 50 m of the classroom
              </p>
              <Button onClick={startScanner} size="lg">
                <Camera className="h-5 w-5 mr-2" />
                Start QR Scanner
              </Button>
            </div>

            {scannedCode && (
              <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                <Check className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-sm font-medium">Attendance Marked</p>
                  <p className="text-xs text-muted-foreground font-mono">{scannedCode.slice(0, 40)}…</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <style>{`
        @keyframes scanLine {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(250px); }
        }
        .qr-scanner-active {
          background: transparent !important;
          --background: transparent !important;
        }
        body.qr-scanner-active,
        body.qr-scanner-active #root,
        body.qr-scanner-active .min-h-screen {
            background: transparent !important;
        }
      `}</style>
    </>
  );
}
