-- ============================================================================
-- TEEKAY EDUCATIONAL CONSULT - Computer-Based Test (CBT) Supabase Schema & RLS
-- ============================================================================
-- Run this entire script in your Supabase Dashboard -> SQL Editor.
-- After running, create your first Admin user in Authentication -> Users,
-- then insert their user_id and email into public.admins (see bottom of file).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT 'Administrator',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  level text NOT NULL CHECK (level IN ('100L', '200L', '300L', '400L', '500L')),
  matric_number text NOT NULL,
  email text NOT NULL,
  whole_exam_started_at timestamptz,
  whole_exam_expires_at timestamptz,
  results_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT students_gmail_only CHECK (lower(trim(email)) ~ '^[a-z0-9._%+-]+@gmail\.com$')
);

CREATE UNIQUE INDEX IF NOT EXISTS students_matric_unique_idx
  ON public.students (upper(trim(matric_number)));

CREATE UNIQUE INDEX IF NOT EXISTS students_email_unique_idx
  ON public.students (lower(trim(email)));

CREATE TABLE IF NOT EXISTS public.exam_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title text NOT NULL DEFAULT 'TEEKAY EDUCATIONAL CONSULT CBT',
  timing_mode text NOT NULL DEFAULT 'whole_exam' CHECK (timing_mode IN ('per_course', 'whole_exam')),
  whole_exam_duration_minutes int NOT NULL DEFAULT 90 CHECK (whole_exam_duration_minutes > 0),
  max_violations int NOT NULL DEFAULT 3 CHECK (max_violations >= 1),
  use_course_timers boolean NOT NULL DEFAULT false,
  global_start_at timestamptz,
  global_end_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_number int NOT NULL UNIQUE CHECK (course_number BETWEEN 1 AND 4),
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  duration_minutes int NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  start_at timestamptz,
  end_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  option_a text NOT NULL,
  option_b text NOT NULL,
  option_c text NOT NULL,
  option_d text NOT NULL,
  correct_option text NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS questions_course_id_idx ON public.questions (course_id);

CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'auto_submitted')),
  question_order jsonb NOT NULL DEFAULT '[]'::jsonb,
  option_orders jsonb NOT NULL DEFAULT '{}'::jsonb,
  tab_switch_count int NOT NULL DEFAULT 0,
  UNIQUE (student_id, course_id)
);

CREATE INDEX IF NOT EXISTS exam_attempts_student_idx ON public.exam_attempts (student_id);

CREATE TABLE IF NOT EXISTS public.exam_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_option text CHECK (selected_option IN ('A', 'B', 'C', 'D')),
  is_flagged boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS exam_answers_attempt_idx ON public.exam_answers (attempt_id);

CREATE TABLE IF NOT EXISTS public.exam_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  score int NOT NULL DEFAULT 0,
  total_questions int NOT NULL DEFAULT 0,
  percentage numeric(5,2) NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  graded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);

-- ----------------------------------------------------------------------------
-- 2. SEED INITIAL SETTINGS & EXACTLY 4 COURSES
-- ----------------------------------------------------------------------------

INSERT INTO public.exam_settings (id, title, timing_mode, whole_exam_duration_minutes, max_violations, use_course_timers)
VALUES (1, 'TEEKAY EDUCATIONAL CONSULT CBT', 'whole_exam', 90, 3, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.courses (course_number, code, name, description, duration_minutes, is_active)
VALUES
  (1, 'BIO 101', 'General Biology', 'Cell biology, genetics, ecology, and foundational life sciences.', 30, true),
  (2, 'MTH 101', 'General Mathematics', 'Algebra, trigonometry, calculus, and quantitative problem solving.', 30, true),
  (3, 'PHY 101', 'General Physics', 'Mechanics, heat, optics, waves, and foundational physical principles.', 30, true),
  (4, 'CHM 101', 'General Chemistry', 'Atomic structure, stoichiometry, chemical bonding, and reactions.', 30, true)
ON CONFLICT (course_number) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. SECURITY HELPER FUNCTIONS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins WHERE user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.students WHERE user_id = auth.uid() LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

-- ADMINS
DROP POLICY IF EXISTS "Admins can read own record" ON public.admins;
CREATE POLICY "Admins can read own record"
  ON public.admins FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- STUDENTS
DROP POLICY IF EXISTS "Students read self or admin reads all" ON public.students;
CREATE POLICY "Students read self or admin reads all"
  ON public.students FOR SELECT
  TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Only admins can update students" ON public.students;
CREATE POLICY "Only admins can update students"
  ON public.students FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Only admins can delete students" ON public.students;
CREATE POLICY "Only admins can delete students"
  ON public.students FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- EXAM SETTINGS
DROP POLICY IF EXISTS "Authenticated users read exam settings" ON public.exam_settings;
CREATE POLICY "Authenticated users read exam settings"
  ON public.exam_settings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Only admins update exam settings" ON public.exam_settings;
CREATE POLICY "Only admins update exam settings"
  ON public.exam_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- COURSES (Exactly 4 courses - updates by admin only, no insert/delete)
DROP POLICY IF EXISTS "Authenticated users read courses" ON public.courses;
CREATE POLICY "Authenticated users read courses"
  ON public.courses FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Only admins update courses" ON public.courses;
CREATE POLICY "Only admins update courses"
  ON public.courses FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- QUESTIONS (STRICTLY ADMIN-ONLY SELECT so students can NEVER fetch correct_option!)
DROP POLICY IF EXISTS "Only admins access questions" ON public.questions;
CREATE POLICY "Only admins access questions"
  ON public.questions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EXAM ATTEMPTS (No score column exists here; mutations happen via RPC)
DROP POLICY IF EXISTS "Students read own attempts or admin reads all" ON public.exam_attempts;
CREATE POLICY "Students read own attempts or admin reads all"
  ON public.exam_attempts FOR SELECT
  TO authenticated
  USING (public.is_admin() OR student_id = public.current_student_id());

DROP POLICY IF EXISTS "Only admins mutate attempts directly" ON public.exam_attempts;
CREATE POLICY "Only admins mutate attempts directly"
  ON public.exam_attempts FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EXAM ANSWERS
DROP POLICY IF EXISTS "Students read own answers or admin reads all" ON public.exam_answers;
CREATE POLICY "Students read own answers or admin reads all"
  ON public.exam_answers FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = attempt_id AND a.student_id = public.current_student_id()
    )
  );

DROP POLICY IF EXISTS "Only admins mutate answers directly" ON public.exam_answers;
CREATE POLICY "Only admins mutate answers directly"
  ON public.exam_answers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EXAM RESULTS (Students can ONLY read rows when is_published = true)
DROP POLICY IF EXISTS "Students read own published results or admin reads all" ON public.exam_results;
CREATE POLICY "Students read own published results or admin reads all"
  ON public.exam_results FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR (student_id = public.current_student_id() AND is_published = true)
  );

DROP POLICY IF EXISTS "Only admins mutate results directly" ON public.exam_results;
CREATE POLICY "Only admins mutate results directly"
  ON public.exam_results FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. STUDENT SIGN-UP TRIGGER (Prevents admin sign-up & enforces student fields)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_full_name text;
  v_level text;
  v_matric text;
  v_email text;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'student');

  -- Never auto-provision admins from public auth signup
  IF v_role <> 'student' THEN
    RETURN NEW;
  END IF;

  v_full_name := trim(COALESCE(NEW.raw_user_meta_data->>'full_name', ''));
  v_level := trim(COALESCE(NEW.raw_user_meta_data->>'level', ''));
  v_matric := upper(trim(COALESCE(NEW.raw_user_meta_data->>'matric_number', '')));
  v_email := lower(trim(COALESCE(NEW.email, '')));

  -- Only insert if student metadata was provided
  IF v_full_name <> '' AND v_level IN ('100L', '200L', '300L', '400L', '500L') AND v_matric <> '' THEN
    INSERT INTO public.students (user_id, full_name, level, matric_number, email)
    VALUES (NEW.id, v_full_name, v_level, v_matric, v_email);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 6. RPC FUNCTIONS (Server-side time checks, randomization, & grading)
-- ----------------------------------------------------------------------------

