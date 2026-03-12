-- Biometric Authentication System Database Schema
-- This migration sets up biometric authentication for lecturers (login) and students (attendance)

-- 1. Extend profiles table with biometric preferences
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS preferred_biometric_method VARCHAR(20) CHECK (preferred_biometric_method IN ('face', 'fingerprint', 'pin', 'id_scan', 'qr_code')),
ADD COLUMN IF NOT EXISTS biometric_enrolled BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS student_qr_code TEXT UNIQUE; -- Unique QR code for each student

-- 2. Enhanced biometric_credentials table (if it doesn't exist, create it)
CREATE TABLE IF NOT EXISTS public.biometric_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fingerprint_template_hash TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add new columns for other biometric types
ALTER TABLE public.biometric_credentials
ADD COLUMN IF NOT EXISTS face_template_hash TEXT,
ADD COLUMN IF NOT EXISTS id_card_hash TEXT,
ADD COLUMN IF NOT EXISTS biometric_type VARCHAR(20) CHECK (biometric_type IN ('face', 'fingerprint', 'pin', 'id_scan'));

-- 3. PIN credentials table (if it doesn't exist, create it)
CREATE TABLE IF NOT EXISTS public.pin_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- 4. ID credentials table for storing scanned ID information
CREATE TABLE IF NOT EXISTS public.id_credentials (
  id UUID PRIMARY KEY DEFAULT  gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id_number TEXT NOT NULL,
  id_photo_hash TEXT,
  id_type VARCHAR(50) DEFAULT 'university_id',
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, id_number)
);

-- 5. Student biometric registrations (multiple methods per student for attendance)
CREATE TABLE IF NOT EXISTS public.student_biometric_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  biometric_type VARCHAR(20) NOT NULL CHECK (biometric_type IN ('face', 'fingerprint', 'pin', 'id_scan', 'qr_code')),
  biometric_data_hash TEXT, -- Stores hash/reference to the biometric data
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, biometric_type)
);

-- 6. Biometric attendance logs (when students mark attendance using biometrics)
CREATE TABLE IF NOT EXISTS public.biometric_attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  biometric_method_used VARCHAR(20) NOT NULL CHECK (biometric_method_used IN ('face', 'fingerprint', 'pin', 'id_scan', 'qr_code')),
  verification_status VARCHAR(20) DEFAULT 'verified' CHECK (verification_status IN ('verified', 'failed', 'suspicious')),
  marked_at TIMESTAMPTZ DEFAULT NOW(),
  device_info JSONB, -- Store device information for security audit
  UNIQUE(session_id, student_id) -- Prevent duplicate attendance in same session
);

