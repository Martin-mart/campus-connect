import { useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Camera, QrCode, Check, X, Keyboard } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface QRCodeScannerProps {
  onScan: (data: string) => void;
  onManualEntry?: (code: string) => void;
}

export function QRCodeScanner({ onScan, onManualEntry }: QRCodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [scanResult, setScanResult] = useState<'success' | 'error' | null>(null);

  async function startScanner() {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }
      setIsScanning(true);

      // In production, use a proper QR code scanning library like @zxing/browser
      // This is a simplified simulation
      simulateQRScan();
    } catch (error) {
      console.error('Camera error:', error);
      toast({ 
        title: 'Camera Error', 
        description: 'Could not access camera. Try manual entry instead.', 
        variant: 'destructive' 
      });
      setManualMode(true);
    }
  }

  function stopScanner() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsScanning(false);
  }

  function simulateQRScan() {
    // Simulate QR detection after 2-3 seconds
    setTimeout(() => {
      if (isScanning) {
        const simulatedData = JSON.stringify({
          type: 'attendance',
          sessionId: 'demo-session-123',
          timestamp: Date.now()
        });
        
        try {
          const parsed = JSON.parse(simulatedData);
          if (parsed.type === 'attendance' && parsed.sessionId) {
            setScanResult('success');
            toast({ title: 'QR Code Scanned!', description: 'Processing attendance...' });
            onScan(parsed.sessionId);
            stopScanner();
          }
        } catch {
          setScanResult('error');
        }
      }
    }, 2500);
  }

  function handleManualSubmit() {
    if (manualCode.length >= 6 && onManualEntry) {
      onManualEntry(manualCode.toUpperCase());
      setManualCode('');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCode className="h-5 w-5" />
          Scan Attendance Code
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!manualMode ? (
          <>
            <div className="relative aspect-square bg-muted rounded-lg overflow-hidden max-w-sm mx-auto">
              {!isScanning && scanResult === null && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                  <QrCode className="h-16 w-16 text-muted-foreground" />
                  <Button onClick={startScanner}>
                    <Camera className="h-4 w-4 mr-2" />
                    Start Scanner
                  </Button>
                </div>
              )}

              {isScanning && (
                <>
                  <video 
                    ref={videoRef} 
                    className="w-full h-full object-cover"
                    playsInline
                    muted
                  />
                  {/* Scanning overlay */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-white rounded-lg relative">
                      <div className="absolute inset-0 border-2 border-primary animate-pulse" />
                      {/* Corner markers */}
                      <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-primary rounded-tl-lg" />
                      <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-primary rounded-tr-lg" />
                      <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-primary rounded-bl-lg" />
                      <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-primary rounded-br-lg" />
                      {/* Scanning line */}
                      <div className="absolute inset-x-0 h-0.5 bg-primary animate-scan" 
                           style={{ animation: 'scan 2s ease-in-out infinite' }} />
                    </div>
                  </div>
                  <p className="absolute bottom-4 left-0 right-0 text-center text-white text-sm bg-black/50 py-2">
                    Point camera at QR code
                  </p>
                </>
              )}

              {scanResult === 'success' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-green-500/90 text-white">
                  <Check className="h-16 w-16 mb-2" />
                  <p className="font-semibold">Code Scanned!</p>
                </div>
              )}

              {scanResult === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-500/90 text-white">
                  <X className="h-16 w-16 mb-2" />
                  <p className="font-semibold">Invalid Code</p>
                </div>
              )}
            </div>

            <div className="flex gap-2 justify-center">
              {isScanning && (
                <Button variant="outline" onClick={stopScanner}>
                  Cancel
                </Button>
              )}
              <Button variant="ghost" onClick={() => setManualMode(true)}>
                <Keyboard className="h-4 w-4 mr-2" />
                Enter Code Manually
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-4 max-w-sm mx-auto">
            <p className="text-sm text-muted-foreground text-center">
              Enter the session code shown on the lecturer's screen
            </p>
            <div className="flex gap-2">
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                placeholder="Enter code..."
                className="font-mono text-lg text-center tracking-widest"
                maxLength={12}
              />
              <Button onClick={handleManualSubmit} disabled={manualCode.length < 6}>
                Submit
              </Button>
            </div>
            <Button variant="ghost" onClick={() => setManualMode(false)} className="w-full">
              <Camera className="h-4 w-4 mr-2" />
              Use Camera Instead
            </Button>
          </div>
        )}
      </CardContent>

      <style>{`
        @keyframes scan {
          0%, 100% { top: 0; }
          50% { top: calc(100% - 2px); }
        }
      `}</style>
    </Card>
  );
}
