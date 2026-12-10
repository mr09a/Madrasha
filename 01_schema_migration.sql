-- ============================================================================
-- ১. সম্পূর্ণ Database Schema Setup & Safe Non-Destructive Migration SQL
-- প্রতিষ্ঠান: আন নাহদা গ্লোবাল মডেল মাদ্রাসা
-- বৈশিষ্ট্য: সম্পূর্ণ Idempotent এবং Non-Destructive (কোনো DROP বা RESET নেই)।
-- বিদ্যমান টেবিল বা ডেটা থাকলে তা অক্ষত থাকবে।
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Generic updated_at Trigger Function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. organizations (Multi-tenant isolation root)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default organization seed (An-Nahda Global Model Madrasa)
INSERT INTO public.organizations (id, name, slug, is_active)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'আন নাহদা গ্লোবাল মডেল মাদ্রাসা',
  'an-nahda-global-model-madrasa',
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. profiles (Admin & Teacher accounts linked to auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);

CREATE INDEX IF NOT EXISTS idx_profiles_org_role ON public.profiles(organization_id, role, is_active);

-- ----------------------------------------------------------------------------
-- 3. school_settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  institution_name TEXT NOT NULL DEFAULT 'আন নাহদা গ্লোবাল মডেল মাদ্রাসা',
  institution_name_en TEXT DEFAULT 'An-Nahda Global Model Madrasa',
  logo_url TEXT,
  address TEXT NOT NULL DEFAULT 'ঢাকা, বাংলাদেশ',
  phone TEXT NOT NULL DEFAULT '+880 1700-000000',
  email TEXT,
  website TEXT,
  current_academic_year TEXT NOT NULL DEFAULT '২০২৬',
  principal_name TEXT NOT NULL DEFAULT 'অধ্যক্ষ',
  gpa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_marks BOOLEAN NOT NULL DEFAULT FALSE,
  currency_symbol TEXT NOT NULL DEFAULT '৳',
  timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  date_format TEXT NOT NULL DEFAULT 'DD-MM-YYYY',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.school_settings (
  organization_id,
  institution_name,
  institution_name_en,
  address,
  phone,
  current_academic_year,
  principal_name
)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'আন নাহদা গ্লোবাল মডেল মাদ্রাসা',
  'An-Nahda Global Model Madrasa',
  'ঢাকা, বাংলাদেশ',
  '+880 1700-000000',
  '2026',
  'অধ্যক্ষ, আন নাহদা গ্লোবাল মডেল মাদ্রাসা'
)
ON CONFLICT (organization_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. school_classes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_school_classes_org_order ON public.school_classes(organization_id, display_order);

-- Seed 12 default classes safely
INSERT INTO public.school_classes (organization_id, name, display_order, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Play', 1, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Nursery', 2, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 1', 3, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 2', 4, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 3', 5, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 4', 6, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 5', 7, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 6', 8, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 7', 9, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 8', 10, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 9', 11, TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Class 10', 12, TRUE)
ON CONFLICT (organization_id, name) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. subjects (Class-specific subject list)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT,
  full_marks NUMERIC(6,2) NOT NULL DEFAULT 100 CHECK (full_marks > 0),
  pass_marks NUMERIC(6,2) NOT NULL DEFAULT 33 CHECK (pass_marks >= 0 AND pass_marks <= full_marks),
  is_compulsory BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, class_id, name)
);

CREATE INDEX IF NOT EXISTS idx_subjects_class ON public.subjects(organization_id, class_id, is_active);

-- ----------------------------------------------------------------------------
-- 6. students
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.student_code_seq START 1001;

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_code TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  name_en TEXT,
  father_name TEXT NOT NULL,
  mother_name TEXT NOT NULL,
  date_of_birth DATE,
  gender TEXT NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female', 'other')),
  class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE RESTRICT,
  roll_number INTEGER NOT NULL CHECK (roll_number > 0),
  academic_year TEXT NOT NULL,
  mobile TEXT NOT NULL,
  address TEXT,
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  previous_institution TEXT,
  guardian_name TEXT,
  guardian_phone TEXT,
  guardian_relation TEXT,
  photo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, student_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_unique_active_roll
  ON public.students (organization_id, class_id, academic_year, roll_number)
  WHERE is_active = TRUE AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_students_search
  ON public.students (organization_id, class_id, academic_year, is_active);

