-- Create system_settings table
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_by UUID REFERENCES auth.users(id)
);

-- Enable RLS
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage system settings"
    ON public.system_settings
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_roles.user_id = auth.uid()
            AND user_roles.role = 'admin'
        )
    );

CREATE POLICY "Anyone can read system settings"
    ON public.system_settings
    FOR SELECT
    TO authenticated
    USING (true);

-- Insert default values
INSERT INTO public.system_settings (key, value, description)
VALUES 
    ('current_semester', '"Semester 1 (Jan-Apr)"'::jsonb, 'The currently active academic semester/term'),
    ('semester_start_date', '"2026-01-05"'::jsonb, 'Start date of the current semester/term'),
    ('semester_end_date', '"2026-04-17"'::jsonb, 'End date of the current semester/term'),
    ('academic_year', '"2025/2026"'::jsonb, 'The current academic year')
ON CONFLICT (key) DO NOTHING;
