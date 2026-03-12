-- Add program_id and year_of_study to courses table
ALTER TABLE courses 
ADD COLUMN program_id UUID REFERENCES programs(id) ON DELETE SET NULL,
ADD COLUMN year_of_study INTEGER;

-- Create an index for faster lookups
CREATE INDEX idx_courses_program_year ON courses(program_id, year_of_study);