CREATE OR REPLACE FUNCTION public.generate_student_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.student_code IS NULL OR btrim(NEW.student_code) = '' THEN
    NEW.student_code := 'ANM-' || COALESCE(NULLIF(regexp_replace(NEW.academic_year, '[^0-9]', '', 'g'), ''), to_char(NOW(), 'YYYY')) || '-' || lpad(nextval('public.student_code_seq')::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_students_generate_code ON public.students;
CREATE TRIGGER trg_students_generate_code
  BEFORE INSERT ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_student_code();

-- ----------------------------------------------------------------------------
-- 7. teacher_classes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teacher_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE CASCADE,
  can_manage_students BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_classes_teacher ON public.teacher_classes(organization_id, teacher_id);

-- ----------------------------------------------------------------------------
-- 8. exams
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('weekly', 'first_term', 'second_term', 'annual', 'other')),
  academic_year TEXT NOT NULL,
  class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE RESTRICT,
  exam_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'ongoing' CHECK (status IN ('draft', 'ongoing', 'completed', 'inactive')),
  result_status TEXT NOT NULL DEFAULT 'unpublished' CHECK (result_status IN ('unpublished', 'pending_approval', 'published')),
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exams_org_class_year ON public.exams(organization_id, class_id, academic_year, status);

-- ----------------------------------------------------------------------------
-- 9. exam_subjects
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  full_marks NUMERIC(6,2) NOT NULL CHECK (full_marks > 0),
  pass_marks NUMERIC(6,2) NOT NULL CHECK (pass_marks >= 0 AND pass_marks <= full_marks),
  is_compulsory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_subjects_exam ON public.exam_subjects(organization_id, exam_id);

-- ----------------------------------------------------------------------------
-- 10. marks (With Optimistic Concurrency Control version)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  marks_obtained NUMERIC(6,2) NOT NULL DEFAULT 0,
  is_absent BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'locked')),
  version INTEGER NOT NULL DEFAULT 1,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_marks_exam_subject ON public.marks(organization_id, exam_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_marks_student ON public.marks(organization_id, student_id);

CREATE OR REPLACE FUNCTION public.increment_marks_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.version = COALESCE(OLD.version, 0) + 1;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_marks_version ON public.marks;
CREATE TRIGGER trg_marks_version
  BEFORE UPDATE ON public.marks
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_marks_version();

-- ----------------------------------------------------------------------------
-- 11. exam_class_submissions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_class_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'locked')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, subject_id)
);

-- ----------------------------------------------------------------------------
-- 12. exam_results (Independent per-exam calculated results)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE RESTRICT,
  academic_year TEXT NOT NULL,
  total_full_marks NUMERIC(8,2) NOT NULL DEFAULT 0,
  total_obtained NUMERIC(8,2) NOT NULL DEFAULT 0,
  percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
  average_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  grade_letter TEXT NOT NULL DEFAULT 'F',
  grade_point NUMERIC(3,2) DEFAULT 0.00,
  is_passed BOOLEAN NOT NULL DEFAULT FALSE,
  merit_position INTEGER,
  missing_subjects_count INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_results_exam_merit ON public.exam_results(organization_id, exam_id, is_passed, merit_position);

-- ----------------------------------------------------------------------------
-- 13. grade_rules
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.grade_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  min_percentage NUMERIC(5,2) NOT NULL,
  max_percentage NUMERIC(5,2) NOT NULL,
  grade_letter TEXT NOT NULL,
  grade_point NUMERIC(3,2),
  remarks TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, grade_letter)
);

