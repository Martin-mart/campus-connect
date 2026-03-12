import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { CheckCircle2, IdCard, User } from 'lucide-react';

export default function VerifyID() {
  const [searchParams] = useSearchParams();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const userId = searchParams.get('id');
  const name = searchParams.get('name');
  const reg = searchParams.get('reg');
  const dept = searchParams.get('dept');
  const barcode = searchParams.get('barcode');

  useEffect(() => {
    if (userId) {
      fetchProfile();
    } else {
      setLoading(false);
      setError('Invalid verification link');
    }
  }, [userId]);

  async function fetchProfile() {
    try {
      const { data, error: fetchErr } = await supabase
        .from('profiles')
        .select('full_name, email, avatar_url, student_id, employee_id, department, barcode_id')
        .eq('user_id', userId!)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!data) {
        setError('User not found');
      } else {
        setProfile(data);
      }
    } catch (e) {
      setError('Verification failed');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <IdCard className="h-12 w-12 text-destructive mx-auto mb-4" />
            <p className="text-destructive font-medium">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <CheckCircle2 className="h-6 w-6 text-green-500" />
            <CardTitle>ID Verified</CardTitle>
          </div>
          <p className="text-sm text-muted-foreground">This identity has been verified by UniAttend</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center">
            <Avatar className="h-20 w-20 mb-3">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback className="text-xl">{(profile?.full_name || name || 'U').slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <h2 className="text-xl font-semibold">{profile?.full_name || name}</h2>
            <Badge variant="outline" className="mt-1">{profile?.student_id || profile?.employee_id || reg}</Badge>
          </div>

          <div className="space-y-2 text-sm">
            {(profile?.department || dept) && (
              <div className="flex justify-between py-1 border-b">
                <span className="text-muted-foreground">Department</span>
                <span className="font-medium">{profile?.department || dept}</span>
              </div>
            )}
            {profile?.email && (
              <div className="flex justify-between py-1 border-b">
                <span className="text-muted-foreground">Email</span>
                <span className="font-medium">{profile.email}</span>
              </div>
            )}
            {(profile?.barcode_id || barcode) && (
              <div className="flex justify-between py-1 border-b">
                <span className="text-muted-foreground">Barcode ID</span>
                <span className="font-mono text-xs">{profile?.barcode_id || barcode}</span>
              </div>
            )}
          </div>

          <p className="text-xs text-center text-muted-foreground mt-4">
            UniAttend — University Attendance Management System
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
