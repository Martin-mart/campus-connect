import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from '@/hooks/use-toast';
import { Users, UserPlus, Shield, Fingerprint, Camera, Key, IdCard, Trash2, AlertTriangle, Edit, Upload, Mail, BookOpen, ArrowUpCircle, Eye, EyeOff } from 'lucide-react';
import { AdminBiometricEnrollment } from './AdminBiometricEnrollment';
import type { Profile } from '@/types/database';

interface UserWithRole extends Profile {
  role?: 'admin' | 'lecturer' | 'student';
}

interface CreateUserForm {
  email: string;
  password: string;
  confirm_password: string;
  full_name: string;
  role: 'admin' | 'lecturer' | 'student';
  student_id: string;
  employee_id: string;
  department: string;
  phone: string;
  faculty: string;
  program: string;
  level: string;
  enrollment_status: string;
  enrollment_year: string;
  expected_graduation: string;
  employment_type: string;
  lecturer_status: string;
  academic_title: string;
  office_location: string;
  admin_role: string;
  admin_status: string;
}

const defaultForm: CreateUserForm = {
  email: '', password: '', confirm_password: '', full_name: '', role: 'student',
  student_id: '', employee_id: '', department: '', phone: '',
  faculty: '', program: '', level: '', enrollment_status: 'active',
  enrollment_year: '', expected_graduation: '',
  employment_type: 'full-time', lecturer_status: 'active',
  academic_title: '', office_location: '',
  admin_role: 'registrar', admin_status: 'active',
};

