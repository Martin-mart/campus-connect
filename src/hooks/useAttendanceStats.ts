import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';

export interface AttendanceChartData {
  date: string;
  attendance: number;
  total: number;
}

export interface AttendanceStats {
  totalStudents: number;
  attendanceRate: number;
  chartData: AttendanceChartData[];
  loading: boolean;
}

export function useAttendanceStats(days: number = 7) {
  const [stats, setStats] = useState<AttendanceStats>({
    totalStudents: 0,
    attendanceRate: 0,
    chartData: [],
    loading: true,
  });

  useEffect(() => {
    fetchStats();
    
    // Subscribe to realtime changes
    const channel = supabase
      .channel('attendance_realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendance_records',
        },
        () => {
          fetchStats();
        }
      )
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
  }, [days]);

  async function fetchStats() {
    try {
      const endDate = new Date();
      const startDate = subDays(endDate, days - 1);

      // Get all sessions in the date range
      const { data: sessions, error: sessionsError } = await supabase
        .from('class_sessions')
        .select('id, scheduled_start, status')
        .gte('scheduled_start', startOfDay(startDate).toISOString())
        .lte('scheduled_start', endOfDay(endDate).toISOString())
        .in('status', ['completed', 'active']);

      if (sessionsError) throw sessionsError;

      // Get all attendance records for these sessions
      const sessionIds = sessions?.map(s => s.id) || [];
      
      let attendanceRecords: any[] = [];
      if (sessionIds.length > 0) {
        const { data: records, error: recordsError } = await supabase
          .from('attendance_records')
          .select('*')
          .in('session_id', sessionIds);
        
        if (recordsError) throw recordsError;
        attendanceRecords = records || [];
      }

      // Get unique student count from profiles with student role
      const { count: studentCount } = await supabase
        .from('user_roles')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student');

      // Calculate chart data by day
      const chartData: AttendanceChartData[] = [];
      
      for (let i = 0; i < days; i++) {
        const date = subDays(endDate, days - 1 - i);
        const dayStart = startOfDay(date);
        const dayEnd = endOfDay(date);
        
        const daySessions = sessions?.filter(s => {
          const sessionDate = new Date(s.scheduled_start);
          return sessionDate >= dayStart && sessionDate <= dayEnd;
        }) || [];
        
        const daySessionIds = daySessions.map(s => s.id);
        const dayRecords = attendanceRecords.filter(r => daySessionIds.includes(r.session_id));
        
        const presentCount = dayRecords.filter(r => r.status === 'present' || r.status === 'late').length;
        const totalExpected = daySessions.length * (studentCount || 0);
        
        chartData.push({
          date: format(date, 'EEE'),
          attendance: presentCount,
          total: totalExpected > 0 ? totalExpected : presentCount,
        });
      }

      // Calculate overall attendance rate
      const totalPresent = attendanceRecords.filter(r => r.status === 'present' || r.status === 'late').length;
      const totalRecords = attendanceRecords.length;
      const rate = totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 0;

      setStats({
        totalStudents: studentCount || 0,
        attendanceRate: rate,
        chartData,
        loading: false,
      });
    } catch (error) {
      console.error('Error fetching attendance stats:', error);
      setStats(prev => ({ ...prev, loading: false }));
    }
  }

  return stats;
}
