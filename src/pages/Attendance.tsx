import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useToast } from '@/hooks/use-toast';
import {
  ClipboardCheck,
  Search,
  Download,
  Filter,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  PlusCircle,
  Pencil,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  check_in_time: string | null;
  verification_method: string | null;
  notes?: string | null;
  created_at: string;
  profiles?: {
    full_name: string;
    student_id: string | null;
  };
  class_sessions?: {
    title: string | null;
    scheduled_start: string;
    courses?: {
      code: string;
      name: string;
    };
  };
}

interface StudentOption {
  user_id: string;
  full_name: string;
  student_id: string | null;
}

interface SessionOption {
  id: string;
  title: string | null;
  scheduled_start: string;
}

const statusConfig = {
  present: { label: 'Present', icon: CheckCircle2, className: 'status-present' },
  absent:  { label: 'Absent',  icon: XCircle,       className: 'status-absent'  },
  late:    { label: 'Late',    icon: Clock,          className: 'status-late'    },
  excused: { label: 'Excused', icon: AlertCircle,    className: 'status-excused' },
};

export default function Attendance() {
  const { role, user } = useAuth();
  const { toast } = useToast();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Manual add dialog
  const [addOpen, setAddOpen] = useState(false);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [addForm, setAddForm] = useState({
    student_id: '',
    session_id: '',
    status: 'present' as 'present' | 'absent' | 'late' | 'excused',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const canEdit = role === 'admin' || role === 'lecturer';

  useEffect(() => {
    fetchAttendance();
    const channel = supabase
      .channel('attendance_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_records' }, () => {
        fetchAttendance();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

    const fetchAttendance = async () => {
    try {
      let query = supabase
        .from('attendance_records')
        .select(`
          *,
          class_sessions!inner (
            title,
            scheduled_start,
            courses!inner (id, code, name, lecturer_id)
          )
        `)
        .order('created_at', { ascending: false });

      if (role === 'lecturer' && user) {
        query = query.eq('class_sessions.courses.lecturer_id', user.id);
      }

      const { data: attendanceData, error: attendanceError } = await query;

      if (attendanceError) throw attendanceError;

      if (attendanceData && attendanceData.length > 0) {
        const studentIds = [...new Set(attendanceData.map(r => r.student_id))];
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('user_id, full_name, student_id')
          .in('user_id', studentIds);

        const profilesMap = new Map(profilesData?.map(p => [p.user_id, p]) || []);
        const enrichedData = attendanceData.map(record => ({
          ...record,
          profiles: profilesMap.get(record.student_id) || { full_name: 'Unknown', student_id: null },
        }));
        setRecords(enrichedData as AttendanceRecord[]);
      } else {
        setRecords([]);
      }
    } catch (error) {
      console.error('Error fetching attendance:', error);
    } finally {
      setLoading(false);
    }
  };

  // Load students + sessions when add dialog opens
  const openAddDialog = async () => {
    setAddOpen(true);
    const [{ data: profilesData }, { data: sessionsData }] = await Promise.all([
      supabase.from('profiles').select('user_id, full_name, student_id').order('full_name'),
      supabase.from('class_sessions').select('id, title, scheduled_start').order('scheduled_start', { ascending: false }).limit(50),
    ]);
    setStudents(profilesData || []);
    setSessions(sessionsData || []);
  };

  const handleAddRecord = async () => {
    if (!addForm.student_id || !addForm.session_id) {
      toast({ title: 'Missing fields', description: 'Please select a student and session.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from('attendance_records').upsert({
        student_id: addForm.student_id,
        session_id: addForm.session_id,
        status: addForm.status,
        verification_method: 'manual',
        notes: addForm.notes || null,
        check_in_time: addForm.status === 'present' || addForm.status === 'late' ? new Date().toISOString() : null,
      }, { onConflict: 'student_id,session_id' });

      if (error) throw error;
      toast({ title: 'Record Added', description: 'Attendance manually recorded.' });
      setAddOpen(false);
      setAddForm({ student_id: '', session_id: '', status: 'present', notes: '' });
      fetchAttendance();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (
    recordId: string,
    newStatus: 'present' | 'absent' | 'late' | 'excused',
    notes?: string
  ) => {
    try {
      const updatePayload: any = {
        status: newStatus,
        check_in_time: newStatus === 'present' || newStatus === 'late' ? new Date().toISOString() : null,
      };
      if (notes !== undefined) updatePayload.notes = notes;

      const { error } = await supabase
        .from('attendance_records')
        .update(updatePayload)
        .eq('id', recordId);

      if (error) throw error;
      toast({ title: 'Status Updated', description: `Attendance marked as ${newStatus}` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleExportCSV = () => {
    const csv = [
      ['Student', 'Student ID', 'Course', 'Session', 'Date', 'Status', 'Method', 'Check-in Time', 'Notes'].join(','),
      ...filteredRecords.map(record =>
        [
          record.profiles?.full_name || 'Unknown',
          record.profiles?.student_id || '-',
          record.class_sessions?.courses?.code || '-',
          record.class_sessions?.title || '-',
          record.class_sessions?.scheduled_start
            ? format(new Date(record.class_sessions.scheduled_start), 'yyyy-MM-dd')
            : '-',
          record.status,
          record.verification_method || '-',
          record.check_in_time ? format(new Date(record.check_in_time), 'HH:mm:ss') : '-',
          (record.notes || '').replace(/,/g, ';'),
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    toast({ title: 'Export Complete', description: 'Attendance data exported to CSV.' });
  };

  const filteredRecords = records.filter(record => {
    const matchesSearch =
      record.profiles?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      record.profiles?.student_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      record.class_sessions?.courses?.code?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || record.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const summary = {
    total:   records.length,
    present: records.filter(r => r.status === 'present').length,
    absent:  records.filter(r => r.status === 'absent').length,
    late:    records.filter(r => r.status === 'late').length,
    excused: records.filter(r => r.status === 'excused').length,
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Attendance Records</h1>
            <p className="text-muted-foreground">View and manage attendance data</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button onClick={openAddDialog}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Record
              </Button>
            )}
            {canEdit && (
              <Button variant="outline" onClick={handleExportCSV} disabled={filteredRecords.length === 0}>
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { label: 'Present', count: summary.present, icon: CheckCircle2, color: 'bg-success/10 text-success' },
            { label: 'Absent',  count: summary.absent,  icon: XCircle,       color: 'bg-destructive/10 text-destructive' },
            { label: 'Late',    count: summary.late,    icon: Clock,          color: 'bg-warning/10 text-warning' },
            { label: 'Excused', count: summary.excused, icon: AlertCircle,   color: 'bg-info/10 text-info' },
          ].map(({ label, count, icon: Icon, color }) => (
            <Card key={label}>
              <CardContent className="p-4 flex items-center gap-4">
                <div className={`p-2 rounded-lg ${color.split(' ')[0]}`}>
                  <Icon className={`h-5 w-5 ${color.split(' ')[1]}`} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-2xl font-display font-bold">{count}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, ID, or course..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <Filter className="mr-2 h-4 w-4" />
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="present">Present</SelectItem>
              <SelectItem value="absent">Absent</SelectItem>
              <SelectItem value="late">Late</SelectItem>
              <SelectItem value="excused">Excused</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-accent" />
          </div>
        ) : filteredRecords.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <ClipboardCheck className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">No attendance records found</p>
              <p className="text-sm text-muted-foreground/70">Records will appear here once sessions are started</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Check-in</TableHead>
                    {canEdit && <TableHead className="text-right">Edit</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.map(record => {
                    const StatusIcon = statusConfig[record.status].icon;
                    return (
                      <TableRow key={record.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{record.profiles?.full_name || 'Unknown'}</p>
                            <p className="text-sm text-muted-foreground">{record.profiles?.student_id || '-'}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono">
                            {record.class_sessions?.courses?.code || '-'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate">
                          {record.class_sessions?.title || record.class_sessions?.courses?.name || '-'}
                        </TableCell>
                        <TableCell>
                          {record.class_sessions?.scheduled_start
                            ? format(new Date(record.class_sessions.scheduled_start), 'MMM d, yyyy')
                            : '-'}
                        </TableCell>
                        <TableCell>
                          <span className={statusConfig[record.status].className}>
                            <StatusIcon className="h-3.5 w-3.5" />
                            {statusConfig[record.status].label}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground capitalize">
                              {record.verification_method || 'N/A'}
                            </span>
                            {record.verification_method === 'manual' && (
                              <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-orange-400 text-orange-500">
                                Manual
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {record.check_in_time ? format(new Date(record.check_in_time), 'h:mm a') : '-'}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="text-right">
                            <NoteEditCell record={record} onUpdate={handleUpdateStatus} />
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Manual Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5" />
              Add Attendance Record
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">Student</label>
              <Select value={addForm.student_id} onValueChange={v => setAddForm(f => ({ ...f, student_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select student..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {students.map(s => (
                    <SelectItem key={s.user_id} value={s.user_id}>
                      {s.full_name} {s.student_id ? `(${s.student_id})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Session / Class</label>
              <Select value={addForm.session_id} onValueChange={v => setAddForm(f => ({ ...f, session_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select session..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {sessions.map(s => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.title || 'Untitled'} — {format(new Date(s.scheduled_start), 'MMM d, yyyy')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Status</label>
              <Select
                value={addForm.status}
                onValueChange={v => setAddForm(f => ({ ...f, status: v as any }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">Present</SelectItem>
                  <SelectItem value="absent">Absent</SelectItem>
                  <SelectItem value="late">Late</SelectItem>
                  <SelectItem value="excused">Excused</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Note <span className="text-muted-foreground font-normal">(optional)</span></label>
              <Textarea
                placeholder="e.g. Online class — attended via Teams"
                value={addForm.notes}
                onChange={e => setAddForm(f => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAddRecord} disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

/* Inline edit cell with status select + notes popover */
function NoteEditCell({
  record,
  onUpdate,
}: {
  record: AttendanceRecord;
  onUpdate: (id: string, status: 'present' | 'absent' | 'late' | 'excused', notes?: string) => void;
}) {
  const [note, setNote] = useState(record.notes || '');
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center justify-end gap-1">
      <Select
        value={record.status}
        onValueChange={v => onUpdate(record.id, v as any)}
      >
        <SelectTrigger className="w-[100px] h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="present">Present</SelectItem>
          <SelectItem value="absent">Absent</SelectItem>
          <SelectItem value="late">Late</SelectItem>
          <SelectItem value="excused">Excused</SelectItem>
        </SelectContent>
      </Select>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64" align="end">
          <p className="text-sm font-medium mb-2">Edit Note</p>
          <Textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="e.g. Online class via Teams"
            rows={2}
            className="text-sm"
          />
          <Button
            size="sm"
            className="mt-2 w-full"
            onClick={() => { onUpdate(record.id, record.status, note); setOpen(false); }}
          >
            Save Note
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
