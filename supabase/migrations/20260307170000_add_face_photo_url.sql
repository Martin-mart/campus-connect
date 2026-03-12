-- Add face_photo_url column to student_biometric_registrations
-- This stores the Supabase Storage URL of the student's registered face photo
-- so it can be accessed from any device connected to the same database.

ALTER TABLE student_biometric_registrations
ADD COLUMN IF NOT EXISTS face_photo_url TEXT;
