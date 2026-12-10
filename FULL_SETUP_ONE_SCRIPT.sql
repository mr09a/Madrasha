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
-- ============================================================================
-- ২. RLS Security Policies, Role Enforcement & Transactional RPC Functions
-- প্রতিষ্ঠান: আন নাহদা গ্লোবাল মডেল মাদ্রাসা
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Security Helper Functions (SECURITY DEFINER with locked search_path)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_for_class(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_classes tc
    JOIN public.profiles p ON p.id = tc.teacher_id
    WHERE tc.teacher_id = auth.uid()
      AND tc.class_id = p_class_id
      AND tc.organization_id = p.organization_id
      AND p.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_teacher_manage_class_students(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_classes tc
    JOIN public.profiles p ON p.id = tc.teacher_id
    WHERE tc.teacher_id = auth.uid()
      AND tc.class_id = p_class_id
      AND tc.can_manage_students = TRUE
      AND tc.organization_id = p.organization_id
      AND p.is_active = TRUE
  );
$$;

-- Prevent non-service-role users from spoofing role or organization_id in profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', TRUE) <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'অনুমতি নেই: ব্যবহারকারীর Role পরিবর্তন করা যাবে না।';
    END IF;
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'অনুমতি নেই: Organization ID পরিবর্তন করা যাবে না।';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_class_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_snapshots ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Drop & Recreate Policies Idempotently
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 1. organizations
CREATE POLICY org_select_own ON public.organizations
  FOR SELECT TO authenticated
  USING (id = public.current_user_org_id());

-- 2. profiles
CREATE POLICY profiles_select_same_org ON public.profiles
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND (id = auth.uid() OR public.is_admin())
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (id = auth.uid() OR public.is_admin())
  );

-- 3. school_settings (Read all org users, Write Admin only)
CREATE POLICY settings_select_org ON public.school_settings
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY settings_admin_all ON public.school_settings
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 4. school_classes
CREATE POLICY classes_select_org ON public.school_classes
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY classes_admin_write ON public.school_classes
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 5. subjects
CREATE POLICY subjects_select_org ON public.subjects
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY subjects_admin_write ON public.subjects
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 6. students
-- Teacher can view all students in org; can insert/update ONLY in assigned classes with permission; NEVER delete.
CREATE POLICY students_select_org ON public.students
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY students_insert_admin_or_assigned_teacher ON public.students
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (public.is_admin() OR public.can_teacher_manage_class_students(class_id))
  );

CREATE POLICY students_update_admin_or_assigned_teacher ON public.students
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND (public.is_admin() OR public.can_teacher_manage_class_students(class_id))
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (public.is_admin() OR public.can_teacher_manage_class_students(class_id))
  );

CREATE POLICY students_delete_admin_only ON public.students
  FOR DELETE TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin());

-- 7. teacher_classes
CREATE POLICY teacher_classes_select_org ON public.teacher_classes
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY teacher_classes_admin_write ON public.teacher_classes
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 8. exams
CREATE POLICY exams_select_org ON public.exams
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY exams_admin_write ON public.exams
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 9. exam_subjects
CREATE POLICY exam_subjects_select_org ON public.exam_subjects
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY exam_subjects_admin_write ON public.exam_subjects
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 10. marks
CREATE POLICY marks_select_org ON public.marks
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY marks_insert_policy ON public.marks
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.organization_id = public.current_user_org_id()
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
        AND status IN ('draft', 'submitted')
      )
    )
  );

CREATE POLICY marks_update_policy ON public.marks
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        status IN ('draft', 'submitted')
        AND EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.organization_id = public.current_user_org_id()
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
      )
    )
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        status IN ('draft', 'submitted')
        AND EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.organization_id = public.current_user_org_id()
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
      )
    )
  );

CREATE POLICY marks_delete_admin_only ON public.marks
  FOR DELETE TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin());

-- 11. exam_class_submissions
CREATE POLICY submissions_select_org ON public.exam_class_submissions
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY submissions_insert_teacher_or_admin ON public.exam_class_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        status IN ('draft', 'submitted')
        AND EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
      )
    )
  );