-- Default Bangladeshi Grading System
INSERT INTO public.grade_rules (organization_id, min_percentage, max_percentage, grade_letter, grade_point, remarks, display_order)
VALUES
  ('11111111-1111-4111-8111-111111111111', 80.00, 100.00, 'A+', 5.00, 'অসাধারণ (মুমতাজ)', 1),
  ('11111111-1111-4111-8111-111111111111', 70.00, 79.99, 'A', 4.00, 'অতি উত্তম (জায়্যিদ জিদ্দান)', 2),
  ('11111111-1111-4111-8111-111111111111', 60.00, 69.99, 'A-', 3.50, 'উত্তম (জায়্যিদ)', 3),
  ('11111111-1111-4111-8111-111111111111', 50.00, 59.99, 'B', 3.00, 'ভালো (মাকবুল)', 4),
  ('11111111-1111-4111-8111-111111111111', 40.00, 49.99, 'C', 2.00, 'সন্তোষজনক', 5),
  ('11111111-1111-4111-8111-111111111111', 33.00, 39.99, 'D', 1.00, 'সাধারণ পাস', 6),
  ('11111111-1111-4111-8111-111111111111', 0.00, 32.99, 'F', 0.00, 'অকৃতকার্য', 7)
ON CONFLICT (organization_id, grade_letter) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 14. promotion_rules
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.promotion_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE CASCADE,
  next_class_id UUID REFERENCES public.school_classes(id) ON DELETE SET NULL,
  graduation_label TEXT DEFAULT 'দাখিল / মাধ্যমিক সম্পন্ন',
  min_pass_percentage NUMERIC(5,2) NOT NULL DEFAULT 33.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, from_class_id)
);

-- Seed default linear promotion chain Play -> Nursery -> ... -> Class 10
DO $$
DECLARE
  v_org UUID := '11111111-1111-4111-8111-111111111111';
  r RECORD;
  v_next UUID;
BEGIN
  FOR r IN (
    SELECT id, display_order
    FROM public.school_classes
    WHERE organization_id = v_org
    ORDER BY display_order
  ) LOOP
    SELECT id INTO v_next
    FROM public.school_classes
    WHERE organization_id = v_org AND display_order = r.display_order + 1
    LIMIT 1;

    INSERT INTO public.promotion_rules (organization_id, from_class_id, next_class_id)
    VALUES (v_org, r.id, v_next)
    ON CONFLICT (organization_id, from_class_id) DO NOTHING;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 15. promotion_history
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.promotion_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  from_class_id UUID NOT NULL REFERENCES public.school_classes(id) ON DELETE RESTRICT,
  to_class_id UUID REFERENCES public.school_classes(id) ON DELETE RESTRICT,
  from_academic_year TEXT NOT NULL,
  to_academic_year TEXT NOT NULL,
  annual_exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE RESTRICT,
  result_status TEXT NOT NULL CHECK (result_status IN ('promoted', 'retained', 'graduated', 'reverted')),
  promoted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reverted_at TIMESTAMPTZ,
  reverted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (annual_exam_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_promotion_history_exam ON public.promotion_history(organization_id, annual_exam_id);

-- ----------------------------------------------------------------------------
-- 16. audit_logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT,
  before_value JSONB,
  after_value JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON public.audit_logs(organization_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 17. backup_snapshots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.backup_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('full_json', 'students_csv', 'results_csv', 'restore')),
  record_counts JSONB NOT NULL DEFAULT '{}'::JSONB,
  checksum TEXT,
  status TEXT NOT NULL CHECK (status IN ('verified', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- Attach updated_at triggers safely to all tables
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'organizations', 'profiles', 'school_settings', 'school_classes',
    'subjects', 'students', 'teacher_classes', 'exams', 'exam_subjects',
    'exam_class_submissions', 'exam_results', 'grade_rules',
    'promotion_rules', 'promotion_history', 'audit_logs', 'backup_snapshots'
  ]) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', t, t);
  END LOOP;
END $$;
