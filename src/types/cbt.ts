export type AcademicLevel = '100L' | '200L' | '300L' | '400L' | '500L';

export const ACADEMIC_LEVELS: AcademicLevel[] = ['100L', '200L', '300L', '400L', '500L'];

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type UserRole = 'admin' | 'student' | 'none';

export interface AdminProfile {
  user_id: string;
  email: string;
  full_name: string;
}

export interface StudentProfile {
  id: string;
  user_id: string;
  full_name: string;
  level: AcademicLevel;
  matric_number: string;
  email: string;
  whole_exam_started_at?: string | null;
  whole_exam_expires_at?: string | null;
  results_published: boolean;
  created_at?: string;
}

export interface ExamSettings {
  id: number;
  title: string;
  timing_mode: 'per_course' | 'whole_exam';
  whole_exam_duration_minutes: number;
  global_start_at: string | null;
  global_end_at: string | null;
  updated_at?: string;
}

export interface Course {
  id: string;
  course_number: number;
  code: string;
  name: string;
  description: string;
  duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
}

export interface StudentCourseSummary extends Course {
  question_count: number;
  attempt: {
    id: string;
    status: 'in_progress' | 'submitted' | 'auto_submitted';
    started_at: string;
    expires_at: string;
    submitted_at: string | null;
  } | null;
}

export interface Question {
  id: string;
  course_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: OptionKey;
  created_at?: string;
}

export interface ParsedQuestionDraft {
  tempId: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: OptionKey;
}

export interface ExamQuestionOption {
  key: OptionKey;
  text: string;
}

export interface ExamQuestionItem {
  id: string;
  index: number;
  question_text: string;
  options: ExamQuestionOption[];
}

export interface ExamSessionPayload {
  attempt_id: string;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  started_at: string;
  expires_at: string;
  server_now: string;
  tab_switch_count: number;
  course: {
    id: string;
    course_number: number;
    code: string;
    name: string;
    duration_minutes: number;
  };
  questions: ExamQuestionItem[];
  answers: Array<{
    question_id: string;
    selected_option: OptionKey | null;
    is_flagged: boolean;
  }>;
}

export interface ExamAttempt {
  id: string;
  student_id: string;
  course_id: string;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  tab_switch_count: number;
}

export interface ExamResultRow {
  id: string;
  attempt_id: string;
  student_id: string;
  course_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  is_published: boolean;
  published_at: string | null;
  graded_at: string;
}
