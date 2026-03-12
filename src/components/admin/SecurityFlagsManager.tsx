import { useState, useEffect, forwardRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { AlertTriangle, Check, Eye, X } from 'lucide-react';
import { format } from 'date-fns';
import type { SecurityFlag } from '@/types/database';
import { useAuth } from '@/lib/auth';

export const SecurityFlagsManager = forwardRef<HTMLDivElement>(function SecurityFlagsManager(_props, ref) {
  const { user } = useAuth();
  const [flags, setFlags] = useState<SecurityFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFlag, setSelectedFlag] = useState<SecurityFlag | null>(null);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  useEffect(() => {
    fetchFlags();
  }, []);

  async function fetchFlags() {
    try {
      const { data, error } = await supabase
        .from('security_flags')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setFlags(data as SecurityFlag[] || []);
    } catch (error) {
      console.error('Error fetching flags:', error);
      toast({ title: 'Error', description: 'Failed to load security flags', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function resolveFlag(flagId: string) {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('security_flags')
        .update({ 
          is_resolved: true, 
          resolved_by: user.id,
          resolved_at: new Date().toISOString()
        })
        .eq('id', flagId);
      
      if (error) throw error;
      toast({ title: 'Success', description: 'Flag resolved successfully' });
      fetchFlags();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function getSeverityBadge(severity: string) {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      low: 'secondary',
      medium: 'outline',
      high: 'default',
      critical: 'destructive'
    };
    return <Badge variant={variants[severity] || 'secondary'}>{severity}</Badge>;
  }

  function getFlagTypeLabel(type: string) {
    const labels: Record<string, string> = {
      multiple_failures: 'Multiple Failed Attempts',
      suspicious_location: 'Suspicious Location',
      device_change: 'Device Change',
      proxy_attempt: 'Proxy/VPN Detected'
    };
    return labels[type] || type;
  }

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  }

  return (
    <Card ref={ref}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          Security Flags
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Image</TableHead>
              <TableHead className="w-[100px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {flags.map((flag) => (
              <TableRow key={flag.id}>
                <TableCell className="text-sm">
                  {format(new Date(flag.created_at), 'PPp')}
                </TableCell>
                <TableCell>{getFlagTypeLabel(flag.flag_type)}</TableCell>
                <TableCell>{getSeverityBadge(flag.severity)}</TableCell>
                <TableCell className="max-w-xs truncate">
                  {flag.description || '-'}
                </TableCell>
                <TableCell>
                  {flag.is_resolved ? (
                    <Badge variant="secondary" className="gap-1">
                      <Check className="h-3 w-3" />
                      Resolved
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="gap-1">
                      <X className="h-3 w-3" />
                      Open
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  {flag.captured_image_url ? (
                    <Button 
                      variant="ghost" 
                      size="icon"
                      onClick={() => {
                        setSelectedFlag(flag);
                        setImageDialogOpen(true);
                      }}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {!flag.is_resolved && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => resolveFlag(flag.id)}
                    >
                      Resolve
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {flags.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  No security flags found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Captured Image</DialogTitle>
            </DialogHeader>
            {selectedFlag?.captured_image_url && (
              <img 
                src={selectedFlag.captured_image_url} 
                alt="Captured during security event"
                className="w-full rounded-lg"
              />
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
});