export function UsersManager() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserWithRole | null>(null);
  const [newRole, setNewRole] = useState<'admin' | 'lecturer' | 'student'>('student');

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<CreateUserForm>({ ...defaultForm });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserWithRole | null>(null);
  const [editForm, setEditForm] = useState({ full_name: '', department: '', phone: '', employee_id: '', student_id: '' });
  const [editSaving, setEditSaving] = useState(false);

  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailUser, setEmailUser] = useState<UserWithRole | null>(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  // Assign courses dialog
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignUser, setAssignUser] = useState<UserWithRole | null>(null);
  const [availableCourses, setAvailableCourses] = useState<{ id: string; code: string; name: string; lecturer_id: string | null }[]>([]);

  // Biometric enrollment dialog
  const [bioDialogOpen, setBioDialogOpen] = useState(false);
  const [bioUser, setBioUser] = useState<UserWithRole | null>(null);

  // Student promotion dialog
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [promoteUser, setPromoteUser] = useState<UserWithRole | null>(null);
  const [currentEnrollment, setCurrentEnrollment] = useState<any>(null);
  const [newYear, setNewYear] = useState('');
  const [promoting, setPromoting] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserWithRole | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [showCreateConfirmPw, setShowCreateConfirmPw] = useState(false);

  // Programs for registration number generation
  const [programs, setPrograms] = useState<{ id: string; code: string; name: string }[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState('');

  // Departments from DB
  const [departments, setDepartments] = useState<{ id: string; name: string; code: string }[]>([]);

  useEffect(() => { fetchUsers(); fetchPrograms(); fetchDepartments(); }, []);

  async function fetchDepartments() {
    const { data } = await supabase.from('departments').select('id, name, code').order('name');
    setDepartments(data || []);
  }

  async function fetchPrograms() {
    const { data } = await supabase.from('programs').select('id, code, name').order('name');
    setPrograms(data || []);
  }

  function generateRegNumber(programCode: string, uniqueId: string, year: string) {
    return `${programCode}/${uniqueId}/${year}`;
  }

  async function fetchUsers() {
    try {
      const { data: profiles, error: profilesError } = await supabase.from('profiles').select('*').order('full_name');
      if (profilesError) throw profilesError;
      const { data: roles, error: rolesError } = await supabase.from('user_roles').select('*');
      if (rolesError) throw rolesError;
      const usersWithRoles = (profiles || []).map(profile => {
        const userRole = roles?.find(r => r.user_id === profile.user_id);
        return { ...profile, role: userRole?.role || 'student' } as UserWithRole;
      });
      setUsers(usersWithRoles);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({ title: 'Error', description: 'Failed to load users', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange() {
    if (!selectedUser) return;
    try {
      const { data: existingRole } = await supabase.from('user_roles').select('id').eq('user_id', selectedUser.user_id).maybeSingle();
      if (existingRole) {
        const { error } = await supabase.from('user_roles').update({ role: newRole }).eq('user_id', selectedUser.user_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('user_roles').insert({ user_id: selectedUser.user_id, role: newRole });
        if (error) throw error;
      }
      toast({ title: 'Success', description: 'User role updated successfully' });
      setRoleDialogOpen(false);
      fetchUsers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) { setAvatarFile(file); setAvatarPreview(URL.createObjectURL(file)); }
  }

  async function uploadAvatar(userId: string): Promise<string | null> {
    if (!avatarFile) return null;
    const ext = avatarFile.name.split('.').pop();
    const path = `${userId}/avatar.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, avatarFile, { upsert: true });
    if (error) { console.error('Avatar upload error:', error); return null; }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return data.publicUrl;
  }

  async function handleCreateUser() {
    if (!createForm.email || !createForm.password || !createForm.full_name) {
      toast({ title: 'Error', description: 'Please fill in all required fields', variant: 'destructive' }); return;
    }
    if (createForm.password !== createForm.confirm_password) {
      toast({ title: 'Error', description: 'Passwords do not match', variant: 'destructive' }); return;
    }
    if (createForm.password.length < 6) {
      toast({ title: 'Error', description: 'Password must be at least 6 characters', variant: 'destructive' }); return;
    }
    setCreating(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Not authenticated');
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users?action=create`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({
            email: createForm.email, password: createForm.password, full_name: createForm.full_name,
            role: createForm.role, student_id: createForm.student_id || undefined,
            employee_id: createForm.employee_id || undefined, department: createForm.department || undefined,
            phone: createForm.phone || undefined,
          }),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to create user');
      if (avatarFile && result.user?.id) {
        const avatarUrl = await uploadAvatar(result.user.id);
        if (avatarUrl) await supabase.from('profiles').update({ avatar_url: avatarUrl }).eq('user_id', result.user.id);
      }
      // Auto-enroll student in courses based on program, year, and semester
      if (createForm.role === 'student' && selectedProgramId && result.user?.id) {
        const yearOfStudy = parseInt(createForm.level) || 1;
        
        // Create student enrollment record
        await supabase.from('student_enrollments').insert({
          student_id: result.user.id,
          program_id: selectedProgramId,
          enrollment_number: createForm.student_id,
          year_of_study: yearOfStudy,
          status: createForm.enrollment_status || 'active',
        });

        // Find courses linked to this program's department and year
        const prog = programs.find(p => p.id === selectedProgramId);
        if (prog) {
          // Get courses matching department AND year/level
          const { data: matchingCourses } = await supabase
            .from('courses')
            .select('id')
            .eq('department', createForm.department)
            .eq('year_of_study', yearOfStudy);

          if (matchingCourses && matchingCourses.length > 0) {
            const enrollments = matchingCourses.map(c => ({
              student_id: result.user!.id,
              course_id: c.id,
              status: 'active',
            }));
            await supabase.from('course_enrollments').insert(enrollments);
          }
        }
      }

      toast({ title: 'Success', description: `User ${createForm.email} created successfully` });
      setCreateDialogOpen(false);
      setCreateForm({ ...defaultForm });
      setAvatarFile(null); setAvatarPreview(null);
      setSelectedProgramId('');
      fetchUsers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  }

  function openEditDialog(user: UserWithRole) {
    setEditUser(user);
    setEditForm({ full_name: user.full_name, department: user.department || '', phone: user.phone || '', employee_id: user.employee_id || '', student_id: user.student_id || '' });
    setEditDialogOpen(true);
  }

  async function handleEditUser() {
    if (!editUser) return;
    setEditSaving(true);
    try {
      const { error } = await supabase.from('profiles').update({
        full_name: editForm.full_name, department: editForm.department || null,
        phone: editForm.phone || null, employee_id: editForm.employee_id || null, student_id: editForm.student_id || null,
      }).eq('user_id', editUser.user_id);
      if (error) throw error;
      toast({ title: 'Success', description: 'User updated successfully' });
      setEditDialogOpen(false);
      fetchUsers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setEditSaving(false);
    }
  }

  // ─── Assign courses to lecturer ───
  function openAssignCourses(user: UserWithRole) {
    setAssignUser(user);
    fetchAvailableCourses();
    setAssignDialogOpen(true);
  }

  async function fetchAvailableCourses() {
    const { data } = await supabase.from('courses').select('id, code, name, lecturer_id');
    setAvailableCourses(data || []);
  }

  async function assignCourse(courseId: string) {
    if (!assignUser) return;
    try {
      const { error } = await supabase.from('courses').update({ lecturer_id: assignUser.user_id }).eq('id', courseId);
      if (error) throw error;
      toast({ title: 'Success', description: 'Course assigned to lecturer' });
      fetchAvailableCourses();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function unassignCourse(courseId: string) {
    try {
      const { error } = await supabase.from('courses').update({ lecturer_id: null }).eq('id', courseId);
      if (error) throw error;
      toast({ title: 'Success', description: 'Course unassigned' });
      fetchAvailableCourses();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  // ─── Biometric enrollment ───
  function openBioDialog(user: UserWithRole) {
    setBioUser(user);
    setBioDialogOpen(true);
  }

  async function handleBioSuccess() {
    setBioDialogOpen(false);
    fetchUsers();
  }

  // ─── Student promotion ───
  async function openPromoteDialog(user: UserWithRole) {
    setPromoteUser(user);
    const { data: enrollment } = await supabase.from('student_enrollments').select('*').eq('student_id', user.user_id).maybeSingle();
    setCurrentEnrollment(enrollment);
    setNewYear(enrollment ? String((enrollment.year_of_study || 1) + 1) : '2');
    setPromoteDialogOpen(true);
  }

  async function handlePromote() {
    if (!promoteUser) return;
    setPromoting(true);
    try {
      if (currentEnrollment) {
        // 1. Update year of study
        const { error } = await supabase.from('student_enrollments').update({ year_of_study: parseInt(newYear) }).eq('id', currentEnrollment.id);
        if (error) throw error;

        // 2. Mark previous course enrollments as completed/inactive
        // We assume any active course enrollment for the student is for the *previous* year (simplification)
        // or we can just mark all current active enrollments as completed.
        await supabase.from('course_enrollments')
          .update({ status: 'graduated' }) // using 'graduated' or 'completed' to signify passed
          .eq('student_id', promoteUser.user_id)
          .eq('status', 'active');
        
        // Note: New courses will be picked up automatically by MyTimetable dynamic logic
      } else {
        toast({ title: 'Info', description: 'No enrollment record found. Please enroll the student first.' });
        setPromoteDialogOpen(false); setPromoting(false); return;
      }
      toast({ title: 'Success', description: `${promoteUser.full_name} promoted to Year ${newYear}` });
      setPromoteDialogOpen(false);
      fetchUsers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setPromoting(false);
    }
  }

  // ─── Email ───
  function openEmailDialog(user: UserWithRole) {
    setEmailUser(user); setEmailSubject(''); setEmailBody(''); setEmailDialogOpen(true);
  }

  async function handleSendEmail() {
    if (!emailUser || !emailSubject || !emailBody) {
      toast({ title: 'Error', description: 'Please fill in subject and message', variant: 'destructive' }); return;
    }
    setSendingEmail(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Not authenticated');
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users?action=send-email`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ user_email: emailUser.email, subject: emailSubject, body: emailBody }) }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to send email');
      toast({ title: 'Success', description: `Email sent to ${emailUser.email}` });
      setEmailDialogOpen(false);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSendingEmail(false);
    }
  }

  // ─── Delete ───
  async function handleDeleteUser() {
    if (!userToDelete) return;
    setDeleting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Not authenticated');
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users?action=delete`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ user_id: userToDelete.user_id }) }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to delete user');
      toast({ title: 'Success', description: `User ${userToDelete.full_name} deleted successfully` });
      setDeleteDialogOpen(false); setUserToDelete(null);
      fetchUsers();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  }

  function openRoleDialog(user: UserWithRole) { setSelectedUser(user); setNewRole(user.role || 'student'); setRoleDialogOpen(true); }
  function openDeleteDialog(user: UserWithRole) { setUserToDelete(user); setDeleteDialogOpen(true); }

  const filteredUsers = users.filter(user => {
    const matchesSearch = user.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.student_id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.employee_id || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || user.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  function getRoleBadgeVariant(role: string) {
    switch (role) { case 'admin': return 'destructive'; case 'lecturer': return 'default'; default: return 'secondary'; }
  }

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />Users Management</CardTitle>
          <Button onClick={() => setCreateDialogOpen(true)} className="gap-2"><UserPlus className="h-4 w-4" />Add User</Button>
        </div>
        <div className="flex gap-4 mt-4">
          <Input placeholder="Search by name, email, or ID..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="max-w-sm" />
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Filter by role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="admin">Admins</SelectItem>
              <SelectItem value="lecturer">Lecturers</SelectItem>
              <SelectItem value="student">Students</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Biometrics</TableHead>
              <TableHead>Barcode</TableHead>
              <TableHead className="w-[250px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsers.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8"><AvatarImage src={user.avatar_url || ''} /><AvatarFallback>{user.full_name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                    <div>
                      <div className="font-medium">{user.full_name}</div>
                      <div className="text-sm text-muted-foreground">{user.email}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{user.student_id || user.employee_id || '-'}</TableCell>
                <TableCell><Badge variant={getRoleBadgeVariant(user.role || 'student')}>{user.role || 'student'}</Badge></TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {user.face_embedding_registered && <Camera className="h-4 w-4 text-green-500" />}
                    {user.fingerprint_registered && <Fingerprint className="h-4 w-4 text-green-500" />}
                    {user.pin_registered && <Key className="h-4 w-4 text-green-500" />}
                    {!user.face_embedding_registered && !user.fingerprint_registered && !user.pin_registered && (
                      <span className="text-sm text-muted-foreground">None</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  {user.barcode_id ? (
                    <div className="flex items-center gap-1"><IdCard className="h-4 w-4 text-blue-500" /><span className="text-xs">{user.barcode_id}</span></div>
                  ) : <span className="text-sm text-muted-foreground">-</span>}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1 flex-wrap">
                    <Button variant="ghost" size="icon" onClick={() => openEditDialog(user)} title="Edit User"><Edit className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => openRoleDialog(user)} title="Change Role"><Shield className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => openBioDialog(user)} title="Biometrics"><Fingerprint className="h-4 w-4" /></Button>
                    {user.role === 'lecturer' && (
                      <Button variant="ghost" size="icon" onClick={() => openAssignCourses(user)} title="Assign Courses"><BookOpen className="h-4 w-4" /></Button>
                    )}
                    {user.role === 'student' && (
                      <Button variant="ghost" size="icon" onClick={() => openPromoteDialog(user)} title="Promote Student"><ArrowUpCircle className="h-4 w-4" /></Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => openEmailDialog(user)} title="Send Email"><Mail className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => openDeleteDialog(user)} className="text-destructive hover:text-destructive" title="Delete User"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filteredUsers.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No users found matching your criteria.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>

        {/* Role Change Dialog */}
        <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Change User Role</DialogTitle><DialogDescription>Update the role for this user.</DialogDescription></DialogHeader>
            {selectedUser && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12"><AvatarImage src={selectedUser.avatar_url || ''} /><AvatarFallback>{selectedUser.full_name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                  <div><div className="font-medium">{selectedUser.full_name}</div><div className="text-sm text-muted-foreground">{selectedUser.email}</div></div>
                </div>
                <div>
                  <Label>New Role</Label>
                  <Select value={newRole} onValueChange={(v: 'admin' | 'lecturer' | 'student') => setNewRole(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="admin">Admin</SelectItem><SelectItem value="lecturer">Lecturer</SelectItem><SelectItem value="student">Student</SelectItem></SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setRoleDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleRoleChange}>Update Role</Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Create User Dialog */}
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Create New User</DialogTitle><DialogDescription>Add a new user to the system.</DialogDescription></DialogHeader>
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                  {avatarPreview ? <AvatarImage src={avatarPreview} /> : <AvatarFallback><Upload className="h-6 w-6 text-muted-foreground" /></AvatarFallback>}
                </Avatar>
                <div>
                  <Label htmlFor="avatar-upload" className="cursor-pointer text-sm text-accent hover:underline">Upload Photo</Label>
                  <input id="avatar-upload" type="file" accept="image/*" className="hidden" onChange={handleAvatarSelect} />
                  <p className="text-xs text-muted-foreground">Profile photo for ID card</p>
                </div>
              </div>
              <div>
                <Label>Role *</Label>
                <Select value={createForm.role} onValueChange={(v: 'admin' | 'lecturer' | 'student') => setCreateForm({ ...createForm, role: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="student">Student</SelectItem><SelectItem value="lecturer">Lecturer</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Email *</Label><Input type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} placeholder="user@university.edu" /></div>
                <div><Label>Full Name *</Label><Input value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} placeholder="First Middle Last" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Password *</Label>
                  <div className="relative">
                    <Input type={showCreatePw ? 'text' : 'password'} value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Enter password" className="pr-10" />
                    <button type="button" onClick={() => setShowCreatePw(!showCreatePw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1}>
                      {showCreatePw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <Label>Confirm Password *</Label>
                  <div className="relative">
                    <Input type={showCreateConfirmPw ? 'text' : 'password'} value={createForm.confirm_password} onChange={(e) => setCreateForm({ ...createForm, confirm_password: e.target.value })} placeholder="Confirm password" className="pr-10" />
                    <button type="button" onClick={() => setShowCreateConfirmPw(!showCreateConfirmPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1}>
                      {showCreateConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
              {createForm.role === 'student' && (
                <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
                  <h4 className="font-medium text-sm">Student Details</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Program *</Label>
                      <Select value={selectedProgramId || 'none'} onValueChange={(v) => {
                        setSelectedProgramId(v === 'none' ? '' : v);
                        const prog = programs.find(p => p.id === v);
                        if (prog && createForm.enrollment_year) {
                          setCreateForm({ ...createForm, program: prog.name, student_id: generateRegNumber(prog.code, createForm.student_id.split('/')[1] || '', createForm.enrollment_year) });
                        } else if (prog) {
                          setCreateForm({ ...createForm, program: prog.name });
                        }
                      }}>
                        <SelectTrigger><SelectValue placeholder="Select program" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Select</SelectItem>
                          {programs.map(p => <SelectItem key={p.id} value={p.id}>{p.code} - {p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Unique Student Number *</Label>
                      <Input value={createForm.student_id.includes('/') ? createForm.student_id.split('/')[1] || '' : createForm.student_id} onChange={(e) => {
                        const uniqueNum = e.target.value;
                        const prog = programs.find(p => p.id === selectedProgramId);
                        const yr = createForm.enrollment_year || new Date().getFullYear().toString();
                        const regNum = prog ? generateRegNumber(prog.code, uniqueNum, yr) : uniqueNum;
                        setCreateForm({ ...createForm, student_id: regNum });
                      }} placeholder="23389" />
                    </div>
                    <div><Label>Faculty</Label><Input value={createForm.faculty} onChange={(e) => setCreateForm({ ...createForm, faculty: e.target.value })} placeholder="Faculty of Engineering" /></div>
                    <div>
                      <Label>Department</Label>
                      <Select value={createForm.department || 'none'} onValueChange={(v) => setCreateForm({ ...createForm, department: v === 'none' ? '' : v })}>
                        <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Select</SelectItem>
                          {departments.map(d => <SelectItem key={d.id} value={d.name}>{d.code} - {d.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Level / Year</Label>
                      <Select value={createForm.level || 'none'} onValueChange={(v) => setCreateForm({ ...createForm, level: v === 'none' ? '' : v })}>
                        <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                        <SelectContent><SelectItem value="none">Select</SelectItem><SelectItem value="1">Year 1</SelectItem><SelectItem value="2">Year 2</SelectItem><SelectItem value="3">Year 3</SelectItem><SelectItem value="4">Year 4</SelectItem><SelectItem value="5">Year 5</SelectItem><SelectItem value="6">Year 6</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Enrollment Status</Label>
                      <Select value={createForm.enrollment_status} onValueChange={(v) => setCreateForm({ ...createForm, enrollment_status: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended</SelectItem><SelectItem value="graduated">Graduated</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div><Label>Phone</Label><Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="+254..." /></div>
                    <div><Label>Enrollment Year *</Label><Input value={createForm.enrollment_year} onChange={(e) => {
                      const yr = e.target.value;
                      setCreateForm({ ...createForm, enrollment_year: yr });
                      const prog = programs.find(p => p.id === selectedProgramId);
                      if (prog) {
                        const uniqueNum = createForm.student_id.includes('/') ? createForm.student_id.split('/')[1] || '' : createForm.student_id;
                        setCreateForm(prev => ({ ...prev, enrollment_year: yr, student_id: generateRegNumber(prog.code, uniqueNum, yr) }));
                      }
                    }} placeholder="2026" /></div>
                    <div className="col-span-2">
                      <Label>Generated Registration Number</Label>
                      <Input value={createForm.student_id} readOnly className="bg-muted font-mono" placeholder="e.g. B141/23389/2026" />
                    </div>
                  </div>
                </div>
              )}
              {createForm.role === 'lecturer' && (
                <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
                  <h4 className="font-medium text-sm">Lecturer Details</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Staff ID *</Label><Input value={createForm.employee_id} onChange={(e) => setCreateForm({ ...createForm, employee_id: e.target.value })} placeholder="STAFF/001" /></div>
                    <div>
                      <Label>Department *</Label>
                      <Select value={createForm.department || 'none'} onValueChange={(v) => setCreateForm({ ...createForm, department: v === 'none' ? '' : v })}>
                        <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Select</SelectItem>
                          {departments.map(d => <SelectItem key={d.id} value={d.name}>{d.code} - {d.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Employment Type</Label>
                      <Select value={createForm.employment_type} onValueChange={(v) => setCreateForm({ ...createForm, employment_type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="full-time">Full-time</SelectItem><SelectItem value="part-time">Part-time</SelectItem><SelectItem value="adjunct">Adjunct</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Status</Label>
                      <Select value={createForm.lecturer_status} onValueChange={(v) => setCreateForm({ ...createForm, lecturer_status: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="on-leave">On Leave</SelectItem><SelectItem value="retired">Retired</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div><Label>Academic Title</Label><Input value={createForm.academic_title} onChange={(e) => setCreateForm({ ...createForm, academic_title: e.target.value })} placeholder="Dr, Prof, Mr, Ms" /></div>
                    <div><Label>Office Location</Label><Input value={createForm.office_location} onChange={(e) => setCreateForm({ ...createForm, office_location: e.target.value })} placeholder="Block A, Room 201" /></div>
                    <div><Label>Phone</Label><Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="+254..." /></div>
                  </div>
                </div>
              )}
              {createForm.role === 'admin' && (
                <div className="space-y-3 p-4 bg-muted/30 rounded-lg">
                  <h4 className="font-medium text-sm">Admin Details</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Admin ID *</Label><Input value={createForm.employee_id} onChange={(e) => setCreateForm({ ...createForm, employee_id: e.target.value })} placeholder="STAFF/001" /></div>
                    <div>
                      <Label>Admin Role</Label>
                      <Select value={createForm.admin_role} onValueChange={(v) => setCreateForm({ ...createForm, admin_role: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="super_admin">Super Admin</SelectItem><SelectItem value="registrar">Registrar</SelectItem><SelectItem value="it_admin">IT Admin</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Account Status</Label>
                      <Select value={createForm.admin_status} onValueChange={(v) => setCreateForm({ ...createForm, admin_status: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="disabled">Disabled</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Department</Label>
                      <Select value={createForm.department || 'none'} onValueChange={(v) => setCreateForm({ ...createForm, department: v === 'none' ? '' : v })}>
                        <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Select</SelectItem>
                          {departments.map(d => <SelectItem key={d.id} value={d.name}>{d.code} - {d.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Phone (for MFA)</Label><Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="+254..." /></div>
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => { setCreateDialogOpen(false); setAvatarFile(null); setAvatarPreview(null); }}>Cancel</Button>
                <Button onClick={handleCreateUser} disabled={creating}>{creating ? 'Creating...' : 'Create User'}</Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit User Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Edit User</DialogTitle><DialogDescription>Update user details.</DialogDescription></DialogHeader>
            {editUser && (
              <div className="space-y-4">
                <div><Label>Full Name</Label><Input value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} /></div>
                <div>
                  <Label>Department</Label>
                  <Select value={editForm.department || 'none'} onValueChange={(v) => setEditForm({ ...editForm, department: v === 'none' ? '' : v })}>
                    <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select</SelectItem>
                      {departments.map(d => <SelectItem key={d.id} value={d.name}>{d.code} - {d.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Phone</Label><Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
                {editUser.role === 'lecturer' || editUser.role === 'admin' ? (
                  <div><Label>Employee ID</Label><Input value={editForm.employee_id} onChange={(e) => setEditForm({ ...editForm, employee_id: e.target.value })} /></div>
                ) : (
                  <div><Label>Registration Number</Label><Input value={editForm.student_id} onChange={(e) => setEditForm({ ...editForm, student_id: e.target.value })} placeholder="B141/23389/2026" /></div>
                )}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleEditUser} disabled={editSaving}>{editSaving ? 'Saving...' : 'Save Changes'}</Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Assign Courses Dialog */}
        <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Assign Courses to {assignUser?.full_name}</DialogTitle>
              <DialogDescription>Select courses to assign to this lecturer.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              {availableCourses.map((course) => (
                <div key={course.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium text-sm">{course.code} - {course.name}</p>
                    {course.lecturer_id && course.lecturer_id !== assignUser?.user_id && (
                      <p className="text-xs text-muted-foreground">Currently assigned to another lecturer</p>
                    )}
                  </div>
                  {course.lecturer_id === assignUser?.user_id ? (
                    <Button size="sm" variant="outline" onClick={() => unassignCourse(course.id)}>Unassign</Button>
                  ) : (
                    <Button size="sm" onClick={() => assignCourse(course.id)}>Assign</Button>
                  )}
                </div>
              ))}
              {availableCourses.length === 0 && <p className="text-center text-muted-foreground py-4">No courses available. Create courses first.</p>}
            </div>
          </DialogContent>
        </Dialog>

        {/* Biometric Enrollment Component */}
        <AdminBiometricEnrollment
          isOpen={bioDialogOpen}
          user={bioUser}
          onClose={() => setBioDialogOpen(false)}
          onSuccess={handleBioSuccess}
        />

        {/* Student Promotion Dialog */}
        <Dialog open={promoteDialogOpen} onOpenChange={setPromoteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><ArrowUpCircle className="h-5 w-5" />Promote Student</DialogTitle>
              <DialogDescription>Advance {promoteUser?.full_name} to the next academic year</DialogDescription>
            </DialogHeader>
            {promoteUser && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                  <Avatar className="h-10 w-10"><AvatarImage src={promoteUser.avatar_url || ''} /><AvatarFallback>{promoteUser.full_name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                  <div>
                    <div className="font-medium">{promoteUser.full_name}</div>
                    <div className="text-sm text-muted-foreground">{promoteUser.student_id || promoteUser.email}</div>
                  </div>
                </div>
                {currentEnrollment ? (
                  <>
                    <div className="flex items-center justify-between p-3 border rounded-lg">
                      <span className="text-sm text-muted-foreground">Current Year</span>
                      <Badge variant="secondary">Year {currentEnrollment.year_of_study || 1}</Badge>
                    </div>
                    <div>
                      <Label>Promote to Year</Label>
                      <Select value={newYear} onValueChange={setNewYear}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">Year 1</SelectItem>
                          <SelectItem value="2">Year 2</SelectItem>
                          <SelectItem value="3">Year 3</SelectItem>
                          <SelectItem value="4">Year 4</SelectItem>
                          <SelectItem value="5">Year 5</SelectItem>
                          <SelectItem value="6">Year 6</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">No enrollment record found. Enroll the student in a program first.</p>
                )}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPromoteDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handlePromote} disabled={promoting || !currentEnrollment}>{promoting ? 'Promoting...' : 'Promote'}</Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Send Email Dialog */}
        <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Send Email to {emailUser?.full_name}</DialogTitle><DialogDescription>Send a notification email to {emailUser?.email}</DialogDescription></DialogHeader>
            <div className="space-y-4">
              <div><Label>Subject</Label><Input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Email subject" /></div>
              <div><Label>Message</Label><textarea className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={emailBody} onChange={(e) => setEmailBody(e.target.value)} placeholder="Write your message..." /></div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEmailDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSendEmail} disabled={sendingEmail}>{sendingEmail ? 'Sending...' : 'Send Email'}</Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-5 w-5" />Delete User</DialogTitle>
              <DialogDescription>This action cannot be undone.</DialogDescription>
            </DialogHeader>
            {userToDelete && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-muted rounded-lg">
                  <Avatar className="h-12 w-12"><AvatarImage src={userToDelete.avatar_url || ''} /><AvatarFallback>{userToDelete.full_name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                  <div>
                    <div className="font-medium">{userToDelete.full_name}</div>
                    <div className="text-sm text-muted-foreground">{userToDelete.email}</div>
                    <Badge variant={getRoleBadgeVariant(userToDelete.role || 'student')} className="mt-1">{userToDelete.role || 'student'}</Badge>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
                  <Button variant="destructive" onClick={handleDeleteUser} disabled={deleting}>{deleting ? 'Deleting...' : 'Delete User'}</Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
