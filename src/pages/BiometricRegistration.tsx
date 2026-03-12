import { Navigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent } from '@/components/ui/card';
import { AlertCircle } from 'lucide-react';
import { useUserRole } from '@/hooks/useUserRole';

export default function BiometricRegistration() {
  const { isAdmin, loading } = useUserRole();

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </DashboardLayout>
    );
  }

  // Only admins can access biometric registration
  if (!isAdmin) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Biometric Registration</h1>
            <p className="text-muted-foreground">Biometric enrollment is managed by administrators.</p>
          </div>
          <Card className="border-orange-200 bg-orange-50">
            <CardContent className="flex items-start gap-3 pt-6">
              <AlertCircle className="h-5 w-5 text-orange-500 mt-0.5" />
              <div>
                <h4 className="font-medium text-orange-800">Admin-Only Feature</h4>
                <p className="text-sm text-orange-700">
                  Biometric data (face, fingerprint, and PIN) can only be registered by an administrator during account creation. 
                  Please contact your admin to register your biometrics.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  // Admin gets redirected to admin panel where biometric management is done
  return <Navigate to="/admin" replace />;
}
