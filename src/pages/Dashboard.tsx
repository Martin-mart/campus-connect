import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { RecentSessions } from '@/components/dashboard/RecentSessions';
import { AttendanceChart } from '@/components/dashboard/AttendanceChart';
import { useAttendanceStats } from '@/hooks/useAttendanceStats';
import {
  Users,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface DashboardStats {
  totalCourses: number;
  activeSessions: number;
}

export default function Dashboard() {
  const { role, user, profile } = useAuth();
  const attendanceStats = useAttendanceStats(7);
  const [stats, setStats] = useState<DashboardStats>({
    totalCourses: 0,
    activeSessions: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      if (!user) return;

      try {
        // Fetch courses count
        const { count: coursesCount } = await supabase
          .from('courses')
          .select('*', { count: 'exact', head: true });

        // Fetch active sessions
        const { count: activeSessionsCount } = await supabase
          .from('class_sessions')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'active');

        setStats({
          totalCourses: coursesCount || 0,
          activeSessions: activeSessionsCount || 0,
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();

    // Subscribe to realtime changes for sessions
    const channel = supabase
      .channel('dashboard_sessions')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'class_sessions',
        },
        () => {
          fetchStats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Welcome Section */}
        <div className="space-y-2">
          <h1 className="text-3xl font-display font-bold text-foreground">
            {getGreeting()}, {profile?.full_name?.split(' ')[0] || 'User'}!
          </h1>
          <p className="text-muted-foreground">
            Here's what's happening with your attendance today.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <StatsCard
            title="Total Courses"
            value={stats.totalCourses}
            description="Enrolled courses"
            icon={<BookOpen className="h-6 w-6" />}
          />
          <StatsCard
            title="Active Sessions"
            value={stats.activeSessions}
            description="In progress now"
            icon={<Clock className="h-6 w-6" />}
          />
          {(role === 'admin' || role === 'lecturer') && (
            <StatsCard
              title="Total Students"
              value={attendanceStats.totalStudents || '-'}
              description="Enrolled students"
              icon={<Users className="h-6 w-6" />}
            />
          )}
          <StatsCard
            title="Attendance Rate"
            value={attendanceStats.attendanceRate > 0 ? `${attendanceStats.attendanceRate}%` : '-'}
            description="Overall average"
            icon={<TrendingUp className="h-6 w-6" />}
            trend={
              attendanceStats.attendanceRate > 0
                ? { value: 5.2, isPositive: true }
                : undefined
            }
          />
        </div>

        {/* Charts and Sessions */}
        <div className="grid gap-6 lg:grid-cols-2">
          <AttendanceChart data={attendanceStats.chartData} />
          <RecentSessions
            sessions={[]}
            onSessionClick={(session) => console.log('Session clicked:', session)}
          />
        </div>

        {/* Quick Actions based on role */}
        {role === 'lecturer' && (
          <div className="dashboard-card">
            <h3 className="text-lg font-display font-semibold mb-4">Quick Actions</h3>
            <div className="grid gap-4 md:grid-cols-3">
              <Link to="/lecturer-sessions" className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-accent/5 transition-colors text-left">
                <div className="p-2 rounded-lg bg-accent/10">
                  <Calendar className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="font-medium">Start Session</p>
                  <p className="text-sm text-muted-foreground">Begin attendance</p>
                </div>
              </Link>
              <Link to="/attendance" className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-accent/5 transition-colors text-left">
                <div className="p-2 rounded-lg bg-accent/10">
                  <CheckCircle2 className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="font-medium">Mark Attendance</p>
                  <p className="text-sm text-muted-foreground">Manual entry</p>
                </div>
              </Link>
              <button className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-accent/5 transition-colors text-left">
                <div className="p-2 rounded-lg bg-accent/10">
                  <TrendingUp className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="font-medium">View Reports</p>
                  <p className="text-sm text-muted-foreground">Analytics</p>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
