export type UserRole = 'admin' | 'teacher';

export interface Profile {
  id: string;
  organization_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolSettings {
  id: string;
  organization_id: string;
  institution_name: string;
  institution_name_en: string | null;
  logo_url: string | null;
  address: string;
  phone: string;
  email: string | null;
  website: string | null;
  current_academic_year: string;
  principal_name: string;
  gpa_enabled: boolean;
  allow_negative_marks: boolean;
  currency_symbol: string;
  timezone: string;
  date_format: string;
  created_at: string;
  updated_at: string;
}

export interface SchoolClass {
  id: string;
  organization_id: string;
  name: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  organization_id: string;
  class_id: string;
  name: string;
  code: string | null;
  full_marks: number;
  pass_marks: number;
  is_compulsory: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export type Gender = 'male' | 'female' | 'other';

export interface Student {
  id: string;
  organization_id: string;
  student_code: string;
  name_bn: string;
  name_en: string | null;
  father_name: string;
  mother_name: string;
  date_of_birth: string | null;
  gender: Gender;
  class_id: string;
  roll_number: number;
  academic_year: string;
  mobile: string;
  address: string | null;
  admission_date: string;
  previous_institution: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relation: string | null;
  photo_url: string | null;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeacherClass {
  id: string;
  organization_id: string;
  teacher_id: string;
  class_id: string;
  can_manage_students: boolean;
  created_at: string;
  updated_at: string;
}

export type ExamType = 'weekly' | 'first_term' | 'second_term' | 'annual' | 'other';
export type ExamStatus = 'draft' | 'ongoing' | 'completed' | 'inactive';
export type ResultPublicationStatus = 'unpublished' | 'pending_approval' | 'published';

export interface Exam {
  id: string;
  organization_id: string;
  name: string;
  exam_type: ExamType;
  academic_year: string;
  class_id: string;
  exam_date: string;
  status: ExamStatus;
  result_status: ResultPublicationStatus;
  published_at: string | null;
  published_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExamSubject {
  id: string;
  organization_id: string;
  exam_id: string;
  subject_id: string;
  full_marks: number;
  pass_marks: number;
  is_compulsory: boolean;
  created_at: string;
  updated_at: string;
}

export type MarkStatus = 'draft' | 'submitted' | 'approved' | 'locked';

export interface Mark {
  id: string;
  organization_id: string;
  exam_id: string;
  student_id: string;
  subject_id: string;
  marks_obtained: number;
  is_absent: boolean;
  status: MarkStatus;
  version: number;
  entered_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExamClassSubmission {
  id: string;
  organization_id: string;
  exam_id: string;
  subject_id: string;
  submitted_by: string | null;
  submitted_at: string | null;
  status: MarkStatus;
  approved_by: string | null;
  approved_at: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExamResult {
  id: string;
  organization_id: string;
  exam_id: string;
  student_id: string;
  class_id: string;
  academic_year: string;
  total_full_marks: number;
  total_obtained: number;
  percentage: number;
  average_marks: number;
  grade_letter: string;
  grade_point: number | null;
  is_passed: boolean;
  merit_position: number | null;
  missing_subjects_count: number;
  is_published: boolean;
  calculated_at: string;
  created_at: string;
  updated_at: string;
}

export interface GradeRule {
  id: string;
  organization_id: string;
  min_percentage: number;
  max_percentage: number;
  grade_letter: string;
  grade_point: number | null;
  remarks: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface PromotionRule {
  id: string;
  organization_id: string;
  from_class_id: string;
  next_class_id: string | null;
  graduation_label: string | null;
  min_pass_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface PromotionHistory {
  id: string;
  organization_id: string;
  student_id: string;
  from_class_id: string;
  to_class_id: string | null;
  from_academic_year: string;
  to_academic_year: string;
  annual_exam_id: string;
  result_status: 'promoted' | 'retained' | 'graduated' | 'reverted';
  promoted_at: string;
  approved_by: string | null;
  reverted_at: string | null;
  reverted_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  organization_id: string;
  user_id: string | null;
  user_role: string;
  action: string;
  table_name: string;
  record_id: string | null;
  before_value: Record<string, unknown> | null;
  after_value: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface BackupSnapshot {
  id: string;
  organization_id: string;
  created_by: string | null;
  backup_type: 'full_json' | 'students_csv' | 'results_csv' | 'restore';
  record_counts: Record<string, number>;
  checksum: string | null;
  status: 'verified' | 'failed';
  created_at: string;
}
