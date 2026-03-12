import { useLocation, Link } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  Calendar,
  ClipboardCheck,
  BarChart3,
  Settings,
  GraduationCap,
  Shield,
  CreditCard,
  User,
} from 'lucide-react';

const navigationItems = {
  main: [
    { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'lecturer', 'student'] },
    { title: 'Courses', url: '/courses', icon: BookOpen, roles: ['admin', 'lecturer', 'student'] },
    { title: 'Sessions', url: '/sessions', icon: Calendar, roles: ['admin', 'lecturer'] },
    { title: 'Attendance', url: '/attendance', icon: ClipboardCheck, roles: ['admin', 'lecturer'] },
  ],
  admin: [
    { title: 'Admin Panel', url: '/admin', icon: Shield, roles: ['admin'] },
    { title: 'Reports', url: '/admin/reports', icon: BarChart3, roles: ['admin'] },
    { title: 'My ID Card', url: '/my-id-card', icon: CreditCard, roles: ['admin'] },
  ],
  lecturer: [
    { title: 'My Sessions', url: '/lecturer-sessions', icon: Calendar, roles: ['lecturer'] },
    { title: 'My Timetable', url: '/lecturer-timetable', icon: Calendar, roles: ['lecturer'] },
  ],
  student: [
    { title: 'My Timetable', url: '/my-timetable', icon: Calendar, roles: ['student'] },
    { title: 'Mark Attendance', url: '/student-attendance', icon: ClipboardCheck, roles: ['student'] },
    { title: 'My History', url: '/attendance-history', icon: BarChart3, roles: ['student'] },
    { title: 'My ID Card', url: '/my-id-card', icon: CreditCard, roles: ['student', 'lecturer'] },
  ],
  settings: [
    { title: 'Profile', url: '/profile', icon: User, roles: ['admin', 'lecturer', 'student'] },
    { title: 'Settings', url: '/settings', icon: Settings, roles: ['admin', 'lecturer', 'student'] },
  ],
};

export function AppSidebar() {
  const location = useLocation();
  const { role } = useAuth();
  const { state } = useSidebar();
  const isCollapsed = state === 'collapsed';

  const isActive = (url: string) => location.pathname === url;

  const filterByRole = (items: typeof navigationItems.main) =>
    items.filter((item) => !role || item.roles.includes(role));

  const renderSection = (items: typeof navigationItems.main, label: string) => {
    const filtered = filterByRole(items);
    if (filtered.length === 0) return null;
    return (
      <SidebarGroup>
        <SidebarGroupLabel className="text-sidebar-foreground/50 text-xs uppercase tracking-wider">
          {!isCollapsed && label}
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {filtered.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  isActive={isActive(item.url)}
                  tooltip={item.title}
                  className={`transition-all duration-200 ${
                    isActive(item.url)
                      ? 'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90'
                      : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent'
                  }`}
                >
                  <Link to={item.url}>
                    <item.icon className="w-5 h-5" />
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  };

  return (
    <Sidebar className="border-r border-sidebar-border" collapsible="icon">
      <SidebarHeader className="p-4">
        <Link to="/dashboard" className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-sidebar-primary/20">
            <GraduationCap className="w-6 h-6 text-sidebar-primary" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="font-display font-bold text-lg text-sidebar-foreground">UniAttend</span>
              <span className="text-xs text-sidebar-foreground/60">Attendance System</span>
            </div>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2">
        {renderSection(navigationItems.main, 'Main')}
        {role === 'admin' && renderSection(navigationItems.admin, 'Administration')}
        {role === 'lecturer' && renderSection(navigationItems.lecturer, 'Lecturer')}
        {(role === 'student' || role === 'lecturer') && renderSection(navigationItems.student, role === 'student' ? 'Student' : 'Personal')}
      </SidebarContent>

      <SidebarFooter className="p-2">
        <SidebarMenu>
          {filterByRole(navigationItems.settings).map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                asChild
                isActive={isActive(item.url)}
                tooltip={item.title}
                className={`transition-all duration-200 ${
                  isActive(item.url)
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90'
                    : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent'
                }`}
              >
                <Link to={item.url}>
                  <item.icon className="w-5 h-5" />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