CREATE POLICY submissions_update_teacher_or_admin ON public.exam_class_submissions
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        status IN ('draft', 'submitted')
        AND EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
      )
    )
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (
      public.is_admin()
      OR (
        status IN ('draft', 'submitted')
        AND EXISTS (
          SELECT 1 FROM public.exams e
          WHERE e.id = exam_id
            AND e.result_status <> 'published'
            AND public.is_teacher_for_class(e.class_id)
        )
      )
    )
  );

-- 12. exam_results
CREATE POLICY exam_results_select_org ON public.exam_results
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY exam_results_admin_write ON public.exam_results
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 13. grade_rules
CREATE POLICY grade_rules_select_org ON public.grade_rules
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY grade_rules_admin_write ON public.grade_rules
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 14. promotion_rules
CREATE POLICY promotion_rules_select_org ON public.promotion_rules
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY promotion_rules_admin_write ON public.promotion_rules
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 15. promotion_history
CREATE POLICY promotion_history_select_org ON public.promotion_history
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id());

CREATE POLICY promotion_history_admin_write ON public.promotion_history
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- 16. audit_logs (Admin can read; authenticated inserts via RPC/App; NO ONE can update or delete!)
CREATE POLICY audit_logs_select_admin_only ON public.audit_logs
  FOR SELECT TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin());

CREATE POLICY audit_logs_insert_authenticated ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND user_id = auth.uid()
    AND user_role = public.current_user_role()
  );

-- 17. backup_snapshots
CREATE POLICY backup_snapshots_admin_all ON public.backup_snapshots
  FOR ALL TO authenticated
  USING (organization_id = public.current_user_org_id() AND public.is_admin())
  WITH CHECK (organization_id = public.current_user_org_id() AND public.is_admin());

-- ----------------------------------------------------------------------------
-- RPC 1: Write Audit Log Safely
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_action TEXT,
  p_table_name TEXT,
  p_record_id TEXT DEFAULT NULL,
  p_before_value JSONB DEFAULT NULL,
  p_after_value JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_role TEXT;
