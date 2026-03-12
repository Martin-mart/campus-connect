import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

export type AppRole = 'admin' | 'lecturer' | 'student';

export function useUserRole() {
  const { user } = useAuth();
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchRole() {
      if (!user) {
        setRole(null);
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase.rpc('get_user_role', {
          _user_id: user.id
        });

        if (error) throw error;
        setRole(data as AppRole);
      } catch (error) {
        console.error('Error fetching user role:', error);
        setRole('student'); // Default to student
      } finally {
        setLoading(false);
      }
    }

    fetchRole();
  }, [user]);

  const isAdmin = role === 'admin';
  const isLecturer = role === 'lecturer';
  const isStudent = role === 'student';

  return { role, loading, isAdmin, isLecturer, isStudent };
}
