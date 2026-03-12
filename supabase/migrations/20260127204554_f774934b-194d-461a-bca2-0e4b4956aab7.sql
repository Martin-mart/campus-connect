-- Create enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'lecturer', 'student');

-- Create enum for attendance status
CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'late', 'excused');

-- Create enum for session status
CREATE TYPE public.session_status AS ENUM ('scheduled', 'active', 'completed', 'cancelled');

-- Create enum for verification method
CREATE TYPE public.verification_method AS ENUM ('biometric', 'smartcard', 'manual', 'qr_code');

-- Profiles table (linked to auth.users)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    student_id TEXT,
    employee_id TEXT,
    department TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- User roles table (separate from profiles for security)
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    assigned_by UUID REFERENCES auth.users(id),
    UNIQUE (user_id, role)
);

-- Courses table
CREATE TABLE public.courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    department TEXT,
    credits INTEGER DEFAULT 3,
    semester TEXT,
    academic_year TEXT,
    lecturer_id UUID REFERENCES auth.users(id),
    max_students INTEGER DEFAULT 50,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Course enrollments (students enrolled in courses)
CREATE TABLE public.course_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
    student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    status TEXT DEFAULT 'active',
    UNIQUE (course_id, student_id)
);

-- Class sessions (individual class meetings)
CREATE TABLE public.class_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
    lecturer_id UUID REFERENCES auth.users(id) NOT NULL,
    title TEXT,
    scheduled_start TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_end TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start TIMESTAMP WITH TIME ZONE,
    actual_end TIMESTAMP WITH TIME ZONE,
    location TEXT,
    status session_status NOT NULL DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Attendance records
CREATE TABLE public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.class_sessions(id) ON DELETE CASCADE NOT NULL,
    student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    status attendance_status NOT NULL DEFAULT 'absent',
    check_in_time TIMESTAMP WITH TIME ZONE,
    verification_method verification_method,
    verified_by UUID REFERENCES auth.users(id),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (session_id, student_id)
);

-- Biometric credentials (stores references, not actual biometric data)
CREATE TABLE public.biometric_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    fingerprint_template_hash TEXT,
    face_template_hash TEXT,
    is_active BOOLEAN DEFAULT true,
    registered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    last_verified_at TIMESTAMP WITH TIME ZONE
);

-- Smartcard credentials
CREATE TABLE public.smartcard_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    card_uid TEXT NOT NULL UNIQUE,
    card_type TEXT DEFAULT 'nfc',
    is_active BOOLEAN DEFAULT true,
    issued_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    expires_at TIMESTAMP WITH TIME ZONE,
    last_used_at TIMESTAMP WITH TIME ZONE
);

-- Security definer function for role checking
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role = _role
    )
$$;

-- Function to get user's primary role
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM public.user_roles
    WHERE user_id = _user_id
    ORDER BY 
        CASE role 
            WHEN 'admin' THEN 1 
            WHEN 'lecturer' THEN 2 
            WHEN 'student' THEN 3 
        END
    LIMIT 1
$$;

-- Trigger to auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (user_id, email, full_name)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
    );
    
    -- Auto-assign student role by default
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'student');
    
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_courses_updated_at
    BEFORE UPDATE ON public.courses
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_class_sessions_updated_at
    BEFORE UPDATE ON public.class_sessions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_attendance_records_updated_at
    BEFORE UPDATE ON public.attendance_records
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.biometric_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smartcard_credentials ENABLE ROW LEVEL SECURITY;

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
    ON public.profiles FOR SELECT
    USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Lecturers can view student profiles in their courses"
    ON public.profiles FOR SELECT
    USING (
        public.has_role(auth.uid(), 'lecturer') AND
        EXISTS (
            SELECT 1 FROM public.course_enrollments ce
            JOIN public.courses c ON c.id = ce.course_id
            WHERE ce.student_id = profiles.user_id
            AND c.lecturer_id = auth.uid()
        )
    );

-- RLS Policies for user_roles (read-only for users, admins can manage)
CREATE POLICY "Users can view their own roles"
    ON public.user_roles FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
    ON public.user_roles FOR SELECT
    USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can manage roles"
    ON public.user_roles FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for courses
CREATE POLICY "Anyone authenticated can view courses"
    ON public.courses FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Admins can manage courses"
    ON public.courses FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Lecturers can update their own courses"
    ON public.courses FOR UPDATE
    USING (lecturer_id = auth.uid());

-- RLS Policies for course_enrollments
CREATE POLICY "Students can view their own enrollments"
    ON public.course_enrollments FOR SELECT
    USING (student_id = auth.uid());

CREATE POLICY "Lecturers can view enrollments for their courses"
    ON public.course_enrollments FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.courses
            WHERE id = course_enrollments.course_id
            AND lecturer_id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage all enrollments"
    ON public.course_enrollments FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for class_sessions
CREATE POLICY "Students can view sessions for enrolled courses"
    ON public.class_sessions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.course_enrollments
            WHERE course_id = class_sessions.course_id
            AND student_id = auth.uid()
        )
    );

CREATE POLICY "Lecturers can manage their own sessions"
    ON public.class_sessions FOR ALL
    USING (lecturer_id = auth.uid());

CREATE POLICY "Admins can manage all sessions"
    ON public.class_sessions FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for attendance_records
CREATE POLICY "Students can view their own attendance"
    ON public.attendance_records FOR SELECT
    USING (student_id = auth.uid());

CREATE POLICY "Lecturers can manage attendance for their sessions"
    ON public.attendance_records FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.class_sessions
            WHERE id = attendance_records.session_id
            AND lecturer_id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage all attendance"
    ON public.attendance_records FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for biometric_credentials
CREATE POLICY "Users can view their own biometric credentials"
    ON public.biometric_credentials FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Admins can manage biometric credentials"
    ON public.biometric_credentials FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for smartcard_credentials
CREATE POLICY "Users can view their own smartcard credentials"
    ON public.smartcard_credentials FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Admins can manage smartcard credentials"
    ON public.smartcard_credentials FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));

-- Enable realtime for attendance records
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;
ALTER PUBLICATION supabase_realtime ADD TABLE public.class_sessions;