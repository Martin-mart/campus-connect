// Extended database types for the attendance system
export interface School {
  id: string;
  name: string;
  code: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  school_id: string;
  name: string;
  code: string;
  description?: string;
  created_at: string;
  updated_at: string;
  school?: School;
}

export interface Program {
  id: string;
  department_id: string;
  name: string;
  code: string;
  degree_type: string;
  duration_years: number;
  description?: string;
  created_at: string;
  updated_at: string;
  department?: Department;
}

export interface Unit {
  id: string;
  program_id?: string;
  code: string;
  name: string;
  description?: string;
  credits: number;
  semester: number;
  year_of_study: number;
  lecturer_id?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  program?: Program;
  lecturer?: Profile;
}

export interface Profile {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  student_id?: string;
  employee_id?: string;
  department?: string;
  avatar_url?: string;
  phone?: string;
  date_of_birth?: string;
  gender?: 'male' | 'female' | 'other';
  national_id?: string;
  address?: string;
  face_embedding_registered: boolean;
  fingerprint_registered: boolean;
  pin_registered: boolean;
  barcode_id?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: 'admin' | 'lecturer' | 'student';
  assigned_at: string;
  assigned_by?: string;
}

export interface ClassSession {
  id: string;
  course_id: string;
  unit_id?: string;
  lecturer_id: string;
  title?: string;
  scheduled_start: string;
  scheduled_end: string;
  actual_start?: string;
  actual_end?: string;
  location?: string;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  notes?: string;
  qr_code?: string;
  is_qr_enabled: boolean;
  created_at: string;
  updated_at: string;
  unit?: Unit;
  lecturer?: Profile;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  check_in_time?: string;
  verification_method?: 'biometric' | 'smartcard' | 'manual' | 'qr_code';
  verified_by?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  session?: ClassSession;
  student?: Profile;
}

export interface StudentEnrollment {
  id: string;
  student_id: string;
  program_id: string;
  enrollment_number: string;
  year_of_study: number;
  status: 'active' | 'suspended' | 'graduated' | 'withdrawn';
  enrolled_at: string;
  program?: Program;
  student?: Profile;
}

export interface UnitRegistration {
  id: string;
  student_id: string;
  unit_id: string;
  academic_year: string;
  semester: number;
  status: 'registered' | 'dropped' | 'completed';
  created_at: string;
  unit?: Unit;
  student?: Profile;
}

export interface SecurityFlag {
  id: string;
  user_id: string;
  flag_type: 'multiple_failures' | 'suspicious_location' | 'device_change' | 'proxy_attempt';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description?: string;
  captured_image_url?: string;
  is_resolved: boolean;
  resolved_by?: string;
  resolved_at?: string;
  created_at: string;
  user?: Profile;
}

export interface FailedAttempt {
  id: string;
  user_id: string;
  attempt_type: 'fingerprint' | 'face' | 'pin' | 'login';
  ip_address?: string;
  user_agent?: string;
  captured_image_url?: string;
  created_at: string;
  user?: Profile;
}

export interface AccountLockout {
  id: string;
  user_id: string;
  reason: string;
  locked_at: string;
  unlocks_at: string;
  is_active: boolean;
  unlocked_by?: string;
  unlocked_at?: string;
  user?: Profile;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  description?: string;
  department?: string;
  credits: number;
  semester?: string;
  academic_year?: string;
  lecturer_id?: string;
  max_students: number;
  program_id?: string;
  year_of_study?: number;
  created_at: string;
  updated_at?: string;
  lecturer?: Profile;
  program?: Program;
}
