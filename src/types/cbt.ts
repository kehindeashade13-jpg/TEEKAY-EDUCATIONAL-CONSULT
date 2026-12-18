export type AcademicLevel = '100L' | '200L' | '300L' | '400L' | '500L';

export const ACADEMIC_LEVELS: AcademicLevel[] = ['100L', '200L', '300L', '400L', '500L'];

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type UserRole = 'admin' | 'student' | 'none';

export type ExamStatus = 'in_progress' | 'submitted' | 'auto_submitted';

export type AutoSubmitReason = 'time_expired' | 'course_time_expired' | 'violations' | 'admin' | null;

export type ViolationEventType =
  | 'tab_switch'
  | 'window_blur'
  | 'window_minimize'
  | 'fullscreen_exit'
  | 'page_reload'
  | 'page_close'
  | 'offline_disconnect'
  | 'copy_attempt'
  | 'back_navigation';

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
  max_violations: number;
  use_course_timers: boolean;
  global_start_at: string | null;
  global_end_at: string | null;
  updated_at?: string;
}

export interface Course {
  id: string;
  course_number: number;
  level: AcademicLevel;
  code: string;
  name: string;
  description: string;
  duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
}

export interface ExamRecord {
  id: string;
  title: string;
  level: AcademicLevel;
  is_sitting: boolean;
  monitor_tab_switching: boolean;
  max_violations: number | null;
  use_course_timers: boolean;
  total_duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ExamCourseLink {
  id: string;
  exam_id: string;
  course_id: string;
  duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  sort_order: number;
}

export interface ExamSessionRecord {
  id: string;
  student_id: string;
  exam_id: string | null;
  course_id: string | null;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  status: ExamStatus;
  auto_submit_reason: 'time_expired' | 'violations' | 'admin' | null;
  active_course_id: string | null;
  violation_count: number;
  max_violations_snapshot: number | null;
  last_seen_at: string;
  created_at?: string;
  updated_at?: string;
}

export interface ExamViolationRecord {
  id: string;
  exam_id: string | null;
  session_id: string | null;
  student_id: string;
  attempt_id: string | null;
  course_id: string | null;
  event_type: ViolationEventType;
  description: string;
  counts_as_violation: boolean;
  occurred_at: string;
  returned_at: string | null;
  duration_away_seconds: number | null;
  created_at?: string;
}

export interface StudentExamCourseItem extends Course {
  exam_course_id: string;
  sort_order: number;
  question_count: number;
  session: ExamSessionRecord | null;
  attempt: {
    id: string;
    status: ExamStatus;
    started_at: string;
    expires_at: string;
    submitted_at: string | null;
    elapsed_seconds?: number;
    auto_submit_reason?: AutoSubmitReason;
  } | null;
}

export interface StudentExamItem extends ExamRecord {
  session: ExamSessionRecord | null;
  courses: StudentExamCourseItem[];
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

export interface SittingCoursePayload {
  attempt_id: string;
  course_id: string;
  course_number: number;
  code: string;
  name: string;
  duration_minutes: number;
  status: ExamStatus;
  auto_submit_reason: AutoSubmitReason;
  elapsed_seconds: number;
  active_started_at: string | null;
  remaining_course_seconds: number;
  questions: ExamQuestionItem[];
  answers: Array<{
    question_id: string;
    selected_option: OptionKey | null;
    is_flagged: boolean;
  }>;
}

export interface SittingSessionActivePayload {
  completed: false;
  is_resumed: boolean;
  exam_id: string;
  exam_title: string;
  is_sitting: boolean;
  monitor_tab_switching: boolean;
  session_id: string;
  status: 'in_progress';
  auto_submit_reason: null;
  started_at: string;
  expires_at: string;
  server_now: string;
  active_course_id: string;
  violation_count: number;
  max_violations: number | null;
  use_course_timers: boolean;
  courses: SittingCoursePayload[];
}

export interface SittingSessionCompletedPayload {
  completed: true;
  exam_id?: string;
  exam_title?: string;
  is_sitting?: boolean;
  session_id: string;
  status: 'submitted' | 'auto_submitted';
  auto_submit_reason: 'time_expired' | 'violations' | 'admin' | null;
  submitted_at: string | null;
  violation_count: number;
  max_violations: number | null;
}

export type SittingSessionPayload = SittingSessionActivePayload | SittingSessionCompletedPayload;

export interface RecordViolationResponse {
  ignored?: boolean;
  deduplicated?: boolean;
  violation_id?: string | null;
  violation_count: number;
  max_violations: number | null;
  counts_as_violation?: boolean;
  auto_submitted: boolean;
  status: ExamStatus;
  auto_submit_reason: 'time_expired' | 'violations' | 'admin' | null;
  duration_away_seconds?: number | null;
}

export interface ExamAttempt {
  id: string;
  session_id?: string | null;
  exam_id?: string | null;
  student_id: string;
  course_id: string;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  status: ExamStatus;
  auto_submit_reason?: AutoSubmitReason;
  elapsed_seconds?: number;
  active_started_at?: string | null;
  tab_switch_count: number;
}

export interface ExamResultRow {
  id: string;
  attempt_id: string;
  exam_id?: string | null;
  student_id: string;
  course_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  is_published: boolean;
  published_at: string | null;
  graded_at: string;
}
