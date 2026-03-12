import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/hooks/use-toast';
import { 
  User, Mail, Phone, MapPin, Calendar, Shield, 
  Fingerprint, Camera, Key, Save, IdCard, Upload
} from 'lucide-react';
import type { Profile } from '@/types/database';

export default function UserProfile() {
  const { user } = useAuth();
  const { role, isAdmin } = useUserRole();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({
    full_name: '',
    phone: '',
    address: '',
    date_of_birth: ''
  });

  useEffect(() => {
    if (user) fetchProfile();
  }, [user]);

  async function fetchProfile() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user?.id)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        setProfile(data as Profile);
        setFormData({
          full_name: data.full_name || '',
          phone: data.phone || '',
          address: data.address || '',
          date_of_birth: data.date_of_birth || ''
        });
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      toast({ title: 'Error', description: 'Failed to load profile', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: formData.full_name,
          phone: formData.phone || null,
          address: formData.address || null,
          date_of_birth: formData.date_of_birth || null
        })
        .eq('user_id', user.id);

      if (error) throw error;
      toast({ title: 'Success', description: 'Profile updated successfully' });
      fetchProfile();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error: updateError } = await supabase.from('profiles').update({ avatar_url: urlData.publicUrl }).eq('user_id', user.id);
      if (updateError) throw updateError;

      toast({ title: 'Success', description: 'Profile photo updated' });
      fetchProfile();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  }

  function getRoleBadgeVariant(r: string) {
    switch (r) {
      case 'admin': return 'destructive' as const;
      case 'lecturer': return 'default' as const;
      default: return 'secondary' as const;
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
          <h1 className="text-3xl font-bold tracking-tight">My Profile</h1>
          <p className="text-muted-foreground">View and update your personal information</p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Profile Overview Card */}
          <Card className="md:col-span-1">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <Avatar className="h-24 w-24 mb-2">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="text-2xl">{profile?.full_name?.slice(0, 2).toUpperCase() || 'U'}</AvatarFallback>
                  </Avatar>
                  {/* Allow employees (lecturer/admin) and students to upload avatar */}
                  <label htmlFor="avatar-upload-profile" className="absolute bottom-1 right-0 p-1.5 rounded-full bg-accent text-accent-foreground cursor-pointer hover:bg-accent/90 transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                  </label>
                  <input id="avatar-upload-profile" type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={uploading} />
                </div>
                {uploading && <p className="text-xs text-muted-foreground">Uploading...</p>}
                <h2 className="text-xl font-semibold">{profile?.full_name}</h2>
                <p className="text-muted-foreground">{profile?.email}</p>
                <Badge variant={getRoleBadgeVariant(role || 'student')} className="mt-2 capitalize">{role || 'student'}</Badge>

                {(profile?.student_id || profile?.employee_id) && (
                  <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <IdCard className="h-4 w-4" />
                    <span>{profile.student_id || profile.employee_id}</span>
                  </div>
                )}

                {profile?.barcode_id && (
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="font-mono">{profile.barcode_id}</span>
                  </div>
                )}
              </div>

              <Separator className="my-6" />

              {/* Biometric Status - view only, managed by admin */}
              <div className="space-y-3">
                <h3 className="text-sm font-medium">Biometric Status</h3>
                <p className="text-xs text-muted-foreground">Managed by administrator</p>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2"><Camera className="h-4 w-4" /><span>Face Recognition</span></div>
                    <Badge variant={profile?.face_embedding_registered ? 'default' : 'secondary'}>{profile?.face_embedding_registered ? 'Registered' : 'Not Set'}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2"><Fingerprint className="h-4 w-4" /><span>Fingerprint</span></div>
                    <Badge variant={profile?.fingerprint_registered ? 'default' : 'secondary'}>{profile?.fingerprint_registered ? 'Registered' : 'Not Set'}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2"><Key className="h-4 w-4" /><span>PIN</span></div>
                    <Badge variant={profile?.pin_registered ? 'default' : 'secondary'}>{profile?.pin_registered ? 'Set' : 'Not Set'}</Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Edit Profile Card */}
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><User className="h-5 w-5" />Personal Information</CardTitle>
              <CardDescription>Update your profile details. Some fields are managed by your administrator.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="full_name">Full Name</Label>
                  <Input id="full_name" value={formData.full_name} onChange={(e) => setFormData({ ...formData, full_name: e.target.value })} placeholder="Your full name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="email" value={profile?.email || ''} className="pl-10" disabled />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="+254..." className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dob">Date of Birth</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="dob" type="date" value={formData.date_of_birth} onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })} className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="address">Address</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input id="address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="Your address" className="pl-10" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <Button onClick={handleSave} disabled={saving}>
                  <Save className="h-4 w-4 mr-2" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
