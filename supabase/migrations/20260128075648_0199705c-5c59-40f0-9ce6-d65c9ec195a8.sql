-- ============================================
-- UNIVERSITY HIERARCHY TABLES
-- ============================================

-- Schools table
CREATE TABLE public.schools (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Departments table
CREATE TABLE public.departments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(school_id, name)
);

-- Programs table
CREATE TABLE public.programs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    degree_type TEXT DEFAULT 'BSc',
    duration_years INTEGER DEFAULT 4,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(department_id, name)
);

-- Units table (courses/modules)
CREATE TABLE public.units (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    credits INTEGER DEFAULT 3,
    semester INTEGER CHECK (semester >= 1 AND semester <= 2),
    year_of_study INTEGER CHECK (year_of_study >= 1 AND year_of_study <= 6),
    lecturer_id UUID,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- ============================================
-- ENHANCED SECURITY TABLES
-- ============================================

-- PIN credentials table
CREATE TABLE public.pin_credentials (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    pin_hash TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Failed attempts tracking
CREATE TABLE public.failed_attempts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    attempt_type TEXT NOT NULL CHECK (attempt_type IN ('fingerprint', 'face', 'pin', 'login')),
    ip_address TEXT,
    user_agent TEXT,
    captured_image_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Security flags for suspicious activity
CREATE TABLE public.security_flags (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    flag_type TEXT NOT NULL CHECK (flag_type IN ('multiple_failures', 'suspicious_location', 'device_change', 'proxy_attempt')),
    severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    description TEXT,
    captured_image_url TEXT,
    is_resolved BOOLEAN DEFAULT false,
    resolved_by UUID,
    resolved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Account lockouts
CREATE TABLE public.account_lockouts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
    reason TEXT NOT NULL,
    locked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    unlocks_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    unlocked_by UUID,
    unlocked_at TIMESTAMP WITH TIME ZONE
);

-- Student enrollments (linking students to programs)
CREATE TABLE public.student_enrollments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    student_id UUID NOT NULL,
    program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
    enrollment_number TEXT NOT NULL UNIQUE,
    year_of_study INTEGER DEFAULT 1,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'graduated', 'withdrawn')),
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(student_id, program_id)
);

-- Unit registrations (students registered for specific units)
CREATE TABLE public.unit_registrations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    student_id UUID NOT NULL,
    unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
    academic_year TEXT NOT NULL,
    semester INTEGER NOT NULL CHECK (semester >= 1 AND semester <= 2),
    status TEXT DEFAULT 'registered' CHECK (status IN ('registered', 'dropped', 'completed')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE(student_id, unit_id, academic_year, semester)
);

-- ============================================
-- ENHANCED PROFILES TABLE
-- ============================================

-- Add additional columns to profiles for complete student/staff info
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS phone TEXT,
ADD COLUMN IF NOT EXISTS date_of_birth DATE,
ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('male', 'female', 'other')),
ADD COLUMN IF NOT EXISTS national_id TEXT,
ADD COLUMN IF NOT EXISTS address TEXT,
ADD COLUMN IF NOT EXISTS face_embedding_registered BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS fingerprint_registered BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS pin_registered BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS barcode_id TEXT UNIQUE;

-- ============================================
-- ENHANCED ATTENDANCE RECORDS
-- ============================================

