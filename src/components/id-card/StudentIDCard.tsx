import { useRef, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Printer, IdCard, RotateCcw } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import html2canvas from 'html2canvas';
import type { Profile } from '@/types/database';

interface StudentIDCardProps {
  student: Profile;
  programName?: string;
  departmentName?: string;
  schoolName?: string;
  isEmployee?: boolean;
  enrollmentYear?: string;
  userRole?: string;
}

export function StudentIDCard({ student, programName, departmentName, schoolName, isEmployee, enrollmentYear, userRole }: StudentIDCardProps) {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const barcodeRef = useRef<SVGSVGElement>(null);
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    if (barcodeRef.current && student.barcode_id && !showBack) {
      JsBarcode(barcodeRef.current, student.barcode_id, {
        format: 'CODE128',
        width: 1.5,
        height: 30,
        displayValue: true,
        fontSize: 10,
        margin: 2,
        background: 'transparent',
        lineColor: '#1a1a2e',
      });
    }
  }, [student.barcode_id, showBack]);

  async function downloadCard() {
    const ref = showBack ? backRef.current : frontRef.current;
    if (!ref) return;
    try {
      const canvas = await html2canvas(ref, { scale: 2, backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      const side = showBack ? 'back' : 'front';
      link.download = `ID_${student.student_id || student.employee_id || student.full_name}_${side}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (error) {
      console.error('Error generating ID card:', error);
    }
  }

  function printCard() {
    const ref = showBack ? backRef.current : frontRef.current;
    if (!ref) return;
    const printWindow = window.open('', '', 'width=600,height=400');
    if (!printWindow) return;
    printWindow.document.write(`<html><head><title>ID Card</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;}</style></head><body>${ref.outerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  }

  const baseDate = enrollmentYear ? new Date(`${enrollmentYear}-01-01`) : new Date(student.created_at);
  const validUntil = new Date(baseDate);
  validUntil.setFullYear(validUntil.getFullYear() + 6);
  const validUntilStr = validUntil.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

  const regNumber = student.student_id || student.employee_id || 'N/A';

  // Build a verification URL that works when scanned
  const verificationUrl = `${window.location.origin}/verify?id=${student.user_id}&name=${encodeURIComponent(student.full_name)}&reg=${encodeURIComponent(regNumber)}&dept=${encodeURIComponent(departmentName || student.department || '')}&barcode=${encodeURIComponent(student.barcode_id || '')}`;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5" />
          {isEmployee ? 'Employee' : 'Student'} ID Card
        </CardTitle>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowBack(!showBack)}>
            <RotateCcw className="h-4 w-4 mr-2" />
            {showBack ? 'Front' : 'Back'}
          </Button>
          <Button variant="outline" size="sm" onClick={downloadCard}>
            <Download className="h-4 w-4 mr-2" />
            Download
          </Button>
          <Button variant="outline" size="sm" onClick={printCard}>
            <Printer className="h-4 w-4 mr-2" />
            Print
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex justify-center">
        {!showBack ? (
          /* ═══════ FRONT SIDE ═══════ */
          <div
            ref={frontRef}
            className="w-[360px] h-[240px] rounded-xl shadow-lg relative overflow-hidden flex flex-col"
            style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f766e 100%)', fontFamily: 'system-ui, sans-serif', color: '#ffffff' }}
          >
            {/* Header bar */}
            <div className="flex items-center gap-2 px-4 pt-3 pb-1">
              <div className="w-7 h-7 rounded-md flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.15)' }}>
                <IdCard className="h-4 w-4" style={{ color: '#ffffff' }} />
              </div>
              <div>
                <p className="text-[9px] font-bold tracking-widest uppercase" style={{ color: 'rgba(255,255,255,0.9)' }}>University Attendance System</p>
                <p className="text-[7px]" style={{ color: 'rgba(255,255,255,0.6)' }}>{isEmployee ? 'Employee' : 'Student'} Identification Card</p>
              </div>
            </div>

            {/* Main body */}
            <div className="flex gap-3 px-4 pt-1 flex-1">
              {/* Photo */}
              <div className="w-[68px] h-[82px] bg-white rounded-md overflow-hidden flex-shrink-0 border-2 border-white/30">
                {student.avatar_url ? (
                  <img src={student.avatar_url} alt={student.full_name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-500">
                    <span className="text-lg font-bold">{student.full_name.slice(0, 2).toUpperCase()}</span>
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 text-[10px] space-y-[3px]">
                <div>
                  <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>NAME:</span>
                  <p className="font-semibold leading-tight">{student.full_name.toUpperCase()}</p>
                </div>
                {isEmployee && userRole && (
                  <div>
                    <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>ROLE:</span>
                    <p className="text-[9px] capitalize">{userRole}</p>
                  </div>
                )}
                <div>
                  <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>{isEmployee ? 'EMP NO:' : 'REGISTRATION:'}</span>
                  <p className="font-mono text-[9px]">{regNumber}</p>
                </div>
                {!isEmployee && programName && (
                  <div>
                    <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>COURSE:</span>
                    <p className="text-[9px] leading-tight truncate">{programName}</p>
                  </div>
                )}
                {!isEmployee && schoolName && (
                  <div>
                    <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>SCHOOL:</span>
                    <p className="text-[9px] leading-tight truncate">{schoolName}</p>
                  </div>
                )}
                <div>
                  <span className="uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '7px' }}>VALID UNTIL:</span>
                  <p className="text-[9px]">{validUntilStr}</p>
                </div>
              </div>
            </div>

            {/* Barcode */}
            <div className="mx-4 mb-1 bg-white rounded px-2 py-0.5">
              <svg ref={barcodeRef} className="w-full" />
            </div>

            {/* Motto */}
            <div className="text-center pb-1.5">
              <p className="text-[8px] italic font-medium tracking-wide" style={{ color: 'rgba(255,255,255,0.6)' }}>
                "Presence, Proven."
              </p>
            </div>
          </div>
        ) : (
          /* ═══════ BACK SIDE ═══════ */
          <div
            ref={backRef}
            className="w-[360px] h-[240px] rounded-xl shadow-lg relative overflow-hidden flex flex-col justify-between"
            style={{ background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', fontFamily: 'system-ui, sans-serif', color: '#ffffff' }}
          >
            {/* QR Code - scannable verification URL */}
            <div className="flex flex-col items-center pt-4">
              <div className="bg-white rounded-lg p-2">
                <QRCodeSVG value={verificationUrl} size={80} />
              </div>
              <p className="text-[8px] mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>Scan to verify</p>
            </div>

            {/* Department */}
            {(departmentName || student.department) && (
              <div className="text-center px-4">
                <p className="text-[8px] uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.5)' }}>Department</p>
                <p className="text-[10px] font-medium">{departmentName || student.department}</p>
              </div>
            )}

            {/* Signature line */}
            <div className="px-6 mt-1">
              <div className="border-t border-white/30 pt-1 text-center">
                <p className="text-[8px]" style={{ color: 'rgba(255,255,255,0.6)' }}>Authorized Signature</p>
              </div>
            </div>

            {/* Disclaimer */}
            <div className="px-4 mt-1">
              <p className="text-[7px] text-center leading-tight" style={{ color: 'rgba(255,255,255,0.4)' }}>
                This card is the property of the University. If found, please return to the Registrar's Office.
              </p>
            </div>

            {/* Footer */}
            <div className="px-4 pb-2 mt-1" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              <div className="flex justify-between text-[7px] pt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
                <span>P.O. Box 00100, Nairobi</span>
                <span>Tel: +254 700 000 000</span>
                <span>www.university.ac.ke</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
