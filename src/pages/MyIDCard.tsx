import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StudentIDCard } from '@/components/id-card/StudentIDCard';
import { useProfile } from '@/hooks/useProfile';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { IdCard, RefreshCw } from 'lucide-react';

export default function MyIDCard() {
  const { user } = useAuth();
  const { role } = useUserRole();
  const { profile, loading, updateProfile } = useProfile();
  const [generating, setGenerating] = useState(false);
  const [enrollment, setEnrollment] = useState<{ programName: string; schoolName: string; departmentName: string } | null>(null);

  useEffect(() => {
    if (user) fetchEnrollment();
  }, [user]);

  async function fetchEnrollment() {
    try {
      const { data, error } = await supabase
        .from('student_enrollments')
        .select('*, programs:program_id(name, department_id, departments:department_id(name, school_id, schools:school_id(name)))')
        .eq('student_id', user?.id)
        .eq('status', 'active')
        .maybeSingle();

      if (!error && data) {
        const program = (data as any).programs;
        const dept = program?.departments;
        const school = dept?.schools;
        setEnrollment({
          programName: program?.name || '',
          departmentName: dept?.name || '',
          schoolName: school?.name || '',
        });
      }
    } catch (e) {
      console.error('Error fetching enrollment:', e);
    }
  }

  async function generateBarcode() {
    if (!user) return;
    setGenerating(true);

    try {
      const { data, error } = await supabase.rpc('generate_barcode_id');
      if (error) throw error;

      await updateProfile({ barcode_id: data });
      toast({ title: 'Success', description: 'ID Card barcode generated!' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </DashboardLayout>
    );
  }

  const isEmployee = role === 'lecturer' || role === 'admin';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My ID Card</h1>
          <p className="text-muted-foreground">
            View and download your {isEmployee ? 'employee' : 'student'} ID card.
          </p>
        </div>

        {profile?.barcode_id ? (
          <div className="max-w-md mx-auto">
            <StudentIDCard 
              student={profile}
              programName={enrollment?.programName}
              departmentName={enrollment?.departmentName || profile?.department}
              schoolName={enrollment?.schoolName}
              isEmployee={isEmployee}
              userRole={role || undefined}
            />
          </div>
        ) : (
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IdCard className="h-5 w-5" />
                Generate Your ID Card
              </CardTitle>
            </CardHeader>
            <CardContent className="text-center space-y-4">
              <p className="text-muted-foreground">
                You don't have an ID card barcode yet. Generate one to create your {isEmployee ? 'employee' : 'student'} ID card.
              </p>
              <Button onClick={generateBarcode} disabled={generating}>
                {generating ? (
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <IdCard className="h-4 w-4 mr-2" />
                )}
                Generate ID Card
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}