BEGIN
  v_org_id := public.current_user_org_id();
  v_role := public.current_user_role();
  IF v_org_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.audit_logs (
    organization_id, user_id, user_role, action, table_name, record_id, before_value, after_value
  ) VALUES (
    v_org_id, auth.uid(), v_role, p_action, p_table_name, p_record_id, p_before_value, p_after_value
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 2: Optimistic Concurrency Control Batch Marks Entry
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_marks_batch(
  p_exam_id UUID,
  p_subject_id UUID,
  p_entries JSONB,
  p_submit BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_role TEXT;
  v_exam RECORD;
  v_exam_subject RECORD;
  v_settings RECORD;
  v_item JSONB;
  v_student_id UUID;
  v_marks NUMERIC(6,2);
  v_absent BOOLEAN;
  v_expected_version INTEGER;
  v_existing RECORD;
  v_next_status TEXT;
  v_saved_count INTEGER := 0;
BEGIN
  v_org_id := public.current_user_org_id();
  v_role := public.current_user_role();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'অননুমোদিত ব্যবহারকারী।';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = p_exam_id AND organization_id = v_org_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'পরীক্ষা পাওয়া যায়নি।';
  END IF;

  IF v_role <> 'admin' THEN
    IF NOT public.is_teacher_for_class(v_exam.class_id) THEN
      RAISE EXCEPTION 'আপনি এই শ্রেণির নম্বর দেওয়ার জন্য অনুমোদিত নন।';
    END IF;
    IF v_exam.result_status = 'published' THEN
      RAISE EXCEPTION 'প্রকাশিত ফলাফলের নম্বর পরিবর্তন করা যাবে না।';
    END IF;
  END IF;

  SELECT * INTO v_exam_subject
  FROM public.exam_subjects
  WHERE exam_id = p_exam_id AND subject_id = p_subject_id AND organization_id = v_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'এই বিষয়টি নির্বাচিত পরীক্ষার অন্তর্ভুক্ত নয়।';
  END IF;

  SELECT * INTO v_settings
  FROM public.school_settings
  WHERE organization_id = v_org_id;

  v_next_status := CASE WHEN p_submit THEN 'submitted' ELSE 'draft' END;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_entries)
  LOOP
    v_student_id := (v_item->>'student_id')::UUID;
    v_absent := COALESCE((v_item->>'is_absent')::BOOLEAN, FALSE);
    v_marks := CASE WHEN v_absent THEN 0 ELSE COALESCE((v_item->>'marks_obtained')::NUMERIC(6,2), 0) END;
    v_expected_version := NULLIF(v_item->>'expected_version', '')::INTEGER;

    IF v_marks > v_exam_subject.full_marks THEN
      RAISE EXCEPTION 'প্রাপ্ত নম্বর (%) পূর্ণমান (%) অতিক্রম করতে পারবে না।', v_marks, v_exam_subject.full_marks;
    END IF;

    IF v_marks < 0 AND NOT COALESCE(v_settings.allow_negative_marks, FALSE) THEN
      RAISE EXCEPTION 'ঋণাত্মক নম্বর (%) অনুমোদিত নয়।', v_marks;
    END IF;

    SELECT * INTO v_existing
    FROM public.marks
    WHERE exam_id = p_exam_id AND student_id = v_student_id AND subject_id = p_subject_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_role <> 'admin' AND v_existing.status IN ('approved', 'locked') THEN
        RAISE EXCEPTION 'অনুমোদিত বা লক করা নম্বর শিক্ষক পরিবর্তন করতে পারবেন না।';
      END IF;

      IF v_expected_version IS NOT NULL AND v_existing.version <> v_expected_version THEN
        RAISE EXCEPTION 'CONCURRENCY_CONFLICT: অন্য একজন ব্যবহারকারী ইতিমধ্যে নম্বর পরিবর্তন করেছেন। অনুগ্রহ করে পৃষ্ঠা রিফ্রেশ করে পুনরায় চেষ্টা করুন।';
      END IF;

      UPDATE public.marks
      SET marks_obtained = v_marks,
          is_absent = v_absent,
          status = CASE
            WHEN v_role = 'admin' AND v_existing.status IN ('approved', 'locked') AND NOT p_submit THEN v_existing.status
            ELSE v_next_status
          END,
          entered_by = auth.uid()
      WHERE id = v_existing.id;
    ELSE
      INSERT INTO public.marks (
        organization_id, exam_id, student_id, subject_id,
        marks_obtained, is_absent, status, entered_by
      ) VALUES (
        v_org_id, p_exam_id, v_student_id, p_subject_id,
        v_marks, v_absent, v_next_status, auth.uid()
      );
    END IF;

    v_saved_count := v_saved_count + 1;
  END LOOP;

  INSERT INTO public.exam_class_submissions (
    organization_id, exam_id, subject_id, submitted_by, submitted_at, status
  ) VALUES (
    v_org_id, p_exam_id, p_subject_id,
    CASE WHEN p_submit THEN auth.uid() ELSE NULL END,
    CASE WHEN p_submit THEN NOW() ELSE NULL END,
    v_next_status
  )
  ON CONFLICT (exam_id, subject_id)
  DO UPDATE SET
    submitted_by = CASE WHEN p_submit THEN auth.uid() ELSE public.exam_class_submissions.submitted_by END,
    submitted_at = CASE WHEN p_submit THEN NOW() ELSE public.exam_class_submissions.submitted_at END,
    status = CASE
      WHEN v_role = 'admin' AND public.exam_class_submissions.status IN ('approved', 'locked') AND NOT p_submit
      THEN public.exam_class_submissions.status
      ELSE v_next_status
    END;

  PERFORM public.log_audit_event(
    CASE WHEN p_submit THEN 'MARKS_SUBMIT' ELSE 'MARKS_DRAFT_SAVE' END,
    'marks',
    p_exam_id::TEXT || ':' || p_subject_id::TEXT,
    NULL,
    jsonb_build_object('saved_count', v_saved_count, 'status', v_next_status)
  );

  RETURN jsonb_build_object('saved_count', v_saved_count, 'status', v_next_status);
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 3: Backend Result Calculation & Strict Missing-Marks Verification
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_exam_results(p_exam_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_exam RECORD;
  v_total_full NUMERIC(8,2);
  v_subject_count INTEGER;
  v_compulsory_count INTEGER;
  v_student RECORD;
  v_obtained NUMERIC(8,2);
  v_entered_compulsory INTEGER;
  v_failed_compulsory INTEGER;
  v_missing_count INTEGER;
  v_pct NUMERIC(5,2);
  v_avg NUMERIC(6,2);
  v_passed BOOLEAN;
  v_grade RECORD;
  v_processed INTEGER := 0;
  v_incomplete_students INTEGER := 0;
BEGIN
  v_org_id := public.current_user_org_id();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'শুধুমাত্র Admin ফলাফল প্রস্তুত করতে পারবেন।';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = p_exam_id AND organization_id = v_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'পরীক্ষা পাওয়া যায়নি।';
  END IF;

  SELECT
    COALESCE(SUM(full_marks), 0),
    COUNT(*),
    COUNT(*) FILTER (WHERE is_compulsory = TRUE)
  INTO v_total_full, v_subject_count, v_compulsory_count
  FROM public.exam_subjects
  WHERE exam_id = p_exam_id AND organization_id = v_org_id;

  IF v_subject_count = 0 OR v_total_full = 0 THEN
    RAISE EXCEPTION 'এই পরীক্ষায় কোনো বিষয় নির্ধারিত নেই।';
  END IF;

  FOR v_student IN (
    SELECT id
    FROM public.students
    WHERE organization_id = v_org_id
      AND class_id = v_exam.class_id
      AND academic_year = v_exam.academic_year
      AND is_active = TRUE
      AND deleted_at IS NULL
  ) LOOP
    SELECT
      COALESCE(SUM(m.marks_obtained), 0),
      COUNT(*) FILTER (WHERE es.is_compulsory = TRUE),
      COUNT(*) FILTER (WHERE es.is_compulsory = TRUE AND (m.is_absent = TRUE OR m.marks_obtained < es.pass_marks))
    INTO v_obtained, v_entered_compulsory, v_failed_compulsory
    FROM public.exam_subjects es
    LEFT JOIN public.marks m
      ON m.exam_id = es.exam_id
      AND m.subject_id = es.subject_id
      AND m.student_id = v_student.id
    WHERE es.exam_id = p_exam_id
      AND es.organization_id = v_org_id
      AND m.id IS NOT NULL;

    v_missing_count := GREATEST(v_compulsory_count - COALESCE(v_entered_compulsory, 0), 0);
    IF v_missing_count > 0 THEN
      v_incomplete_students := v_incomplete_students + 1;
    END IF;

    v_pct := ROUND((v_obtained / v_total_full) * 100.0, 2);
    v_avg := ROUND(v_obtained / GREATEST(v_subject_count, 1), 2);

    -- Cannot pass if any compulsory subject mark is missing OR below pass_marks
    v_passed := (v_missing_count = 0 AND COALESCE(v_failed_compulsory, 0) = 0);

    IF NOT v_passed THEN
      SELECT grade_letter, grade_point INTO v_grade
      FROM public.grade_rules
      WHERE organization_id = v_org_id AND grade_letter = 'F'
      LIMIT 1;
      IF NOT FOUND THEN
        v_grade := ROW('F', 0.00);
      END IF;
    ELSE
      SELECT grade_letter, grade_point INTO v_grade
      FROM public.grade_rules
      WHERE organization_id = v_org_id
        AND v_pct >= min_percentage
        AND v_pct <= max_percentage
      ORDER BY min_percentage DESC
      LIMIT 1;
      IF NOT FOUND THEN
        v_grade := ROW('D', 1.00);
      END IF;
    END IF;

    INSERT INTO public.exam_results (
      organization_id, exam_id, student_id, class_id, academic_year,
      total_full_marks, total_obtained, percentage, average_marks,
      grade_letter, grade_point, is_passed, missing_subjects_count,
      is_published, calculated_at
    ) VALUES (
      v_org_id, p_exam_id, v_student.id, v_exam.class_id, v_exam.academic_year,
      v_total_full, v_obtained, v_pct, v_avg,
      v_grade.grade_letter, COALESCE(v_grade.grade_point, 0.00), v_passed, v_missing_count,
      (v_exam.result_status = 'published'), NOW()
    )
    ON CONFLICT (exam_id, student_id)
    DO UPDATE SET
      total_full_marks = EXCLUDED.total_full_marks,
      total_obtained = EXCLUDED.total_obtained,
      percentage = EXCLUDED.percentage,
      average_marks = EXCLUDED.average_marks,
      grade_letter = EXCLUDED.grade_letter,
      grade_point = EXCLUDED.grade_point,
      is_passed = EXCLUDED.is_passed,
      missing_subjects_count = EXCLUDED.missing_subjects_count,
      calculated_at = NOW();

    v_processed := v_processed + 1;
  END LOOP;

  -- Compute Merit Position ONLY for passed & complete-marks students
  WITH ranked AS (
    SELECT
      id,
      DENSE_RANK() OVER (ORDER BY total_obtained DESC, percentage DESC) AS pos
    FROM public.exam_results
    WHERE exam_id = p_exam_id
      AND organization_id = v_org_id
      AND is_passed = TRUE
      AND missing_subjects_count = 0
  )
  UPDATE public.exam_results er
  SET merit_position = r.pos
  FROM ranked r
  WHERE er.id = r.id;

  UPDATE public.exam_results
  SET merit_position = NULL
  WHERE exam_id = p_exam_id
    AND organization_id = v_org_id
    AND (is_passed = FALSE OR missing_subjects_count > 0);

  PERFORM public.log_audit_event(
    'RESULT_CALCULATE',
    'exam_results',
    p_exam_id::TEXT,
    NULL,
    jsonb_build_object('processed', v_processed, 'incomplete_students', v_incomplete_students)
  );

  RETURN jsonb_build_object(
    'processed', v_processed,
    'incomplete_students', v_incomplete_students
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 4: Execute Annual Promotion (Strictly Annual Exam Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_annual_promotion(
  p_annual_exam_id UUID,
  p_target_academic_year TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_exam RECORD;
  v_rule RECORD;
  v_res RECORD;
  v_next_roll INTEGER;
  v_promoted INTEGER := 0;
  v_retained INTEGER := 0;
  v_graduated INTEGER := 0;
  v_status TEXT;
  v_to_class UUID;
BEGIN
  v_org_id := public.current_user_org_id();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'শুধুমাত্র Admin Promotion কার্যকর করতে পারবেন।';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE id = p_annual_exam_id AND organization_id = v_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'বার্ষিক পরীক্ষা পাওয়া যায়নি।';
  END IF;

  IF v_exam.exam_type <> 'annual' THEN
    RAISE EXCEPTION 'শুধুমাত্র বার্ষিক পরীক্ষার ফলাফল থেকে Promotion করা যাবে।';
  END IF;

  IF v_exam.result_status <> 'published' THEN
    RAISE EXCEPTION 'Promotion করার আগে বার্ষিক পরীক্ষার ফলাফল Publish করতে হবে।';
  END IF;

  SELECT * INTO v_rule
  FROM public.promotion_rules
  WHERE organization_id = v_org_id AND from_class_id = v_exam.class_id;

  SELECT COALESCE(MAX(roll_number), 0) INTO v_next_roll
  FROM public.students
  WHERE organization_id = v_org_id
    AND class_id = COALESCE(v_rule.next_class_id, v_exam.class_id)
    AND academic_year = p_target_academic_year
    AND is_active = TRUE
    AND deleted_at IS NULL;

  FOR v_res IN (
    SELECT er.*, s.roll_number AS old_roll
    FROM public.exam_results er
    JOIN public.students s ON s.id = er.student_id
    WHERE er.exam_id = p_annual_exam_id
      AND er.organization_id = v_org_id
    ORDER BY er.merit_position ASC NULLS LAST, s.roll_number ASC
  ) LOOP
    IF EXISTS (
      SELECT 1 FROM public.promotion_history ph
      WHERE ph.annual_exam_id = p_annual_exam_id
        AND ph.student_id = v_res.student_id
        AND ph.result_status <> 'reverted'
    ) THEN
      CONTINUE;
    END IF;

    IF v_res.is_passed THEN
      IF v_rule.next_class_id IS NOT NULL THEN
        v_status := 'promoted';
        v_to_class := v_rule.next_class_id;
        v_next_roll := v_next_roll + 1;
        UPDATE public.students
        SET class_id = v_to_class,
            academic_year = p_target_academic_year,
            roll_number = v_next_roll
        WHERE id = v_res.student_id;
        v_promoted := v_promoted + 1;
      ELSE
        v_status := 'graduated';
        v_to_class := NULL;
        UPDATE public.students
        SET is_active = FALSE
        WHERE id = v_res.student_id;
        v_graduated := v_graduated + 1;
      END IF;
    ELSE
      v_status := 'retained';
      v_to_class := v_exam.class_id;
      UPDATE public.students
      SET academic_year = p_target_academic_year
      WHERE id = v_res.student_id;
      v_retained := v_retained + 1;
    END IF;

    INSERT INTO public.promotion_history (
      organization_id, student_id, from_class_id, to_class_id,
      from_academic_year, to_academic_year, annual_exam_id,
      result_status, approved_by, notes
    ) VALUES (
      v_org_id, v_res.student_id, v_exam.class_id, v_to_class,
      v_exam.academic_year, p_target_academic_year, p_annual_exam_id,
      v_status, auth.uid(),
      'পুরোনো রোল: ' || v_res.old_roll::TEXT
    )
    ON CONFLICT (annual_exam_id, student_id)
    DO UPDATE SET
      to_class_id = EXCLUDED.to_class_id,
      to_academic_year = EXCLUDED.to_academic_year,
      result_status = EXCLUDED.result_status,
      approved_by = auth.uid(),
      promoted_at = NOW(),
      reverted_at = NULL,
      reverted_by = NULL;
  END LOOP;

  PERFORM public.log_audit_event(
    'PROMOTION_EXECUTE',
    'promotion_history',
    p_annual_exam_id::TEXT,
    NULL,
    jsonb_build_object('promoted', v_promoted, 'retained', v_retained, 'graduated', v_graduated, 'target_year', p_target_academic_year)
  );

  RETURN jsonb_build_object(
    'promoted', v_promoted,
    'retained', v_retained,
    'graduated', v_graduated
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 5: Promotion Recovery / Revert
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revert_promotion_batch(p_annual_exam_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_ph RECORD;
  v_reverted INTEGER := 0;
BEGIN
  v_org_id := public.current_user_org_id();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'শুধুমাত্র Admin Promotion Revert করতে পারবেন।';
  END IF;

  FOR v_ph IN (
    SELECT *
    FROM public.promotion_history
    WHERE annual_exam_id = p_annual_exam_id
      AND organization_id = v_org_id
      AND result_status <> 'reverted'
  ) LOOP
    UPDATE public.students
    SET class_id = v_ph.from_class_id,
        academic_year = v_ph.from_academic_year,
        is_active = TRUE
    WHERE id = v_ph.student_id;

    UPDATE public.promotion_history
    SET result_status = 'reverted',
        reverted_at = NOW(),
        reverted_by = auth.uid()
    WHERE id = v_ph.id;

    v_reverted := v_reverted + 1;
  END LOOP;

  PERFORM public.log_audit_event(
    'PROMOTION_REVERT',
    'promotion_history',
    p_annual_exam_id::TEXT,
    NULL,
    jsonb_build_object('reverted', v_reverted)
  );

  RETURN jsonb_build_object('reverted', v_reverted);
END;
$$;