-- 7. Failed biometric attempts table (if it doesn't exist)
CREATE TABLE IF NOT EXISTS public.failed_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempt_type VARCHAR(20) NOT NULL CHECK (attempt_type IN ('face', 'fingerprint', 'pin', 'id_scan', 'qr_code')),
  user_agent TEXT,
  ip_address INET,
  attempted_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_biometric_credentials_user_id ON public.biometric_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_pin_credentials_user_id ON public.pin_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_id_credentials_user_id ON public.id_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_student_biometric_registrations_student_id ON public.student_biometric_registrations(student_id);
CREATE INDEX IF NOT EXISTS idx_biometric_attendance_logs_session_id ON public.biometric_attendance_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_biometric_attendance_logs_student_id ON public.biometric_attendance_logs(student_id);
CREATE INDEX IF NOT EXISTS idx_failed_attempts_user_id ON public.failed_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_student_qr_code ON public.profiles(student_qr_code) WHERE student_qr_code IS NOT NULL;

-- 9. Enable Row Level Security
ALTER TABLE public.biometric_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_biometric_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.biometric_attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.failed_attempts ENABLE ROW LEVEL SECURITY;

-- 10. RLS Policies

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own biometric_credentials" ON public.biometric_credentials;
DROP POLICY IF EXISTS "Users can insert own biometric_credentials" ON public.biometric_credentials;
DROP POLICY IF EXISTS "Users can update own biometric_credentials" ON public.biometric_credentials;
DROP POLICY IF EXISTS "Admins can manage biometric_credentials" ON public.biometric_credentials;

DROP POLICY IF EXISTS "Users can view own pin_credentials" ON public.pin_credentials;
DROP POLICY IF EXISTS "Users can insert own pin_credentials" ON public.pin_credentials;
DROP POLICY IF EXISTS "Users can update own pin_credentials" ON public.pin_credentials;
DROP POLICY IF EXISTS "Admins can manage pin_credentials" ON public.pin_credentials;

DROP POLICY IF EXISTS "Users can view own id_credentials" ON public.id_credentials;
DROP POLICY IF EXISTS "Users can insert own id_credentials" ON public.id_credentials;
DROP POLICY IF EXISTS "Users can update own id_credentials" ON public.id_credentials;
DROP POLICY IF EXISTS "Admins can manage id_credentials" ON public.id_credentials;

DROP POLICY IF EXISTS "Students can view own biometric_registrations" ON public.student_biometric_registrations;
DROP POLICY IF EXISTS "Students can insert own biometric_registrations" ON public.student_biometric_registrations;
DROP POLICY IF EXISTS "Students can update own biometric_registrations" ON public.student_biometric_registrations;
DROP POLICY IF EXISTS "Students can delete own biometric_registrations" ON public.student_biometric_registrations;
DROP POLICY IF EXISTS "Admins can manage student_biometric_registrations" ON public.student_biometric_registrations;

DROP POLICY IF EXISTS "Students can view own attendance_logs" ON public.biometric_attendance_logs;
DROP POLICY IF EXISTS "Students can insert own attendance_logs" ON public.biometric_attendance_logs;
DROP POLICY IF EXISTS "Lecturers can view session attendance_logs" ON public.biometric_attendance_logs;
DROP POLICY IF EXISTS "Admins can view all attendance_logs" ON public.biometric_attendance_logs;

DROP POLICY IF EXISTS "Users can view own failed_attempts" ON public.failed_attempts;
DROP POLICY IF EXISTS "Anyone can insert failed_attempts" ON public.failed_attempts;

-- Biometric credentials policies (ADMIN ONLY can insert/update, users can view their own)
CREATE POLICY "Users can view own biometric_credentials"
  ON public.biometric_credentials FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage biometric_credentials"
  ON public.biometric_credentials FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- PIN credentials policies (ADMIN ONLY can insert/update, users can view their own)
CREATE POLICY "Users can view own pin_credentials"
  ON public.pin_credentials FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage pin_credentials"
  ON public.pin_credentials FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- ID credentials policies (ADMIN ONLY can insert/update, users can view their own)
CREATE POLICY "Users can view own id_credentials"
  ON public.id_credentials FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage id_credentials"
  ON public.id_credentials FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Student biometric registrations policies (ADMIN ONLY can insert/update/delete, students can view)
CREATE POLICY "Students can view own biometric_registrations"
  ON public.student_biometric_registrations FOR SELECT
  USING (auth.uid() = student_id);

CREATE POLICY "Admins can manage student_biometric_registrations"
  ON public.student_biometric_registrations FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Biometric attendance logs policies (students can insert when marking attendance)
CREATE POLICY "Students can view own attendance_logs"
  ON public.biometric_attendance_logs FOR SELECT
  USING (auth.uid() = student_id);

CREATE POLICY "Students can insert own attendance_logs"
  ON public.biometric_attendance_logs FOR INSERT
  WITH CHECK (auth.uid() = student_id);

-- Lecturers can view attendance logs for their sessions
CREATE POLICY "Lecturers can view session attendance_logs"
  ON public.biometric_attendance_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.class_sessions s
      WHERE s.id = biometric_attendance_logs.session_id
      AND s.lecturer_id = auth.uid()
    )
  );

-- Admins can view all attendance logs
CREATE POLICY "Admins can view all attendance_logs"
  ON public.biometric_attendance_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Failed attempts policies
CREATE POLICY "Users can view own failed_attempts"
  ON public.failed_attempts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Anyone can insert failed_attempts"
  ON public.failed_attempts FOR INSERT
  WITH CHECK (true); -- Allow logging failed attempts

-- 11. Function to generate unique student QR codes
CREATE OR REPLACE FUNCTION generate_student_qr_code()
RETURNS TRIGGER AS $$
BEGIN
  -- Generate a unique QR code for students only
  IF NEW.student_qr_code IS NULL THEN
    -- Check if user is a student
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'student') THEN
      NEW.student_qr_code := 'STU-' || UPPER(SUBSTRING(MD5(NEW.user_id::TEXT || NOW()::TEXT) FROM 1 FOR 12));
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-generate QR codes for students
DROP TRIGGER IF EXISTS trigger_generate_student_qr_code ON public.profiles;
CREATE TRIGGER trigger_generate_student_qr_code
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION generate_student_qr_code();

-- 12. Function to prevent duplicate attendance marking
CREATE OR REPLACE FUNCTION check_duplicate_attendance()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if attendance already marked for this session
  IF EXISTS (
    SELECT 1 FROM public.biometric_attendance_logs
    WHERE session_id = NEW.session_id
    AND student_id = NEW.student_id
  ) THEN
    RAISE EXCEPTION 'Attendance already marked for this session';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to prevent duplicate attendance
DROP TRIGGER IF EXISTS trigger_check_duplicate_attendance ON public.biometric_attendance_logs;
CREATE TRIGGER trigger_check_duplicate_attendance
  BEFORE INSERT ON public.biometric_attendance_logs
  FOR EACH ROW
  EXECUTE FUNCTION check_duplicate_attendance();