-- Check uniqueness of Gmail & Matric before signup without leaking student PII
CREATE OR REPLACE FUNCTION public.check_student_registration_available(
  p_email text,
  p_matric text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email_exists boolean;
  v_matric_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.students WHERE lower(trim(email)) = lower(trim(p_email))
    UNION ALL
    SELECT 1 FROM public.admins WHERE lower(trim(email)) = lower(trim(p_email))
  ) INTO v_email_exists;

  SELECT EXISTS (
    SELECT 1 FROM public.students WHERE upper(trim(matric_number)) = upper(trim(p_matric))
  ) INTO v_matric_exists;

  RETURN jsonb_build_object(
    'email_exists', v_email_exists,
    'matric_exists', v_matric_exists
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_student_registration_available(text, text) TO anon, authenticated;

-- Get authenticated user's role & profile
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin public.admins%ROWTYPE;
  v_student public.students%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('role', 'none');
  END IF;

  SELECT * INTO v_admin FROM public.admins WHERE user_id = auth.uid() LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'role', 'admin',
      'admin', jsonb_build_object(
        'user_id', v_admin.user_id,
        'email', v_admin.email,
        'full_name', v_admin.full_name
      )
    );
  END IF;

  SELECT * INTO v_student FROM public.students WHERE user_id = auth.uid() LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'role', 'student',
      'student', jsonb_build_object(
        'id', v_student.id,
        'user_id', v_student.user_id,
        'full_name', v_student.full_name,
        'level', v_student.level,
        'matric_number', v_student.matric_number,
        'email', v_student.email,
        'whole_exam_started_at', v_student.whole_exam_started_at,
        'whole_exam_expires_at', v_student.whole_exam_expires_at,
        'results_published', v_student.results_published
      )
    );
  END IF;

  RETURN jsonb_build_object('role', 'none');
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- Internal server-side grading function (NEVER exposed directly to client RPC)
CREATE OR REPLACE FUNCTION public.grade_attempt_internal(
  p_attempt_id uuid,
  p_is_auto boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_student_published boolean;
  v_score int;
  v_total int;
  v_pct numeric(5,2);
  v_status text;
BEGIN
  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN v_attempt.status;
  END IF;

  v_status := CASE WHEN p_is_auto THEN 'auto_submitted' ELSE 'submitted' END;

  SELECT count(*)::int INTO v_total
  FROM public.questions
  WHERE course_id = v_attempt.course_id;

  SELECT count(*)::int INTO v_score
  FROM public.exam_answers ea
  JOIN public.questions q ON q.id = ea.question_id
  WHERE ea.attempt_id = p_attempt_id
    AND q.course_id = v_attempt.course_id
    AND ea.selected_option = q.correct_option;

  IF v_total > 0 THEN
    v_pct := round((v_score::numeric / v_total::numeric) * 100, 2);
  ELSE
    v_pct := 0;
  END IF;

  UPDATE public.exam_attempts
  SET status = v_status,
      submitted_at = COALESCE(submitted_at, now())
  WHERE id = p_attempt_id;

  SELECT results_published INTO v_student_published
  FROM public.students
  WHERE id = v_attempt.student_id;

  INSERT INTO public.exam_results (
    attempt_id, student_id, course_id, score, total_questions, percentage, is_published, graded_at
  )
  VALUES (
    p_attempt_id, v_attempt.student_id, v_attempt.course_id, v_score, v_total, v_pct, COALESCE(v_student_published, false), now()
  )
  ON CONFLICT (attempt_id) DO UPDATE
  SET score = EXCLUDED.score,
      total_questions = EXCLUDED.total_questions,
      percentage = EXCLUDED.percentage,
      graded_at = now();

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.grade_attempt_internal(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- Auto-submit any expired in-progress attempts for the current student
CREATE OR REPLACE FUNCTION public.auto_submit_expired_attempts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_rec record;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RETURN;
  END IF;

  FOR v_rec IN
    SELECT id FROM public.exam_attempts
    WHERE student_id = v_student_id
      AND status = 'in_progress'
      AND now() >= expires_at
  LOOP
    PERFORM public.grade_attempt_internal(v_rec.id, true);
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.auto_submit_expired_attempts() TO authenticated;

-- Student dashboard summary (courses, question counts, attempt status — NO scores or answers)
CREATE OR REPLACE FUNCTION public.get_student_courses_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student public.students%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_courses jsonb;
BEGIN
  SELECT * INTO v_student FROM public.students WHERE user_id = auth.uid() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found';
  END IF;

  PERFORM public.auto_submit_expired_attempts();

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'course_number', c.course_number,
      'code', c.code,
      'name', c.name,
      'description', c.description,
      'duration_minutes', c.duration_minutes,
      'start_at', c.start_at,
      'end_at', c.end_at,
      'is_active', c.is_active,
      'question_count', (SELECT count(*)::int FROM public.questions q WHERE q.course_id = c.id),
      'attempt', (
        SELECT jsonb_build_object(
          'id', a.id,
          'status', a.status,
          'started_at', a.started_at,
          'expires_at', a.expires_at,
          'submitted_at', a.submitted_at
        )
        FROM public.exam_attempts a
        WHERE a.student_id = v_student.id AND a.course_id = c.id
        LIMIT 1
      )
    )
    ORDER BY c.course_number
  ) INTO v_courses
  FROM public.courses c;

  RETURN jsonb_build_object(
    'server_now', now(),
    'settings', to_jsonb(v_settings),
    'whole_exam_expires_at', v_student.whole_exam_expires_at,
    'results_published', v_student.results_published,
    'courses', COALESCE(v_courses, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_courses_summary() TO authenticated;

-- Start or resume an exam attempt (randomizes questions & options per student, never returns correct_option)
CREATE OR REPLACE FUNCTION public.start_or_resume_exam(p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student public.students%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_attempt public.exam_attempts%ROWTYPE;
  v_q_count int;
  v_q_order jsonb := '[]'::jsonb;
  v_opt_orders jsonb := '{}'::jsonb;
  v_q_rec record;
  v_shuffled_opts jsonb;
  v_expires_at timestamptz;
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_questions_payload jsonb := '[]'::jsonb;
  v_answers_payload jsonb := '[]'::jsonb;
  v_opt_key text;
  v_mapped_opts jsonb;
BEGIN
  SELECT * INTO v_student FROM public.students WHERE user_id = auth.uid() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only registered students can take exams.';
  END IF;

  PERFORM public.auto_submit_expired_attempts();

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;
  SELECT * INTO v_course FROM public.courses WHERE id = p_course_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found.';
  END IF;

  IF NOT v_course.is_active THEN
    RAISE EXCEPTION 'This course exam is currently inactive.';
  END IF;

  SELECT count(*)::int INTO v_q_count FROM public.questions WHERE course_id = p_course_id;
  IF v_q_count = 0 THEN
    RAISE EXCEPTION 'No questions have been added to this course yet.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE student_id = v_student.id AND course_id = p_course_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.status <> 'in_progress' THEN
      RAISE EXCEPTION 'You have already submitted this course exam. Only one attempt is allowed.';
    END IF;

    IF now() >= v_attempt.expires_at THEN
      PERFORM public.grade_attempt_internal(v_attempt.id, true);
      RAISE EXCEPTION 'Exam time has elapsed. Your exam has been automatically submitted.';
    END IF;
  ELSE
    -- Validate exam window using server clock
    IF v_settings.timing_mode = 'whole_exam' THEN
      v_window_start := v_settings.global_start_at;
      v_window_end := v_settings.global_end_at;
    ELSE
      v_window_start := COALESCE(v_course.start_at, v_settings.global_start_at);
      v_window_end := COALESCE(v_course.end_at, v_settings.global_end_at);
    END IF;

    IF v_window_start IS NOT NULL AND now() < v_window_start THEN
      RAISE EXCEPTION 'This examination window has not opened yet.';
    END IF;

    IF v_window_end IS NOT NULL AND now() >= v_window_end THEN
      RAISE EXCEPTION 'This examination window has closed.';
    END IF;

    -- Compute server-side expiry
    IF v_settings.timing_mode = 'whole_exam' THEN
      IF v_student.whole_exam_expires_at IS NULL THEN
        v_expires_at := now() + make_interval(mins => v_settings.whole_exam_duration_minutes);
        IF v_window_end IS NOT NULL AND v_window_end < v_expires_at THEN
          v_expires_at := v_window_end;
        END IF;
        UPDATE public.students
        SET whole_exam_started_at = now(),
            whole_exam_expires_at = v_expires_at
        WHERE id = v_student.id;
      ELSE
        v_expires_at := v_student.whole_exam_expires_at;
        IF now() >= v_expires_at THEN
          RAISE EXCEPTION 'Your overall exam time has expired.';
        END IF;
      END IF;
    ELSE
      v_expires_at := now() + make_interval(mins => v_course.duration_minutes);
      IF v_window_end IS NOT NULL AND v_window_end < v_expires_at THEN
        v_expires_at := v_window_end;
      END IF;
    END IF;

    -- Build randomized question order and randomized option order per question
    FOR v_q_rec IN
      SELECT id FROM public.questions WHERE course_id = p_course_id ORDER BY gen_random_uuid()
    LOOP
      v_q_order := v_q_order || to_jsonb(v_q_rec.id::text);

      SELECT jsonb_agg(opt ORDER BY gen_random_uuid())
      INTO v_shuffled_opts
      FROM unnest(ARRAY['A', 'B', 'C', 'D']) AS opt;

      v_opt_orders := jsonb_set(v_opt_orders, ARRAY[v_q_rec.id::text], v_shuffled_opts);
    END LOOP;

    INSERT INTO public.exam_attempts (
      student_id, course_id, started_at, expires_at, status, question_order, option_orders
    )
    VALUES (
      v_student.id, p_course_id, now(), v_expires_at, 'in_progress', v_q_order, v_opt_orders
    )
    RETURNING * INTO v_attempt;
  END IF;

  -- Build ordered question payload WITHOUT correct_option
  FOR v_q_rec IN
    SELECT q.id, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, ord.idx
    FROM jsonb_array_elements_text(v_attempt.question_order) WITH ORDINALITY AS ord(q_id, idx)
    JOIN public.questions q ON q.id = ord.q_id::uuid
    ORDER BY ord.idx
  LOOP
    v_mapped_opts := '[]'::jsonb;
    FOR v_opt_key IN
      SELECT jsonb_array_elements_text(v_attempt.option_orders->(v_q_rec.id::text))
    LOOP
      v_mapped_opts := v_mapped_opts || jsonb_build_array(
        jsonb_build_object(
          'key', v_opt_key,
          'text', CASE v_opt_key
            WHEN 'A' THEN v_q_rec.option_a
            WHEN 'B' THEN v_q_rec.option_b
            WHEN 'C' THEN v_q_rec.option_c
            WHEN 'D' THEN v_q_rec.option_d
          END
        )
      );
    END LOOP;

    v_questions_payload := v_questions_payload || jsonb_build_array(
      jsonb_build_object(
        'id', v_q_rec.id,
        'index', v_q_rec.idx,
        'question_text', v_q_rec.question_text,
        'options', v_mapped_opts
      )
    );
  END LOOP;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', ea.question_id,
      'selected_option', ea.selected_option,
      'is_flagged', ea.is_flagged
    )
  ), '[]'::jsonb) INTO v_answers_payload
  FROM public.exam_answers ea
  WHERE ea.attempt_id = v_attempt.id;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id,
    'status', v_attempt.status,
    'started_at', v_attempt.started_at,
    'expires_at', v_attempt.expires_at,
    'server_now', now(),
    'tab_switch_count', v_attempt.tab_switch_count,
    'course', jsonb_build_object(
      'id', v_course.id,
      'course_number', v_course.course_number,
      'code', v_course.code,
      'name', v_course.name,
      'duration_minutes', v_course.duration_minutes
    ),
    'questions', v_questions_payload,
    'answers', v_answers_payload
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_or_resume_exam(uuid) TO authenticated;

