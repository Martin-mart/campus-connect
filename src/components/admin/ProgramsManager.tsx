import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, GraduationCap } from 'lucide-react';
import type { Department, Program } from '@/types/database';

export function ProgramsManager() {
  const [programs, setPrograms] = useState<(Program & { department: Department })[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [formData, setFormData] = useState({ 
    department_id: '', 
    name: '', 
    code: '', 
    degree_type: 'BSc',
    duration_years: 4,
    description: '' 
  });

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [progRes, deptRes] = await Promise.all([
        supabase.from('programs').select('*, department:departments(*)').order('name'),
        supabase.from('departments').select('*').order('name')
      ]);
      
      if (progRes.error) throw progRes.error;
      if (deptRes.error) throw deptRes.error;
      
      setPrograms(progRes.data as any || []);
      setDepartments(deptRes.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({ title: 'Error', description: 'Failed to load programs', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    try {
      if (editingProgram) {
        const { error } = await supabase
          .from('programs')
          .update(formData)
          .eq('id', editingProgram.id);
        
        if (error) throw error;
        toast({ title: 'Success', description: 'Program updated successfully' });
      } else {
        const { error } = await supabase
          .from('programs')
          .insert(formData);
        
        if (error) throw error;
        toast({ title: 'Success', description: 'Program created successfully' });
      }
      
      setDialogOpen(false);
      setEditingProgram(null);
      setFormData({ department_id: '', name: '', code: '', degree_type: 'BSc', duration_years: 4, description: '' });
      fetchData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this program?')) return;
    
    try {
      const { error } = await supabase.from('programs').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'Success', description: 'Program deleted successfully' });
      fetchData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function openEditDialog(program: Program) {
    setEditingProgram(program);
    setFormData({ 
      department_id: program.department_id, 
      name: program.name, 
      code: program.code, 
      degree_type: program.degree_type,
      duration_years: program.duration_years,
      description: program.description || '' 
    });
    setDialogOpen(true);
  }

  function openCreateDialog() {
    setEditingProgram(null);
    setFormData({ department_id: '', name: '', code: '', degree_type: 'BSc', duration_years: 4, description: '' });
    setDialogOpen(true);
  }

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5" />
          Programs Management
        </CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openCreateDialog}>
              <Plus className="h-4 w-4 mr-2" />
              Add Program
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingProgram ? 'Edit Program' : 'Create Program'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="department">Department</Label>
                <Select value={formData.department_id} onValueChange={(v) => setFormData({ ...formData, department_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id}>{dept.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="name">Program Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Bachelor of Science (Computer Science)"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="code">Program Prefix Code *</Label>
                  <Input
                    id="code"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="B141"
                    required
                  />
                  <p className="text-xs text-muted-foreground mt-1">Used as prefix for student registration numbers (e.g. B141/23389/2026)</p>
                </div>
                <div>
                  <Label htmlFor="degree_type">Degree Type</Label>
                  <Select value={formData.degree_type} onValueChange={(v) => setFormData({ ...formData, degree_type: v })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BSc">BSc</SelectItem>
                      <SelectItem value="BA">BA</SelectItem>
                      <SelectItem value="BComm">BComm</SelectItem>
                      <SelectItem value="LLB">LLB</SelectItem>
                      <SelectItem value="MBChB">MBChB</SelectItem>
                      <SelectItem value="BPharm">BPharm</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="duration">Duration (Years)</Label>
                <Input
                  id="duration"
                  type="number"
                  min={1}
                  max={7}
                  value={formData.duration_years}
                  onChange={(e) => setFormData({ ...formData, duration_years: parseInt(e.target.value) })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Optional description..."
                />
              </div>
              <Button type="submit" className="w-full" disabled={!formData.department_id}>
                {editingProgram ? 'Update Program' : 'Create Program'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Program Name</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Degree</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Department</TableHead>
              <TableHead className="w-[100px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {programs.map((program) => (
              <TableRow key={program.id}>
                <TableCell className="font-medium">{program.name}</TableCell>
                <TableCell>{program.code}</TableCell>
                <TableCell>{program.degree_type}</TableCell>
                <TableCell>{program.duration_years} years</TableCell>
                <TableCell className="text-muted-foreground">{program.department?.name || '-'}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEditDialog(program)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(program.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {programs.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  No programs found. Create a department first, then add programs.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
