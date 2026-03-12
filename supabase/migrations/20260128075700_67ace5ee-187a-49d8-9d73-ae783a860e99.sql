-- Fix the permissive INSERT policy on failed_attempts
DROP POLICY IF EXISTS "System can insert failed attempts" ON public.failed_attempts;

-- Only authenticated users can log their own failed attempts (or via edge function with service role)
CREATE POLICY "Users can insert own failed attempts" ON public.failed_attempts 
FOR INSERT WITH CHECK (user_id = auth.uid());

-- Allow admins to insert for any user (for edge function use via service role)
CREATE POLICY "Admins can insert failed attempts" ON public.failed_attempts 
FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));