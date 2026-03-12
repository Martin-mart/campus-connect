import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SchoolsManager } from '@/components/admin/SchoolsManager';
import { DepartmentsManager } from '@/components/admin/DepartmentsManager';
import { ProgramsManager } from '@/components/admin/ProgramsManager';
import { UsersManager } from '@/components/admin/UsersManager';
import { SecurityFlagsManager } from '@/components/admin/SecurityFlagsManager';
import { AdminTimetable } from '@/components/admin/AdminTimetable';
import { SystemSettingsManager } from '@/components/admin/SystemSettingsManager';
import { useUserRole } from '@/hooks/useUserRole';
import { Navigate } from 'react-router-dom';
import { Building2, Layers, GraduationCap, Users, AlertTriangle, Calendar, Settings } from 'lucide-react';

export default function AdminPanel() {
  const { role, loading, isAdmin } = useUserRole();

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Panel</h1>
          <p className="text-muted-foreground">
            Manage university structure, users, and system settings.
          </p>
        </div>

        <Tabs defaultValue="users" className="space-y-4">
          <TabsList className="grid grid-cols-3 lg:grid-cols-6 w-full">
            <TabsTrigger value="users" className="gap-2">
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">Users</span>
            </TabsTrigger>
            <TabsTrigger value="schools" className="gap-2">
              <Building2 className="h-4 w-4" />
              <span className="hidden sm:inline">Schools</span>
            </TabsTrigger>
            <TabsTrigger value="departments" className="gap-2">
              <Layers className="h-4 w-4" />
              <span className="hidden sm:inline">Departments</span>
            </TabsTrigger>
            <TabsTrigger value="programs" className="gap-2">
              <GraduationCap className="h-4 w-4" />
              <span className="hidden sm:inline">Programs</span>
            </TabsTrigger>
            <TabsTrigger value="timetable" className="gap-2">
              <Calendar className="h-4 w-4" />
              <span className="hidden sm:inline">Timetable</span>
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-2">
              <AlertTriangle className="h-4 w-4" />
              <span className="hidden sm:inline">Security</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-2">
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <UsersManager />
          </TabsContent>

          <TabsContent value="schools">
            <SchoolsManager />
          </TabsContent>

          <TabsContent value="departments">
            <DepartmentsManager />
          </TabsContent>

          <TabsContent value="programs">
            <ProgramsManager />
          </TabsContent>

          <TabsContent value="timetable">
            <AdminTimetable />
          </TabsContent>

          <TabsContent value="security">
            <SecurityFlagsManager />
          </TabsContent>

          <TabsContent value="settings">
            <SystemSettingsManager />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