-- Auto-save a student answer with server-side time enforcement
CREATE OR REPLACE FUNCTION public.save_exam_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option text,
  p_is_flagged boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam attempt not found';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN jsonb_build_object('expired', true, 'status', v_attempt.status);
  END IF;

  -- Server clock expiry check (cannot be bypassed by device clock changes)
  IF now() >= v_attempt.expires_at THEN
    PERFORM public.grade_attempt_internal(v_attempt.id, true);
    RETURN jsonb_build_object('expired', true, 'status', 'auto_submitted');
  END IF;

  IF p_selected_option IS NOT NULL AND p_selected_option NOT IN ('A', 'B', 'C', 'D') THEN
    RAISE EXCEPTION 'Invalid option';
  END IF;

  INSERT INTO public.exam_answers (attempt_id, question_id, selected_option, is_flagged, updated_at)
  VALUES (p_attempt_id, p_question_id, p_selected_option, COALESCE(p_is_flagged, false), now())
  ON CONFLICT (attempt_id, question_id) DO UPDATE
  SET selected_option = EXCLUDED.selected_option,
      is_flagged = EXCLUDED.is_flagged,
      updated_at = now();

  RETURN jsonb_build_object('expired', false, 'saved_at', now());
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_exam_answer(uuid, uuid, text, boolean) TO authenticated;

