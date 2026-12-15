-- ============================================================================
-- TEEKAY EDUCATION CONSULT - Computer-Based Test (CBT) Supabase Schema & RLS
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
  title text NOT NULL DEFAULT 'TEEKAY CBT EXAMINATION',
  timing_mode text NOT NULL DEFAULT 'per_course' CHECK (timing_mode IN ('per_course', 'whole_exam')),
  whole_exam_duration_minutes int NOT NULL DEFAULT 60 CHECK (whole_exam_duration_minutes > 0),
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

INSERT INTO public.exam_settings (id, title, timing_mode, whole_exam_duration_minutes)
VALUES (1, 'TEEKAY EDUCATION CONSULT CBT', 'per_course', 90)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.courses (course_number, code, name, description, duration_minutes, is_active)
VALUES
  (1, 'CRS 101', 'Use of English & Communication', 'Grammar, comprehension, and academic writing assessment.', 30, true),
  (2, 'CRS 102', 'General Mathematics & Logic', 'Quantitative reasoning, algebra, and analytical problem solving.', 30, true),
  (3, 'CRS 103', 'General Studies & Digital Literacy', 'Foundational computing, ethics, and contemporary knowledge.', 30, true),
  (4, 'CRS 104', 'Core Discipline Assessment', 'Specialized subject evaluation for registered candidates.', 30, true)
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
