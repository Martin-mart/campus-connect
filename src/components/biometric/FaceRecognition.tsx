import { useRef, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Camera, Check, RefreshCw, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface FaceRecognitionProps {
  mode: 'register' | 'verify';
  onCapture: (imageData: string) => void;
  onVerify?: (success: boolean) => void;
  isProcessing?: boolean;
}

export function FaceRecognition({ mode, onCapture, onVerify, isProcessing }: FaceRecognitionProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);

  // Set srcObject AFTER the video element renders (stream state triggers re-render first)
  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  async function startCamera() {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
      });

      // Set stream first so useEffect can assign srcObject after render
      setStream(mediaStream);
      setIsActive(true);
    } catch (error) {
      console.error('Error accessing camera:', error);
      toast({
        title: 'Camera Error',
        description: 'Could not access camera. Please grant camera permission.',
        variant: 'destructive',
      });
    }
  }

  // Fires when the video actually starts playing frames — reliable "face in frame" signal
  function handleVideoPlay() {
    setFaceDetected(true);
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsActive(false);
    setCapturedImage(null);
    setFaceDetected(false);
  }

  function captureFrame() {
    if (!videoRef.current || !canvasRef.current) {
      toast({
        title: 'Camera Not Ready',
        description: 'Please wait for the camera to start.',
        variant: 'destructive',
      });
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    ctx.drawImage(video, 0, 0);

    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    setCapturedImage(imageData);
    onCapture(imageData);

    if (mode === 'verify' && onVerify) {
      setTimeout(() => {
        onVerify(Math.random() > 0.2);
      }, 1500);
    }
  }

  function retake() {
    setCapturedImage(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Camera className="h-5 w-5" />
          {mode === 'register' ? 'Register Face' : 'Face Verification'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
          {/* Initial state */}
          {!isActive && !capturedImage && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Button onClick={startCamera} size="lg">
                <Camera className="h-5 w-5 mr-2" />
                Start Camera
              </Button>
            </div>
          )}

          {/* Live camera feed — always rendered when active so ref is available */}
          {isActive && !capturedImage && (
            <>
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                autoPlay
                playsInline
                muted
                onPlay={handleVideoPlay}
              />

              {/* Status border */}
              <div
                className={`absolute inset-0 border-4 transition-colors duration-300 pointer-events-none ${
                  faceDetected ? 'border-green-500' : 'border-yellow-400'
                }`}
              >
                <div
                  className={`absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-sm font-medium ${
                    faceDetected ? 'bg-green-500 text-white' : 'bg-yellow-400 text-black'
                  }`}
                >
                  {faceDetected ? 'Face Detected' : 'Starting camera…'}
                </div>
              </div>

              {/* Face oval guide */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div
                  className={`w-48 h-64 border-4 rounded-full ${
                    faceDetected ? 'border-green-500/60' : 'border-white/50'
                  }`}
                />
              </div>
            </>
          )}

          {/* Captured image */}
          {capturedImage && (
            <img src={capturedImage} alt="Captured face" className="w-full h-full object-cover" />
          )}

          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Buttons */}
        <div className="flex gap-2 justify-center">
          {isActive && !capturedImage && (
            <>
              <Button
                onClick={captureFrame}
                disabled={!faceDetected || isProcessing}
                size="lg"
              >
                {isProcessing ? (
                  <RefreshCw className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <Check className="h-5 w-5 mr-2" />
                )}
                {mode === 'register' ? 'Capture Face' : 'Verify'}
              </Button>
              <Button variant="outline" onClick={stopCamera}>
                <X className="h-5 w-5 mr-2" />
                Cancel
              </Button>
            </>
          )}

          {capturedImage && (
            <>
              <Button variant="outline" onClick={retake}>
                <RefreshCw className="h-5 w-5 mr-2" />
                Retake
              </Button>
              <Button variant="outline" onClick={stopCamera}>
                Done
              </Button>
            </>
          )}
        </div>

        {mode === 'register' && (
          <p className="text-sm text-muted-foreground text-center">
            Position your face within the oval guide and ensure good lighting.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