-- Record tab switch warning count
CREATE OR REPLACE FUNCTION public.record_tab_switch(p_attempt_id uuid)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_count int;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.exam_attempts
  SET tab_switch_count = tab_switch_count + 1
  WHERE id = p_attempt_id AND student_id = v_student_id AND status = 'in_progress'
  RETURNING tab_switch_count INTO v_count;

  RETURN COALESCE(v_count, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_tab_switch(uuid) TO authenticated;

-- Submit exam (manual or auto) & grade on server without returning score
CREATE OR REPLACE FUNCTION public.submit_exam_attempt(
  p_attempt_id uuid,
  p_is_auto boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
  v_final_status text;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam attempt not found';
  END IF;

  v_final_status := public.grade_attempt_internal(
    p_attempt_id,
    p_is_auto OR (now() >= v_attempt.expires_at)
  );

  RETURN jsonb_build_object(
    'status', v_final_status,
    'submitted_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_exam_attempt(uuid, boolean) TO authenticated;

-- Admin: publish or unpublish results (per student or for all students)
CREATE OR REPLACE FUNCTION public.admin_set_publish_status(
  p_student_id uuid DEFAULT NULL,
  p_publish boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF p_student_id IS NULL THEN
    UPDATE public.students SET results_published = p_publish;
    UPDATE public.exam_results
    SET is_published = p_publish,
        published_at = CASE WHEN p_publish THEN now() ELSE NULL END;
  ELSE
    UPDATE public.students SET results_published = p_publish WHERE id = p_student_id;
    UPDATE public.exam_results
    SET is_published = p_publish,
        published_at = CASE WHEN p_publish THEN now() ELSE NULL END
    WHERE student_id = p_student_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_publish_status(uuid, boolean) TO authenticated;

-- ============================================================================
-- 7. FIRST ADMIN SETUP INSTRUCTIONS
-- ============================================================================
-- 1. In Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user
--    with the Admin email and password (check "Auto Confirm User").
-- 2. Copy the new user's UUID from Authentication -> Users, then run:
--
--    INSERT INTO public.admins (user_id, email, full_name)
--    VALUES ('PASTE_ADMIN_USER_UUID_HERE', 'admin@example.com', 'Chief Administrator');
-- ============================================================================

-- ============================================================================
-- TEEKAY EDUCATIONAL CONSULT - CBT Migration Script
-- Updates:
--   1. Rename organization title to TEEKAY EDUCATIONAL CONSULT
--   2. One-sitting exam sessions (exam_sessions) & optional per-course timers
--   3. Leave detection & violation logging (exam_violations) with auto-submit
--   4. Live Realtime updates for Admin Exam Monitoring
-- Safe to run on an existing project and safe to re-run.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Update exam_settings columns & corrected name
ALTER TABLE public.exam_settings
  ADD COLUMN IF NOT EXISTS max_violations int NOT NULL DEFAULT 3;

ALTER TABLE public.exam_settings
  DROP CONSTRAINT IF EXISTS exam_settings_max_violations_check;
ALTER TABLE public.exam_settings
  ADD CONSTRAINT exam_settings_max_violations_check CHECK (max_violations >= 1);

ALTER TABLE public.exam_settings
  ADD COLUMN IF NOT EXISTS use_course_timers boolean NOT NULL DEFAULT false;

ALTER TABLE public.exam_settings
  ALTER COLUMN title SET DEFAULT 'TEEKAY EDUCATIONAL CONSULT CBT';

ALTER TABLE public.exam_settings
  ALTER COLUMN timing_mode SET DEFAULT 'whole_exam';

UPDATE public.exam_settings
SET title = regexp_replace(title, 'TEEKAY EDUCATION CONSULT', 'TEEKAY EDUCATIONAL CONSULT', 'gi'),
    updated_at = now()
WHERE title ~* 'TEEKAY EDUCATION CONSULT';

UPDATE public.exam_settings
SET title = 'TEEKAY EDUCATIONAL CONSULT CBT',
    updated_at = now()
WHERE title = 'TEEKAY CBT EXAMINATION';

UPDATE public.exam_settings
SET timing_mode = 'whole_exam',
    updated_at = now()
WHERE id = 1;

-- 2. Create exam_sessions (one sitting per student across all 4 courses)
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL UNIQUE REFERENCES public.students(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'auto_submitted')),
  auto_submit_reason text CHECK (auto_submit_reason IS NULL OR auto_submit_reason IN ('time_expired', 'violations', 'admin')),
  active_course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  violation_count int NOT NULL DEFAULT 0 CHECK (violation_count >= 0),
  max_violations_snapshot int NOT NULL DEFAULT 3 CHECK (max_violations_snapshot >= 1),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS exam_sessions_status_idx ON public.exam_sessions (status);

-- 3. Extend exam_attempts to link to exam_sessions & track per-course elapsed time
ALTER TABLE public.exam_attempts
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.exam_sessions(id) ON DELETE CASCADE;

ALTER TABLE public.exam_attempts
  ADD COLUMN IF NOT EXISTS elapsed_seconds int NOT NULL DEFAULT 0;

ALTER TABLE public.exam_attempts
  ADD COLUMN IF NOT EXISTS active_started_at timestamptz;

ALTER TABLE public.exam_attempts
  ADD COLUMN IF NOT EXISTS auto_submit_reason text;

ALTER TABLE public.exam_attempts
  DROP CONSTRAINT IF EXISTS exam_attempts_auto_submit_reason_check;
ALTER TABLE public.exam_attempts
  ADD CONSTRAINT exam_attempts_auto_submit_reason_check
  CHECK (auto_submit_reason IS NULL OR auto_submit_reason IN ('time_expired', 'course_time_expired', 'violations', 'admin'));

CREATE INDEX IF NOT EXISTS exam_attempts_session_idx ON public.exam_attempts (session_id);

-- Backfill exam_sessions for any pre-existing attempts
INSERT INTO public.exam_sessions (
  student_id, started_at, expires_at, submitted_at, status, violation_count, last_seen_at
)
SELECT
  ea.student_id,
  min(ea.started_at),
  max(ea.expires_at),
  CASE WHEN bool_and(ea.status <> 'in_progress') THEN max(ea.submitted_at) ELSE NULL END,
  CASE
    WHEN bool_or(ea.status = 'in_progress') THEN 'in_progress'
    WHEN bool_or(ea.status = 'auto_submitted') THEN 'auto_submitted'
    ELSE 'submitted'
  END,
  COALESCE(sum(ea.tab_switch_count)::int, 0),
  now()
FROM public.exam_attempts ea
WHERE ea.session_id IS NULL
GROUP BY ea.student_id
ON CONFLICT (student_id) DO NOTHING;

UPDATE public.exam_attempts ea
SET session_id = es.id
FROM public.exam_sessions es
WHERE ea.student_id = es.student_id AND ea.session_id IS NULL;

-- 4. Create exam_violations table
CREATE TABLE IF NOT EXISTS public.exam_violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attempt_id uuid REFERENCES public.exam_attempts(id) ON DELETE SET NULL,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'tab_switch',
      'window_blur',
      'window_minimize',
      'fullscreen_exit',
      'page_reload',
      'page_close',
      'offline_disconnect',
      'copy_attempt',
      'back_navigation'
    )
  ),
  description text NOT NULL DEFAULT '',
  counts_as_violation boolean NOT NULL DEFAULT true,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  returned_at timestamptz,
  duration_away_seconds int CHECK (duration_away_seconds IS NULL OR duration_away_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS exam_violations_student_idx
  ON public.exam_violations (student_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS exam_violations_session_idx
  ON public.exam_violations (session_id, occurred_at DESC);

-- 5. Enable RLS & policies on new tables
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_violations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students read own session or admin reads all" ON public.exam_sessions;
CREATE POLICY "Students read own session or admin reads all"
  ON public.exam_sessions FOR SELECT
  TO authenticated
  USING (public.is_admin() OR student_id = public.current_student_id());

DROP POLICY IF EXISTS "Only admins mutate sessions directly" ON public.exam_sessions;
CREATE POLICY "Only admins mutate sessions directly"
  ON public.exam_sessions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins read all violations" ON public.exam_violations;
CREATE POLICY "Admins read all violations"
  ON public.exam_violations FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Only admins mutate violations directly" ON public.exam_violations;
CREATE POLICY "Only admins mutate violations directly"
  ON public.exam_violations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Internal helper functions (NEVER callable directly by clients)
DROP FUNCTION IF EXISTS public.grade_attempt_internal(uuid, boolean);
DROP FUNCTION IF EXISTS public.grade_attempt_internal(uuid, boolean, text);

CREATE OR REPLACE FUNCTION public.grade_attempt_internal(
  p_attempt_id uuid,
  p_is_auto boolean DEFAULT false,
  p_reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_student_published boolean;
  v_score int;
  v_total int;
  v_pct numeric(5,2);
  v_status text;
  v_extra_seconds int := 0;
BEGIN
  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN v_attempt.status;
  END IF;

  IF v_attempt.active_started_at IS NOT NULL THEN
    v_extra_seconds := GREATEST(0, floor(extract(epoch FROM (now() - v_attempt.active_started_at)))::int);
  END IF;

  v_status := CASE WHEN p_is_auto THEN 'auto_submitted' ELSE 'submitted' END;

  SELECT count(*)::int INTO v_total
  FROM public.questions
  WHERE course_id = v_attempt.course_id;

  SELECT count(*)::int INTO v_score
  FROM public.exam_answers ea
  JOIN public.questions q ON q.id = ea.question_id
  WHERE ea.attempt_id = p_attempt_id
    AND q.course_id = v_attempt.course_id
    AND ea.selected_option = q.correct_option;

  IF v_total > 0 THEN
    v_pct := round((v_score::numeric / v_total::numeric) * 100, 2);
  ELSE
    v_pct := 0;
  END IF;

  UPDATE public.exam_attempts
  SET status = v_status,
      submitted_at = COALESCE(submitted_at, now()),
      auto_submit_reason = CASE WHEN p_is_auto THEN COALESCE(p_reason, 'time_expired') ELSE NULL END,
      elapsed_seconds = v_attempt.elapsed_seconds + v_extra_seconds,
      active_started_at = NULL
  WHERE id = p_attempt_id;

  SELECT results_published INTO v_student_published
  FROM public.students
  WHERE id = v_attempt.student_id;

  INSERT INTO public.exam_results (
    attempt_id, student_id, course_id, score, total_questions, percentage, is_published, graded_at
  )
  VALUES (
    p_attempt_id, v_attempt.student_id, v_attempt.course_id, v_score, v_total, v_pct, COALESCE(v_student_published, false), now()
  )
  ON CONFLICT (attempt_id) DO UPDATE
  SET score = EXCLUDED.score,
      total_questions = EXCLUDED.total_questions,
      percentage = EXCLUDED.percentage,
      graded_at = now();

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.grade_attempt_internal(uuid, boolean, text) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.submit_session_internal(uuid, boolean, text);

CREATE OR REPLACE FUNCTION public.submit_session_internal(
  p_session_id uuid,
  p_is_auto boolean DEFAULT false,
  p_reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.exam_sessions%ROWTYPE;
  v_status text;
  v_reason text;
  v_rec record;
BEGIN
  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam session not found';
  END IF;

  IF v_session.status <> 'in_progress' THEN
    RETURN v_session.status;
  END IF;

  v_status := CASE WHEN p_is_auto THEN 'auto_submitted' ELSE 'submitted' END;
  v_reason := CASE WHEN p_is_auto THEN COALESCE(p_reason, 'time_expired') ELSE NULL END;

  FOR v_rec IN
    SELECT id FROM public.exam_attempts
    WHERE student_id = v_session.student_id
      AND status = 'in_progress'
    ORDER BY id
  LOOP
    PERFORM public.grade_attempt_internal(v_rec.id, p_is_auto, v_reason);
  END LOOP;

  UPDATE public.exam_violations
  SET returned_at = now(),
      duration_away_seconds = COALESCE(
        duration_away_seconds,
        GREATEST(0, floor(extract(epoch FROM (now() - occurred_at)))::int)
      )
  WHERE session_id = p_session_id
    AND returned_at IS NULL;

  UPDATE public.exam_sessions
  SET status = v_status,
      auto_submit_reason = v_reason,
      submitted_at = COALESCE(submitted_at, now()),
      last_seen_at = now(),
      updated_at = now()
  WHERE id = p_session_id;

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_session_internal(uuid, boolean, text) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.sync_session_timers_internal(uuid);

CREATE OR REPLACE FUNCTION public.sync_session_timers_internal(p_session_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.exam_sessions%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_rec record;
  v_live_elapsed int;
  v_next_attempt record;
  v_remaining_open int;
BEGIN
  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'missing';
  END IF;

  IF v_session.status <> 'in_progress' THEN
    RETURN v_session.status;
  END IF;

  IF now() >= v_session.expires_at THEN
    RETURN public.submit_session_internal(p_session_id, true, 'time_expired');
  END IF;

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  IF COALESCE(v_settings.use_course_timers, false) THEN
    FOR v_rec IN
      SELECT ea.id, ea.course_id, ea.elapsed_seconds, ea.active_started_at, c.duration_minutes
      FROM public.exam_attempts ea
      JOIN public.courses c ON c.id = ea.course_id
      WHERE ea.student_id = v_session.student_id
        AND ea.status = 'in_progress'
      ORDER BY c.course_number
    LOOP
      v_live_elapsed := v_rec.elapsed_seconds + CASE
        WHEN v_rec.active_started_at IS NOT NULL
        THEN GREATEST(0, floor(extract(epoch FROM (now() - v_rec.active_started_at)))::int)
        ELSE 0
      END;

      IF v_live_elapsed >= (v_rec.duration_minutes * 60) THEN
        UPDATE public.exam_attempts
        SET elapsed_seconds = v_rec.duration_minutes * 60,
            active_started_at = NULL
        WHERE id = v_rec.id;

        PERFORM public.grade_attempt_internal(v_rec.id, true, 'course_time_expired');
      END IF;
    END LOOP;

    SELECT count(*)::int INTO v_remaining_open
    FROM public.exam_attempts
    WHERE student_id = v_session.student_id AND status = 'in_progress';

    IF v_remaining_open = 0 THEN
      RETURN public.submit_session_internal(p_session_id, true, 'time_expired');
    END IF;

    -- Ensure an open active course exists if the previous one just expired
    IF NOT EXISTS (
      SELECT 1 FROM public.exam_attempts
      WHERE student_id = v_session.student_id
        AND course_id = v_session.active_course_id
        AND status = 'in_progress'
    ) THEN
      SELECT ea.id, ea.course_id INTO v_next_attempt
      FROM public.exam_attempts ea
      JOIN public.courses c ON c.id = ea.course_id
      WHERE ea.student_id = v_session.student_id
        AND ea.status = 'in_progress'
      ORDER BY c.course_number
      LIMIT 1;

      IF FOUND THEN
        UPDATE public.exam_attempts
        SET active_started_at = COALESCE(active_started_at, now())
        WHERE id = v_next_attempt.id;

        UPDATE public.exam_sessions
        SET active_course_id = v_next_attempt.course_id,
            updated_at = now()
        WHERE id = p_session_id;
      END IF;
    END IF;
  END IF;

  RETURN 'in_progress';
END;
$$;

REVOKE ALL ON FUNCTION public.sync_session_timers_internal(uuid) FROM PUBLIC, anon, authenticated;

-- 7. Public / Student / Admin RPC Functions (drop superseded legacy single-course RPCs)
DROP FUNCTION IF EXISTS public.start_or_resume_exam(uuid);
DROP FUNCTION IF EXISTS public.submit_exam_attempt(uuid, boolean);
DROP FUNCTION IF EXISTS public.record_tab_switch(uuid);

CREATE OR REPLACE FUNCTION public.auto_submit_expired_attempts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_session_id uuid;
  v_rec record;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RETURN;
  END IF;

  SELECT id INTO v_session_id
  FROM public.exam_sessions
  WHERE student_id = v_student_id AND status = 'in_progress'
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    PERFORM public.sync_session_timers_internal(v_session_id);
  END IF;

  FOR v_rec IN
    SELECT id FROM public.exam_attempts
    WHERE student_id = v_student_id
      AND status = 'in_progress'
      AND now() >= expires_at
  LOOP
    PERFORM public.grade_attempt_internal(v_rec.id, true, 'time_expired');
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.auto_submit_expired_attempts() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_auto_submit_expired_sessions()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec record;
  v_count int := 0;
  v_res text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  FOR v_rec IN
    SELECT id FROM public.exam_sessions
    WHERE status = 'in_progress'
  LOOP
    v_res := public.sync_session_timers_internal(v_rec.id);
    IF v_res = 'auto_submitted' THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_auto_submit_expired_sessions() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_courses_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student public.students%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_session public.exam_sessions%ROWTYPE;
  v_courses jsonb;
BEGIN
  SELECT * INTO v_student FROM public.students WHERE user_id = auth.uid() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found';
  END IF;

  PERFORM public.auto_submit_expired_attempts();

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;
  SELECT * INTO v_session FROM public.exam_sessions WHERE student_id = v_student.id LIMIT 1;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'course_number', c.course_number,
      'code', c.code,
      'name', c.name,
      'description', c.description,
      'duration_minutes', c.duration_minutes,
      'start_at', c.start_at,
      'end_at', c.end_at,
      'is_active', c.is_active,
      'question_count', (SELECT count(*)::int FROM public.questions q WHERE q.course_id = c.id),
      'attempt', (
        SELECT jsonb_build_object(
          'id', a.id,
          'status', a.status,
          'started_at', a.started_at,
          'expires_at', a.expires_at,
          'submitted_at', a.submitted_at,
          'elapsed_seconds', a.elapsed_seconds,
          'auto_submit_reason', a.auto_submit_reason
        )
        FROM public.exam_attempts a
        WHERE a.student_id = v_student.id AND a.course_id = c.id
        LIMIT 1
      )
    )
    ORDER BY c.course_number
  ) INTO v_courses
  FROM public.courses c;

  RETURN jsonb_build_object(
    'server_now', now(),
    'settings', to_jsonb(v_settings),
    'session', CASE WHEN v_session.id IS NOT NULL THEN to_jsonb(v_session) ELSE NULL END,
    'whole_exam_expires_at', COALESCE(v_session.expires_at, v_student.whole_exam_expires_at),
    'results_published', v_student.results_published,
    'courses', COALESCE(v_courses, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_courses_summary() TO authenticated;

CREATE OR REPLACE FUNCTION public.start_or_resume_session()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student public.students%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_session public.exam_sessions%ROWTYPE;
  v_is_resumed boolean := false;
  v_expires_at timestamptz;
  v_first_course_id uuid;
  v_active_course_count int := 0;
  v_c_rec record;
  v_q_rec record;
  v_q_order jsonb;
  v_opt_orders jsonb;
  v_shuffled_opts jsonb;
  v_attempt_rec record;
  v_questions_payload jsonb;
  v_answers_payload jsonb;
  v_opt_key text;
  v_mapped_opts jsonb;
  v_courses_payload jsonb := '[]'::jsonb;
  v_live_elapsed int;
  v_rem_session int;
  v_rem_course int;
BEGIN
  SELECT * INTO v_student FROM public.students WHERE user_id = auth.uid() LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only registered students can take exams.';
  END IF;

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE student_id = v_student.id
  FOR UPDATE;

  IF FOUND THEN
    v_is_resumed := true;
    PERFORM public.sync_session_timers_internal(v_session.id);

    SELECT * INTO v_session
    FROM public.exam_sessions
    WHERE id = v_session.id;

    IF v_session.status <> 'in_progress' THEN
      RETURN jsonb_build_object(
        'completed', true,
        'session_id', v_session.id,
        'status', v_session.status,
        'auto_submit_reason', v_session.auto_submit_reason,
        'submitted_at', v_session.submitted_at,
        'violation_count', v_session.violation_count,
        'max_violations', GREATEST(1, COALESCE(v_settings.max_violations, 3))
      );
    END IF;

    UPDATE public.exam_sessions
    SET last_seen_at = now(),
        updated_at = now()
    WHERE id = v_session.id;
  ELSE
    -- Enforce exam window strictly via server clock
    IF v_settings.global_start_at IS NOT NULL AND now() < v_settings.global_start_at THEN
      RAISE EXCEPTION 'The examination window has not opened yet.';
    END IF;

    IF v_settings.global_end_at IS NOT NULL AND now() >= v_settings.global_end_at THEN
      RAISE EXCEPTION 'The examination window has closed. Late students cannot start.';
    END IF;

    SELECT count(*)::int INTO v_active_course_count
    FROM public.courses c
    WHERE c.is_active = true
      AND EXISTS (SELECT 1 FROM public.questions q WHERE q.course_id = c.id);

    IF v_active_course_count = 0 THEN
      RAISE EXCEPTION 'No active examination courses have questions yet.';
    END IF;

    SELECT c.id INTO v_first_course_id
    FROM public.courses c
    WHERE c.is_active = true
      AND EXISTS (SELECT 1 FROM public.questions q WHERE q.course_id = c.id)
    ORDER BY c.course_number
    LIMIT 1;

    v_expires_at := now() + make_interval(mins => GREATEST(1, v_settings.whole_exam_duration_minutes));
    IF v_settings.global_end_at IS NOT NULL AND v_settings.global_end_at < v_expires_at THEN
      v_expires_at := v_settings.global_end_at;
    END IF;

    INSERT INTO public.exam_sessions (
      student_id,
      started_at,
      expires_at,
      status,
      active_course_id,
      violation_count,
      max_violations_snapshot,
      last_seen_at
    )
    VALUES (
      v_student.id,
      now(),
      v_expires_at,
      'in_progress',
      v_first_course_id,
      0,
      GREATEST(1, COALESCE(v_settings.max_violations, 3)),
      now()
    )
    RETURNING * INTO v_session;

    UPDATE public.students
    SET whole_exam_started_at = v_session.started_at,
        whole_exam_expires_at = v_session.expires_at,
        updated_at = now()
    WHERE id = v_student.id;
  END IF;

  -- Ensure an attempt exists for every active course with questions
  FOR v_c_rec IN
    SELECT c.id, c.course_number, c.duration_minutes
    FROM public.courses c
    WHERE c.is_active = true
      AND EXISTS (SELECT 1 FROM public.questions q WHERE q.course_id = c.id)
    ORDER BY c.course_number
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.exam_attempts
      WHERE student_id = v_student.id AND course_id = v_c_rec.id
    ) THEN
      v_q_order := '[]'::jsonb;
      v_opt_orders := '{}'::jsonb;

      FOR v_q_rec IN
        SELECT id FROM public.questions WHERE course_id = v_c_rec.id ORDER BY gen_random_uuid()
      LOOP
        v_q_order := v_q_order || to_jsonb(v_q_rec.id::text);

        SELECT jsonb_agg(opt ORDER BY gen_random_uuid())
        INTO v_shuffled_opts
        FROM unnest(ARRAY['A', 'B', 'C', 'D']) AS opt;

        v_opt_orders := jsonb_set(v_opt_orders, ARRAY[v_q_rec.id::text], v_shuffled_opts);
      END LOOP;

      INSERT INTO public.exam_attempts (
        student_id,
        course_id,
        session_id,
        started_at,
        expires_at,
        status,
        question_order,
        option_orders,
        elapsed_seconds,
        active_started_at
      )
      VALUES (
        v_student.id,
        v_c_rec.id,
        v_session.id,
        now(),
        v_session.expires_at,
        'in_progress',
        v_q_order,
        v_opt_orders,
        0,
        CASE WHEN v_c_rec.id = v_session.active_course_id THEN now() ELSE NULL END
      );
    ELSE
      UPDATE public.exam_attempts
      SET session_id = COALESCE(session_id, v_session.id),
          expires_at = v_session.expires_at
      WHERE student_id = v_student.id
        AND course_id = v_c_rec.id
        AND status = 'in_progress';
    END IF;
  END LOOP;

  -- Make sure active_course_id points to a valid in-progress course
  IF v_session.active_course_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.exam_attempts
    WHERE student_id = v_student.id
      AND course_id = v_session.active_course_id
      AND status = 'in_progress'
  ) THEN
    SELECT ea.course_id INTO v_first_course_id
    FROM public.exam_attempts ea
    JOIN public.courses c ON c.id = ea.course_id
    WHERE ea.student_id = v_student.id AND ea.status = 'in_progress'
    ORDER BY c.course_number
    LIMIT 1;

    IF v_first_course_id IS NOT NULL THEN
      UPDATE public.exam_sessions
      SET active_course_id = v_first_course_id,
          updated_at = now()
      WHERE id = v_session.id;
      v_session.active_course_id := v_first_course_id;
    END IF;
  END IF;

  -- Ensure active course timer is running when in progress
  UPDATE public.exam_attempts
  SET active_started_at = COALESCE(active_started_at, now())
  WHERE student_id = v_student.id
    AND course_id = v_session.active_course_id
    AND status = 'in_progress';

  v_rem_session := GREATEST(0, floor(extract(epoch FROM (v_session.expires_at - now())))::int);

  -- Build course payloads (NEVER returning correct_option)
  FOR v_attempt_rec IN
    SELECT ea.*, c.course_number, c.code, c.name, c.duration_minutes
    FROM public.exam_attempts ea
    JOIN public.courses c ON c.id = ea.course_id
    WHERE ea.student_id = v_student.id
    ORDER BY c.course_number
  LOOP
    v_questions_payload := '[]'::jsonb;

    FOR v_q_rec IN
      SELECT q.id, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, ord.idx
      FROM jsonb_array_elements_text(v_attempt_rec.question_order) WITH ORDINALITY AS ord(q_id, idx)
      JOIN public.questions q ON q.id = ord.q_id::uuid
      ORDER BY ord.idx
    LOOP
      v_mapped_opts := '[]'::jsonb;
      FOR v_opt_key IN
        SELECT jsonb_array_elements_text(v_attempt_rec.option_orders->(v_q_rec.id::text))
      LOOP
        v_mapped_opts := v_mapped_opts || jsonb_build_array(
          jsonb_build_object(
            'key', v_opt_key,
            'text', CASE v_opt_key
              WHEN 'A' THEN v_q_rec.option_a
              WHEN 'B' THEN v_q_rec.option_b
              WHEN 'C' THEN v_q_rec.option_c
              WHEN 'D' THEN v_q_rec.option_d
            END
          )
        );
      END LOOP;

      v_questions_payload := v_questions_payload || jsonb_build_array(
        jsonb_build_object(
          'id', v_q_rec.id,
          'index', v_q_rec.idx,
          'question_text', v_q_rec.question_text,
          'options', v_mapped_opts
        )
      );
    END LOOP;

    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'question_id', ans.question_id,
        'selected_option', ans.selected_option,
        'is_flagged', ans.is_flagged
      )
    ), '[]'::jsonb) INTO v_answers_payload
    FROM public.exam_answers ans
    WHERE ans.attempt_id = v_attempt_rec.id;

    v_live_elapsed := v_attempt_rec.elapsed_seconds + CASE
      WHEN v_attempt_rec.status = 'in_progress' AND v_attempt_rec.active_started_at IS NOT NULL
      THEN GREATEST(0, floor(extract(epoch FROM (now() - v_attempt_rec.active_started_at)))::int)
      ELSE 0
    END;

    IF v_attempt_rec.status <> 'in_progress' THEN
      v_rem_course := 0;
    ELSIF COALESCE(v_settings.use_course_timers, false) THEN
      v_rem_course := GREATEST(0, LEAST((v_attempt_rec.duration_minutes * 60) - v_live_elapsed, v_rem_session));
    ELSE
      v_rem_course := v_rem_session;
    END IF;

    v_courses_payload := v_courses_payload || jsonb_build_array(
      jsonb_build_object(
        'attempt_id', v_attempt_rec.id,
        'course_id', v_attempt_rec.course_id,
        'course_number', v_attempt_rec.course_number,
        'code', v_attempt_rec.code,
        'name', v_attempt_rec.name,
        'duration_minutes', v_attempt_rec.duration_minutes,
        'status', v_attempt_rec.status,
        'auto_submit_reason', v_attempt_rec.auto_submit_reason,
        'elapsed_seconds', v_live_elapsed,
        'active_started_at', v_attempt_rec.active_started_at,
        'remaining_course_seconds', v_rem_course,
        'questions', v_questions_payload,
        'answers', v_answers_payload
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'completed', false,
    'is_resumed', v_is_resumed,
    'session_id', v_session.id,
    'status', 'in_progress',
    'auto_submit_reason', NULL,
    'started_at', v_session.started_at,
    'expires_at', v_session.expires_at,
    'server_now', now(),
    'active_course_id', v_session.active_course_id,
    'violation_count', v_session.violation_count,
    'max_violations', GREATEST(1, COALESCE(v_settings.max_violations, 3)),
    'use_course_timers', COALESCE(v_settings.use_course_timers, false),
    'courses', v_courses_payload
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_or_resume_session() TO authenticated;

CREATE OR REPLACE FUNCTION public.switch_exam_course(
  p_session_id uuid,
  p_course_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_session public.exam_sessions%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_prev_attempt public.exam_attempts%ROWTYPE;
  v_target_attempt public.exam_attempts%ROWTYPE;
  v_extra int;
  v_timers jsonb;
  v_rem_session int;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam session not found';
  END IF;

  PERFORM public.sync_session_timers_internal(p_session_id);

  SELECT * INTO v_session FROM public.exam_sessions WHERE id = p_session_id;
  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  IF v_session.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'completed', true,
      'status', v_session.status,
      'auto_submit_reason', v_session.auto_submit_reason
    );
  END IF;

  SELECT * INTO v_target_attempt
  FROM public.exam_attempts
  WHERE student_id = v_student_id AND course_id = p_course_id
  FOR UPDATE;

  -- Only switch and flush the outgoing course timer when the target course is still open
  IF FOUND AND v_target_attempt.status = 'in_progress' THEN
    IF v_session.active_course_id IS NOT NULL AND v_session.active_course_id <> p_course_id THEN
      SELECT * INTO v_prev_attempt
      FROM public.exam_attempts
      WHERE student_id = v_student_id
        AND course_id = v_session.active_course_id
        AND status = 'in_progress'
      FOR UPDATE;

      IF FOUND AND v_prev_attempt.active_started_at IS NOT NULL THEN
        v_extra := GREATEST(0, floor(extract(epoch FROM (now() - v_prev_attempt.active_started_at)))::int);
        UPDATE public.exam_attempts
        SET elapsed_seconds = v_prev_attempt.elapsed_seconds + v_extra,
            active_started_at = NULL
        WHERE id = v_prev_attempt.id;
      END IF;
    END IF;

    UPDATE public.exam_attempts
    SET active_started_at = COALESCE(active_started_at, now())
    WHERE id = v_target_attempt.id;

    UPDATE public.exam_sessions
    SET active_course_id = p_course_id,
        last_seen_at = now(),
        updated_at = now()
    WHERE id = p_session_id;
  END IF;

  v_rem_session := GREATEST(0, floor(extract(epoch FROM (v_session.expires_at - now())))::int);

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'course_id', ea.course_id,
      'status', ea.status,
      'auto_submit_reason', ea.auto_submit_reason,
      'remaining_course_seconds', CASE
        WHEN ea.status <> 'in_progress' THEN 0
        WHEN COALESCE(v_settings.use_course_timers, false) THEN GREATEST(
          0,
          LEAST(
            (c.duration_minutes * 60) - (
              ea.elapsed_seconds + CASE
                WHEN ea.active_started_at IS NOT NULL
                THEN GREATEST(0, floor(extract(epoch FROM (now() - ea.active_started_at)))::int)
                ELSE 0
              END
            ),
            v_rem_session
          )
        )
        ELSE v_rem_session
      END
    )
    ORDER BY c.course_number
  ), '[]'::jsonb) INTO v_timers
  FROM public.exam_attempts ea
  JOIN public.courses c ON c.id = ea.course_id
  WHERE ea.student_id = v_student_id;

  SELECT active_course_id INTO v_session.active_course_id FROM public.exam_sessions WHERE id = p_session_id;

  RETURN jsonb_build_object(
    'completed', false,
    'server_now', now(),
    'active_course_id', v_session.active_course_id,
    'expires_at', v_session.expires_at,
    'courses', v_timers
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.switch_exam_course(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_exam_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option text,
  p_is_flagged boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_attempt public.exam_attempts%ROWTYPE;
  v_session public.exam_sessions%ROWTYPE;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Read session_id without locking first so exam_sessions is always locked before exam_attempts
  SELECT session_id INTO v_attempt.session_id
  FROM public.exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam attempt not found';
  END IF;

  IF v_attempt.session_id IS NOT NULL THEN
    PERFORM public.sync_session_timers_internal(v_attempt.session_id);

    SELECT * INTO v_session FROM public.exam_sessions WHERE id = v_attempt.session_id;
    IF v_session.status <> 'in_progress' THEN
      RETURN jsonb_build_object(
        'expired', true,
        'status', v_session.status,
        'auto_submit_reason', v_session.auto_submit_reason
      );
    END IF;
  END IF;

  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id AND student_id = v_student_id
  FOR UPDATE;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'course_expired', true,
      'expired', false,
      'status', v_attempt.status,
      'auto_submit_reason', v_attempt.auto_submit_reason
    );
  END IF;

  IF now() >= v_attempt.expires_at THEN
    PERFORM public.grade_attempt_internal(v_attempt.id, true, 'time_expired');
    RETURN jsonb_build_object('expired', true, 'status', 'auto_submitted', 'auto_submit_reason', 'time_expired');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.questions WHERE id = p_question_id AND course_id = v_attempt.course_id
  ) THEN
    RAISE EXCEPTION 'Question does not belong to this course';
  END IF;

  IF p_selected_option IS NOT NULL AND p_selected_option NOT IN ('A', 'B', 'C', 'D') THEN
    RAISE EXCEPTION 'Invalid option';
  END IF;

  INSERT INTO public.exam_answers (attempt_id, question_id, selected_option, is_flagged, updated_at)
  VALUES (p_attempt_id, p_question_id, p_selected_option, COALESCE(p_is_flagged, false), now())
  ON CONFLICT (attempt_id, question_id) DO UPDATE
  SET selected_option = EXCLUDED.selected_option,
      is_flagged = EXCLUDED.is_flagged,
      updated_at = now();

  IF v_attempt.session_id IS NOT NULL THEN
    UPDATE public.exam_sessions
    SET last_seen_at = now(), updated_at = now()
    WHERE id = v_attempt.session_id;
  END IF;

  RETURN jsonb_build_object('expired', false, 'course_expired', false, 'saved_at', now());
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_exam_answer(uuid, uuid, text, boolean) TO authenticated;

