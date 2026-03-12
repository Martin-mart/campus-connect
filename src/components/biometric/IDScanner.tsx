import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Camera, Check, X, RefreshCw, Scan, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import Tesseract from 'tesseract.js';

interface IDScannerProps {
  mode: 'register' | 'verify';
  onSuccess: (idData: { idNumber: string; photoHash: string }) => void;
  onFailure: (error: string) => void;
}

export function IDScanner({ mode, onSuccess, onFailure }: IDScannerProps) {
  const [status, setStatus] = useState<'idle' | 'scanning' | 'processing' | 'success' | 'error'>('idle');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [extractedText, setExtractedText] = useState<string>('');
  const [idNumber, setIdNumber] = useState<string>('');

  async function captureIDCard() {
    setStatus('scanning');
    
    try {
      const photo = await CapCamera.getPhoto({
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
        quality: 90,
        allowEditing: true,
        promptLabelHeader: 'Scan your ID Card',
        promptLabelPhoto: 'Take Photo',
        promptLabelPicture: 'From Gallery',
      });

      if (photo.dataUrl) {
        setCapturedImage(photo.dataUrl);
        setStatus('processing');
        await processIDCard(photo.dataUrl);
      }
    } catch (error: any) {
      console.error('Camera error:', error);
      setStatus('error');
      
      if (error.message?.includes('cancelled') || error.message?.includes('User cancelled')) {
        toast({ title: 'Cancelled', description: 'ID scanning cancelled.' });
        setStatus('idle');
      } else {
        toast({ 
          title: 'Camera Error', 
          description: 'Could not access camera. Please check permissions.', 
          variant: 'destructive' 
        });
        onFailure('Camera access failed');
      }
    }
  }

  async function processIDCard(imageDataUrl: string) {
    try {
      // Extract text from image using OCR
      const result = await Tesseract.recognize(imageDataUrl, 'eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
          }
        },
      });

      const text = result.data.text;
      setExtractedText(text);

      // Extract ID number from text
      // Common patterns: student ID (numeric), employee ID, etc.
      const patterns = [
        /(?:ID|Student ID|ID Number|Matric|Registration)[\s:]+([A-Z0-9]{6,15})/i,
        /\b([A-Z]{2,4}\d{6,10})\b/,  // Pattern like ABC123456
        /\b(\d{8,12})\b/,  // Pure numeric IDs
      ];

      let extractedID = '';
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          extractedID = match[1].toUpperCase();
          break;
        }
      }

      if (!extractedID) {
        setStatus('error');
        toast({
          title: 'ID Not Found',
          description: 'Could not extract ID number. Please ensure the ID card is clearly visible.',
          variant: 'destructive',
        });
        onFailure('ID extraction failed');
        return;
      }

      setIdNumber(extractedID);

      // Generate photo hash for verification
// Simple hash of the image data for verification purposes
      const photoHash = await hashImageData(imageDataUrl);

      setStatus('success');
      toast({
        title: 'ID Scanned Successfully',
        description: `ID Number: ${extractedID}`,
      });

      onSuccess({ idNumber: extractedID, photoHash });
    } catch (error: any) {
      console.error('OCR error:', error);
      setStatus('error');
      toast({
        title: 'Processing Error',
        description: 'Failed to process ID card image.',
        variant: 'destructive',
      });
      onFailure('OCR processing failed');
    }
  }

  async function hashImageData(dataUrl: string): Promise<string> {
    // Create a simple hash of the image for verification
    const encoder = new TextEncoder();
    const data = encoder.encode(dataUrl);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function reset() {
    setCapturedImage(null);
    setExtractedText('');
    setIdNumber('');
    setStatus('idle');
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scan className="h-5 w-5" />
          {mode === 'register' ? 'Register ID Card' : 'Scan ID to Verify'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative aspect-[3/2] bg-muted rounded-lg overflow-hidden border-2 border-dashed border-muted-foreground/30">
          {!capturedImage && status === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
              <Scan className="h-16 w-16 text-muted-foreground/50" />
              <div>
                <p className="font-medium">Scan your University ID Card</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Position the ID card flat and ensure good lighting
                </p>
              </div>
            </div>
          )}

          {status === 'scanning' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <div className="text-white text-center">
                <Camera className="h-12 w-12 mx-auto mb-2 animate-pulse" />
                <p>Opening camera...</p>
              </div>
            </div>
          )}

          {status === 'processing' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
              <RefreshCw className="h-12 w-12 animate-spin mb-2" />
              <p className="font-medium">Processing ID Card...</p>
              <p className="text-sm mt-1">Extracting information...</p>
            </div>
          )}

          {capturedImage && (
            <img src={capturedImage} alt="Captured ID" className="w-full h-full object-contain" />
          )}

          {status === 'success' && (
            <div className="absolute top-4 right-4 bg-green-500 rounded-full p-2">
              <Check className="h-6 w-6 text-white" />
            </div>
          )}

          {status === 'error' && (
            <div className="absolute top-4 right-4 bg-red-500 rounded-full p-2">
              <X className="h-6 w-6 text-white" />
            </div>
          )}
        </div>

        {/* Extracted Information */}
        {idNumber && (
          <div className="p-4 bg-accent/10 rounded-lg space-y-2">
            <p className="text-sm font-medium">Extracted Information:</p>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">ID Number:</span>
              <span className="font-mono font-bold text-lg">{idNumber}</span>
            </div>
          </div>
        )}

        {/* Debug info in development */}
        {extractedText && process.env.NODE_ENV === 'development' && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">Show extracted text</summary>
            <pre className="mt-2 p-2 bg-muted rounded text-xs overflow-auto max-h-32">
              {extractedText}
            </pre>
          </details>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2 justify-center">
          {status === 'idle' && (
            <Button onClick={captureIDCard} size="lg" className="w-full">
              <Camera className="h-5 w-5 mr-2" />
              Scan ID Card
            </Button>
          )}

          {(status === 'success' || status === 'error') && (
            <>
              <Button variant="outline" onClick={reset} className="flex-1">
                <RefreshCw className="h-5 w-5 mr-2" />
                Scan Again
              </Button>
              {status === 'success' && (
                <Button variant="default" onClick={() => onSuccess({ idNumber, photoHash: '' })} className="flex-1">
                  <Check className="h-5 w-5 mr-2" />
                  Confirm
                </Button>
              )}
            </>
          )}
        </div>

        {/* Instructions */}
        <div className="flex items-start gap-2 p-3 bg-muted/50 rounded-lg text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">Tips for best results:</p>
            <ul className="text-muted-foreground space-y-1 text-xs">
              <li>• Ensure good lighting</li>
              <li>• Place ID card on a flat, contrasting surface</li>
              <li>• Keep the card horizontal and fully visible</li>
              <li>• Avoid shadows and glare</li>
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
