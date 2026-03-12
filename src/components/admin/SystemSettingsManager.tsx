import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Settings, Save, Loader2, Calendar } from 'lucide-react';

export function SystemSettingsManager() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  const [settings, setSettings] = useState({
    current_semester: '',
    semester_start_date: '',
    semester_end_date: '',
    academic_year: ''
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*');

      if (error) throw error;

      if (data) {
        const settingsMap = data.reduce((acc, curr) => {
          acc[curr.key] = curr.value;
          return acc;
        }, {} as Record<string, string>);
        
        setSettings(prev => ({
          ...prev,
          ...settingsMap
        }));
      }
    } catch (error: any) {
      console.error('Error fetching settings:', error);
      toast({
        title: 'Error',
        description: 'Failed to load system settings',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const settingsToUpdate = Object.entries(settings).map(([key, value]) => ({
        key,
        value,
      }));

      const { error } = await supabase
        .from('system_settings')
        .upsert(settingsToUpdate, { onConflict: 'key' });

      if (error) throw error;

      toast({
        title: 'Settings Saved',
        description: 'System settings have been updated successfully.',
      });
    } catch (error: any) {
      console.error('Error saving settings:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to save settings',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" />
            <CardTitle>Academic Calendar Settings</CardTitle>
          </div>
          <CardDescription>
            Configure the current academic term so that timetables and attendance work accurately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label>Academic Year</Label>
              <Input
                value={settings.academic_year}
                onChange={(e) => setSettings({ ...settings, academic_year: e.target.value })}
                placeholder="2025/2026"
              />
            </div>
            <div className="space-y-2">
              <Label>Current Term/Semester</Label>
              <Select 
                value={settings.current_semester} 
                onValueChange={(v) => setSettings({ ...settings, current_semester: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select current term" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Semester 1 (Jan-Apr)">Semester 1 (Jan-Apr)</SelectItem>
                  <SelectItem value="Semester 2 (May-Aug)">Semester 2 (May-Aug)</SelectItem>
                  <SelectItem value="Semester 3 (Sep-Dec)">Semester 3 (Sep-Dec)</SelectItem>
                  <SelectItem value="Trimester 1">Trimester 1</SelectItem>
                  <SelectItem value="Trimester 2">Trimester 2</SelectItem>
                  <SelectItem value="Trimester 3">Trimester 3</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Term Start Date</Label>
              <Input
                type="date"
                value={settings.semester_start_date}
                onChange={(e) => setSettings({ ...settings, semester_start_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Term End Date</Label>
              <Input
                type="date"
                value={settings.semester_end_date}
                onChange={(e) => setSettings({ ...settings, semester_end_date: e.target.value })}
              />
            </div>
          </div>
          <div className="pt-4 flex justify-end">
            <Button onClick={handleSaveSettings} disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Configuration
            </Button>
          </div>
        </CardContent>
      </Card>
      
      {/* Space for future system settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            <CardTitle>Other System Settings</CardTitle>
          </div>
          <CardDescription>
            Additional platform-wide configurations can be added here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">No additional settings available at this time.</p>
        </CardContent>
      </Card>
    </div>
  );
}