DROP FUNCTION IF EXISTS public.record_exam_violation(uuid, text, text, uuid, int);

CREATE OR REPLACE FUNCTION public.record_exam_violation(
  p_session_id uuid,
  p_event_type text,
  p_description text DEFAULT '',
  p_course_id uuid DEFAULT NULL,
  p_duration_seconds int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_session public.exam_sessions%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_max_violations int;
  v_counts boolean;
  v_desc text;
  v_attempt_id uuid;
  v_existing public.exam_violations%ROWTYPE;
  v_new_id uuid;
  v_new_count int;
  v_auto_submitted boolean := false;
  v_returned_at timestamptz := NULL;
  v_duration int := NULL;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_event_type NOT IN (
    'tab_switch',
    'window_blur',
    'window_minimize',
    'fullscreen_exit',
    'page_reload',
    'page_close',
    'offline_disconnect',
    'copy_attempt',
    'back_navigation'
  ) THEN
    RAISE EXCEPTION 'Invalid violation event type';
  END IF;

  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam session not found';
  END IF;

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;
  v_max_violations := GREATEST(1, COALESCE(v_settings.max_violations, v_session.max_violations_snapshot, 3));

  IF v_session.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'ignored', true,
      'violation_count', v_session.violation_count,
      'max_violations', v_max_violations,
      'auto_submitted', v_session.status = 'auto_submitted',
      'status', v_session.status,
      'auto_submit_reason', v_session.auto_submit_reason
    );
  END IF;

  IF now() >= v_session.expires_at THEN
    PERFORM public.submit_session_internal(p_session_id, true, 'time_expired');
    RETURN jsonb_build_object(
      'ignored', false,
      'violation_count', v_session.violation_count,
      'max_violations', v_max_violations,
      'auto_submitted', true,
      'status', 'auto_submitted',
      'auto_submit_reason', 'time_expired'
    );
  END IF;

  -- Strictly decide on the server which events count toward the violation limit
  v_counts := p_event_type IN (
    'tab_switch',
    'window_blur',
    'window_minimize',
    'fullscreen_exit',
    'page_reload',
    'page_close'
  );

  v_desc := left(trim(COALESCE(p_description, '')), 300);

  SELECT id INTO v_attempt_id
  FROM public.exam_attempts
  WHERE student_id = v_student_id
    AND course_id = COALESCE(p_course_id, v_session.active_course_id)
  LIMIT 1;

  -- Deduplicate simultaneous browser events (e.g. blur + visibilitychange + fullscreenchange on Alt+Tab)
  IF v_counts THEN
    SELECT * INTO v_existing
    FROM public.exam_violations
    WHERE session_id = p_session_id
      AND counts_as_violation = true
      AND (
        (returned_at IS NULL AND occurred_at > now() - interval '4 seconds')
        OR occurred_at > now() - interval '2 seconds'
        OR (returned_at IS NULL AND event_type = p_event_type)
        OR (
          p_event_type IN ('page_reload', 'page_close')
          AND event_type IN ('page_reload', 'page_close')
          AND returned_at IS NULL
        )
      )
    ORDER BY occurred_at DESC
    LIMIT 1;

    IF FOUND THEN
      -- Upgrade window_blur to tab_switch/window_minimize or page_close to page_reload for clarity
      IF v_existing.event_type = 'window_blur' AND p_event_type IN ('tab_switch', 'window_minimize') THEN
        UPDATE public.exam_violations
        SET event_type = p_event_type,
            description = CASE WHEN v_desc <> '' THEN v_desc ELSE description END
        WHERE id = v_existing.id;
      ELSIF v_existing.event_type = 'page_close' AND p_event_type = 'page_reload' THEN
        UPDATE public.exam_violations
        SET event_type = 'page_reload',
            description = CASE WHEN v_desc <> '' THEN v_desc ELSE description END
        WHERE id = v_existing.id;
      END IF;

      RETURN jsonb_build_object(
        'ignored', false,
        'deduplicated', true,
        'violation_id', v_existing.id,
        'violation_count', v_session.violation_count,
        'max_violations', v_max_violations,
        'counts_as_violation', true,
        'auto_submitted', false,
        'status', v_session.status,
        'auto_submit_reason', v_session.auto_submit_reason
      );
    END IF;
  END IF;

  IF p_event_type = 'offline_disconnect' THEN
    v_returned_at := now();
    v_duration := LEAST(GREATEST(COALESCE(p_duration_seconds, 1), 1), 7200);
  ELSIF p_event_type IN ('copy_attempt', 'back_navigation') THEN
    v_returned_at := now();
    v_duration := 0;
  ELSIF p_event_type = 'page_reload' THEN
    v_returned_at := now();
    v_duration := LEAST(GREATEST(COALESCE(p_duration_seconds, 1), 1), 600);
  ELSIF p_event_type = 'page_close' AND p_duration_seconds IS NOT NULL THEN
    v_returned_at := now();
    v_duration := LEAST(GREATEST(p_duration_seconds, 1), 7200);
  END IF;

  INSERT INTO public.exam_violations (
    session_id,
    student_id,
    attempt_id,
    course_id,
    event_type,
    description,
    counts_as_violation,
    occurred_at,
    returned_at,
    duration_away_seconds
  )
  VALUES (
    p_session_id,
    v_student_id,
    v_attempt_id,
    COALESCE(p_course_id, v_session.active_course_id),
    p_event_type,
    v_desc,
    v_counts,
    now(),
    v_returned_at,
    v_duration
  )
  RETURNING id INTO v_new_id;

  v_new_count := v_session.violation_count;

  IF v_counts THEN
    v_new_count := v_session.violation_count + 1;
    UPDATE public.exam_sessions
    SET violation_count = v_new_count,
        last_seen_at = now(),
        updated_at = now()
    WHERE id = p_session_id;

    IF v_attempt_id IS NOT NULL THEN
      UPDATE public.exam_attempts
      SET tab_switch_count = tab_switch_count + 1
      WHERE id = v_attempt_id;
    END IF;

    IF v_new_count >= v_max_violations THEN
      PERFORM public.submit_session_internal(p_session_id, true, 'violations');
      v_auto_submitted := true;
    END IF;
  ELSE
    UPDATE public.exam_sessions
    SET last_seen_at = now(),
        updated_at = now()
    WHERE id = p_session_id;
  END IF;

  RETURN jsonb_build_object(
    'ignored', false,
    'deduplicated', false,
    'violation_id', v_new_id,
    'violation_count', v_new_count,
    'max_violations', v_max_violations,
    'counts_as_violation', v_counts,
    'auto_submitted', v_auto_submitted,
    'status', CASE WHEN v_auto_submitted THEN 'auto_submitted' ELSE 'in_progress' END,
    'auto_submit_reason', CASE WHEN v_auto_submitted THEN 'violations' ELSE NULL END,
    'duration_away_seconds', v_duration
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_exam_violation(uuid, text, text, uuid, int) TO authenticated;

DROP FUNCTION IF EXISTS public.close_open_exam_violations(uuid, text[], boolean);

CREATE OR REPLACE FUNCTION public.close_open_exam_violations(
  p_session_id uuid,
  p_event_types text[] DEFAULT NULL,
  p_rename_close_to_reload boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_rec record;
  v_closed_count int := 0;
  v_last_duration int := NULL;
  v_last_type text := NULL;
  v_dur int;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RETURN jsonb_build_object('closed_count', 0);
  END IF;

  PERFORM 1 FROM public.exam_sessions
  WHERE id = p_session_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('closed_count', 0);
  END IF;

  FOR v_rec IN
    SELECT * FROM public.exam_violations
    WHERE session_id = p_session_id
      AND returned_at IS NULL
      AND (p_event_types IS NULL OR event_type = ANY(p_event_types))
    ORDER BY occurred_at ASC
    FOR UPDATE
  LOOP
    v_dur := GREATEST(1, floor(extract(epoch FROM (now() - v_rec.occurred_at)))::int);

    UPDATE public.exam_violations
    SET returned_at = now(),
        duration_away_seconds = v_dur,
        event_type = CASE
          WHEN p_rename_close_to_reload AND v_rec.event_type = 'page_close' THEN 'page_reload'
          ELSE v_rec.event_type
        END,
        description = CASE
          WHEN p_rename_close_to_reload AND v_rec.event_type = 'page_close' THEN 'Candidate refreshed the exam page'
          ELSE v_rec.description
        END
    WHERE id = v_rec.id;

    v_closed_count := v_closed_count + 1;
    v_last_duration := v_dur;
    v_last_type := CASE
      WHEN p_rename_close_to_reload AND v_rec.event_type = 'page_close' THEN 'page_reload'
      ELSE v_rec.event_type
    END;
  END LOOP;

  UPDATE public.exam_sessions
  SET last_seen_at = now(), updated_at = now()
  WHERE id = p_session_id AND status = 'in_progress';

  RETURN jsonb_build_object(
    'closed_count', v_closed_count,
    'last_duration_seconds', v_last_duration,
    'last_event_type', v_last_type
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.close_open_exam_violations(uuid, text[], boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.heartbeat_exam_session(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_session public.exam_sessions%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_timers jsonb;
  v_rem_session int;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam session not found';
  END IF;

  PERFORM public.sync_session_timers_internal(p_session_id);

  SELECT * INTO v_session FROM public.exam_sessions WHERE id = p_session_id;
  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  IF v_session.status = 'in_progress' THEN
    UPDATE public.exam_sessions
    SET last_seen_at = now(), updated_at = now()
    WHERE id = p_session_id;
  END IF;

  v_rem_session := GREATEST(0, floor(extract(epoch FROM (v_session.expires_at - now())))::int);

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'course_id', ea.course_id,
      'status', ea.status,
      'auto_submit_reason', ea.auto_submit_reason,
      'remaining_course_seconds', CASE
        WHEN ea.status <> 'in_progress' THEN 0
        WHEN COALESCE(v_settings.use_course_timers, false) THEN GREATEST(
          0,
          LEAST(
            (c.duration_minutes * 60) - (
              ea.elapsed_seconds + CASE
                WHEN ea.active_started_at IS NOT NULL
                THEN GREATEST(0, floor(extract(epoch FROM (now() - ea.active_started_at)))::int)
                ELSE 0
              END
            ),
            v_rem_session
          )
        )
        ELSE v_rem_session
      END
    )
    ORDER BY c.course_number
  ), '[]'::jsonb) INTO v_timers
  FROM public.exam_attempts ea
  JOIN public.courses c ON c.id = ea.course_id
  WHERE ea.student_id = v_student_id;

  RETURN jsonb_build_object(
    'server_now', now(),
    'status', v_session.status,
    'auto_submit_reason', v_session.auto_submit_reason,
    'expires_at', v_session.expires_at,
    'active_course_id', v_session.active_course_id,
    'violation_count', v_session.violation_count,
    'max_violations', GREATEST(1, COALESCE(v_settings.max_violations, 3)),
    'courses', v_timers
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.heartbeat_exam_session(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_exam_session(
  p_session_id uuid,
  p_is_auto boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_session public.exam_sessions%ROWTYPE;
  v_settings public.exam_settings%ROWTYPE;
  v_final_auto boolean;
  v_reason text := NULL;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_session
  FROM public.exam_sessions
  WHERE id = p_session_id AND student_id = v_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam session not found';
  END IF;

  IF v_session.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'status', v_session.status,
      'auto_submit_reason', v_session.auto_submit_reason,
      'submitted_at', v_session.submitted_at
    );
  END IF;

  SELECT * INTO v_settings FROM public.exam_settings WHERE id = 1;

  IF v_session.violation_count >= GREATEST(1, COALESCE(v_settings.max_violations, 3)) THEN
    v_final_auto := true;
    v_reason := 'violations';
  ELSIF now() >= v_session.expires_at OR p_is_auto THEN
    v_final_auto := true;
    v_reason := 'time_expired';
  ELSE
    v_final_auto := false;
    v_reason := NULL;
  END IF;

  PERFORM public.submit_session_internal(p_session_id, v_final_auto, v_reason);

  SELECT * INTO v_session FROM public.exam_sessions WHERE id = p_session_id;

  RETURN jsonb_build_object(
    'status', v_session.status,
    'auto_submit_reason', v_session.auto_submit_reason,
    'submitted_at', v_session.submitted_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_exam_session(uuid, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.auto_submit_expired_attempts() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_auto_submit_expired_sessions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_student_courses_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_or_resume_session() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.switch_exam_course(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_exam_answer(uuid, uuid, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_exam_violation(uuid, text, text, uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_open_exam_violations(uuid, text[], boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.heartbeat_exam_session(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_exam_session(uuid, boolean) FROM PUBLIC, anon;

-- 8. Enable Supabase Realtime for live Admin Exam Monitoring
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'exam_sessions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_sessions;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'exam_violations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_violations;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'exam_attempts'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_attempts;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'students'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
    END IF;
  END IF;
END $$;