-- Update class_sessions to reference units instead of courses
ALTER TABLE public.class_sessions 
ADD COLUMN IF NOT EXISTS unit_id UUID REFERENCES public.units(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS qr_code TEXT,
ADD COLUMN IF NOT EXISTS is_qr_enabled BOOLEAN DEFAULT true;

-- ============================================
-- ENABLE RLS ON NEW TABLES
-- ============================================

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.failed_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_lockouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_registrations ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS POLICIES
-- ============================================

-- Schools - Anyone authenticated can view, only admins can manage
CREATE POLICY "Anyone can view schools" ON public.schools FOR SELECT USING (true);
CREATE POLICY "Admins can manage schools" ON public.schools FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Departments - Anyone authenticated can view, only admins can manage  
CREATE POLICY "Anyone can view departments" ON public.departments FOR SELECT USING (true);
CREATE POLICY "Admins can manage departments" ON public.departments FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Programs - Anyone authenticated can view, only admins can manage
CREATE POLICY "Anyone can view programs" ON public.programs FOR SELECT USING (true);
CREATE POLICY "Admins can manage programs" ON public.programs FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Units - Anyone authenticated can view, admins can manage all, lecturers can update assigned units
CREATE POLICY "Anyone can view units" ON public.units FOR SELECT USING (true);
CREATE POLICY "Admins can manage units" ON public.units FOR ALL USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Lecturers can update their units" ON public.units FOR UPDATE USING (lecturer_id = auth.uid());

-- PIN Credentials - Users can only see/manage their own
CREATE POLICY "Users can view own PIN" ON public.pin_credentials FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can manage own PIN" ON public.pin_credentials FOR ALL USING (user_id = auth.uid());
CREATE POLICY "Admins can manage all PINs" ON public.pin_credentials FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Failed Attempts - Admins can see all, users can see their own
CREATE POLICY "Users can view own failed attempts" ON public.failed_attempts FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins can view all failed attempts" ON public.failed_attempts FOR SELECT USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "System can insert failed attempts" ON public.failed_attempts FOR INSERT WITH CHECK (true);

-- Security Flags - Only admins can view and manage
CREATE POLICY "Admins can manage security flags" ON public.security_flags FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Account Lockouts - Admins can manage, users can view their own
CREATE POLICY "Users can view own lockouts" ON public.account_lockouts FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins can manage lockouts" ON public.account_lockouts FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Student Enrollments
CREATE POLICY "Students can view own enrollments" ON public.student_enrollments FOR SELECT USING (student_id = auth.uid());
CREATE POLICY "Admins can manage enrollments" ON public.student_enrollments FOR ALL USING (has_role(auth.uid(), 'admin'));

-- Unit Registrations
CREATE POLICY "Students can view own registrations" ON public.unit_registrations FOR SELECT USING (student_id = auth.uid());
CREATE POLICY "Lecturers can view registrations for their units" ON public.unit_registrations FOR SELECT 
    USING (EXISTS (SELECT 1 FROM public.units WHERE units.id = unit_registrations.unit_id AND units.lecturer_id = auth.uid()));
CREATE POLICY "Admins can manage registrations" ON public.unit_registrations FOR ALL USING (has_role(auth.uid(), 'admin'));

-- ============================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================

CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_departments_updated_at BEFORE UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_programs_updated_at BEFORE UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_units_updated_at BEFORE UPDATE ON public.units FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_pin_credentials_updated_at BEFORE UPDATE ON public.pin_credentials FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to check if user is locked out
CREATE OR REPLACE FUNCTION public.is_user_locked_out(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.account_lockouts
        WHERE user_id = _user_id
        AND is_active = true
        AND unlocks_at > now()
    )
$$;

-- Function to get failed attempt count in last N minutes
CREATE OR REPLACE FUNCTION public.get_failed_attempts_count(_user_id UUID, _attempt_type TEXT, _minutes INTEGER)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COUNT(*)::INTEGER FROM public.failed_attempts
    WHERE user_id = _user_id
    AND attempt_type = _attempt_type
    AND created_at > now() - (_minutes || ' minutes')::INTERVAL
$$;

-- Function to generate unique barcode ID
CREATE OR REPLACE FUNCTION public.generate_barcode_id()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_barcode TEXT;
    exists_check BOOLEAN;
BEGIN
    LOOP
        new_barcode := 'STU' || LPAD(FLOOR(RANDOM() * 1000000000)::TEXT, 9, '0');
        SELECT EXISTS(SELECT 1 FROM public.profiles WHERE barcode_id = new_barcode) INTO exists_check;
        EXIT WHEN NOT exists_check;
    END LOOP;
    RETURN new_barcode;
END;
$$;