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
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, BookOpen } from 'lucide-react';
import type { Program, Unit, Profile } from '@/types/database';

export function UnitsManager() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [lecturers, setLecturers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [formData, setFormData] = useState({ 
    program_id: '', 
    lecturer_id: '',
    code: '', 
    name: '', 
    description: '',
    credits: 3,
    semester: 1,
    year_of_study: 1,
    is_active: true
  });

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [unitsRes, programsRes, lecturersRes] = await Promise.all([
        supabase.from('units').select('*').order('code'),
        supabase.from('programs').select('*').order('name'),
        supabase.from('profiles')
          .select('*')
          .not('employee_id', 'is', null)
      ]);
      
      if (unitsRes.error) throw unitsRes.error;
      if (programsRes.error) throw programsRes.error;
      
      setUnits(unitsRes.data as Unit[] || []);
      setPrograms(programsRes.data as Program[] || []);
      setLecturers(lecturersRes.data as Profile[] || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({ title: 'Error', description: 'Failed to load units', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    const submitData = {
      ...formData,
      program_id: formData.program_id || null,
      lecturer_id: formData.lecturer_id || null,
    };
    
    try {
      if (editingUnit) {
        const { error } = await supabase
          .from('units')
          .update(submitData)
          .eq('id', editingUnit.id);
        
        if (error) throw error;
        toast({ title: 'Success', description: 'Unit updated successfully' });
      } else {
        const { error } = await supabase
          .from('units')
          .insert(submitData);
        
        if (error) throw error;
        toast({ title: 'Success', description: 'Unit created successfully' });
      }
      
      setDialogOpen(false);
      setEditingUnit(null);
      resetForm();
      fetchData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this unit?')) return;
    
    try {
      const { error } = await supabase.from('units').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'Success', description: 'Unit deleted successfully' });
      fetchData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function resetForm() {
    setFormData({ 
      program_id: '', 
      lecturer_id: '',
      code: '', 
      name: '', 
      description: '',
      credits: 3,
      semester: 1,
      year_of_study: 1,
      is_active: true
    });
  }

  function openEditDialog(unit: Unit) {
    setEditingUnit(unit);
    setFormData({ 
      program_id: unit.program_id || '', 
      lecturer_id: unit.lecturer_id || '',
      code: unit.code, 
      name: unit.name, 
      description: unit.description || '',
      credits: unit.credits,
      semester: unit.semester,
      year_of_study: unit.year_of_study,
      is_active: unit.is_active
    });
    setDialogOpen(true);
  }

  function openCreateDialog() {
    setEditingUnit(null);
    resetForm();
    setDialogOpen(true);
  }

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="h-5 w-5" />
          Units/Courses Management
        </CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openCreateDialog}>
              <Plus className="h-4 w-4 mr-2" />
              Add Unit
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingUnit ? 'Edit Unit' : 'Create Unit'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="code">Unit Code</Label>
                  <Input
                    id="code"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="CS101"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="credits">Credits</Label>
                  <Input
                    id="credits"
                    type="number"
                    min={1}
                    max={12}
                    value={formData.credits}
                    onChange={(e) => setFormData({ ...formData, credits: parseInt(e.target.value) })}
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="name">Unit Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Introduction to Computer Science"
                  required
                />
              </div>
              <div>
                <Label htmlFor="program">Program (Optional)</Label>
                <Select value={formData.program_id || "none"} onValueChange={(v) => setFormData({ ...formData, program_id: v === "none" ? "" : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select program" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific program</SelectItem>
                    {programs.map((program) => (
                      <SelectItem key={program.id} value={program.id}>{program.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="lecturer">Assigned Lecturer</Label>
                <Select value={formData.lecturer_id || "none"} onValueChange={(v) => setFormData({ ...formData, lecturer_id: v === "none" ? "" : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select lecturer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {lecturers.map((lecturer) => (
                      <SelectItem key={lecturer.id} value={lecturer.user_id}>
                        {lecturer.full_name} ({lecturer.employee_id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="semester">Semester</Label>
                  <Select value={formData.semester.toString()} onValueChange={(v) => setFormData({ ...formData, semester: parseInt(v) })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Semester 1</SelectItem>
                      <SelectItem value="2">Semester 2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="year">Year of Study</Label>
                  <Select value={formData.year_of_study.toString()} onValueChange={(v) => setFormData({ ...formData, year_of_study: parseInt(v) })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6].map((year) => (
                        <SelectItem key={year} value={year.toString()}>Year {year}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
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
              <div className="flex items-center space-x-2">
                <Switch
                  id="is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
                <Label htmlFor="is_active">Active Unit</Label>
              </div>
              <Button type="submit" className="w-full">
                {editingUnit ? 'Update Unit' : 'Create Unit'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Year/Sem</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[100px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {units.map((unit) => (
              <TableRow key={unit.id}>
                <TableCell className="font-medium">{unit.code}</TableCell>
                <TableCell>{unit.name}</TableCell>
                <TableCell>{unit.credits}</TableCell>
                <TableCell>Y{unit.year_of_study}/S{unit.semester}</TableCell>
                <TableCell>
                  <Badge variant={unit.is_active ? 'default' : 'secondary'}>
                    {unit.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEditDialog(unit)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(unit.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {units.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  No units found. Create your first unit to get started.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
