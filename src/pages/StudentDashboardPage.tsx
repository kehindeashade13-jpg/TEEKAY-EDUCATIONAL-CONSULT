import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  Maximize2,
  PlayCircle,
  ShieldAlert,
} from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { formatCountdown, formatDateTime } from '../lib/examFormat';
import { supabase } from '../lib/supabase';
import type { ExamSessionRecord, ExamSettings, StudentCourseSummary } from '../types/cbt';

export function StudentDashboardPage() {
  const { studentProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<StudentCourseSummary[]>([]);
  const [settings, setSettings] = useState<ExamSettings | null>(null);
  const [examSession, setExamSession] = useState<ExamSessionRecord | null>(null);
  const [resultsPublished, setResultsPublished] = useState(false);

  const [nowServerMs, setNowServerMs] = useState<number>(Date.now());
  const clockSyncRef = useRef<{ serverMs: number; perfMs: number; wallMs: number }>({
    serverMs: Date.now(),
    perfMs: performance.now(),
    wallMs: Date.now(),
  });
  const wasBeforeWindowRef = useRef(false);
  const autoExpiredRefreshRef = useRef<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('get_student_courses_summary');
    setLoading(false);

    if (rpcErr || !data) {
      setError(rpcErr?.message || 'Unable to load examination details.');
      return;
    }

    const sMs = data.server_now ? new Date(data.server_now).getTime() : Date.now();
    clockSyncRef.current = { serverMs: sMs, perfMs: performance.now(), wallMs: Date.now() };
    setNowServerMs(sMs);
    setCourses((data.courses || []) as StudentCourseSummary[]);
    setSettings((data.settings || null) as ExamSettings | null);
    setExamSession((data.session || null) as ExamSessionRecord | null);
    setResultsPublished(Boolean(data.results_published));
  }, []);

  useEffect(() => {
    refreshProfile();
    loadSummary();
  }, [loadSummary, refreshProfile]);

  // Keep server-synced countdown ticking every second for window open & active session remaining time
  useEffect(() => {
    const interval = window.setInterval(() => {
      const ref = clockSyncRef.current;
      const elapsed = Math.max(performance.now() - ref.perfMs, Math.max(0, Date.now() - ref.wallMs));
      setNowServerMs(ref.serverMs + elapsed);
    }, 500);
    return () => window.clearInterval(interval);
  }, []);

  const handleEnterExam = async () => {
    // Request full-screen directly inside the user click gesture before routing
    try {
      if (document.fullscreenEnabled && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ExamPage displays a full-screen prompt fallback if browser blocks or doesn't support it
    }
    navigate('/exam');
  };

  const activeCoursesWithQuestions = courses.filter((c) => c.is_active && c.question_count > 0);
  const totalQuestions = activeCoursesWithQuestions.reduce((sum, c) => sum + c.question_count, 0);
  const maxViolations = settings?.max_violations ?? 3;
  const totalDurationMinutes = settings?.whole_exam_duration_minutes ?? 90;
  const useCourseTimers = Boolean(settings?.use_course_timers);

  const startMs = settings?.global_start_at ? new Date(settings.global_start_at).getTime() : null;
  const endMs = settings?.global_end_at ? new Date(settings.global_end_at).getTime() : null;

  const isBeforeWindow = startMs !== null && !Number.isNaN(startMs) && nowServerMs < startMs;
  const isAfterWindow = endMs !== null && !Number.isNaN(endMs) && nowServerMs >= endMs;
  const secondsUntilOpen = isBeforeWindow && startMs !== null ? Math.ceil((startMs - nowServerMs) / 1000) : 0;

  const sessionCompleted = examSession && examSession.status !== 'in_progress';
  const sessionInProgress = examSession?.status === 'in_progress';
  const sessionRemainingSec =
    sessionInProgress && examSession
      ? Math.max(0, Math.ceil((new Date(examSession.expires_at).getTime() - nowServerMs) / 1000))
      : 0;

  const canStartNew =
    !examSession && !isBeforeWindow && !isAfterWindow && activeCoursesWithQuestions.length > 0;
  const canResume = Boolean(sessionInProgress && sessionRemainingSec > 0);

  // Re-sync with server once when countdown opens the window or an active session expires
  useEffect(() => {
    if (isBeforeWindow) {
      wasBeforeWindowRef.current = true;
    } else if (wasBeforeWindowRef.current && !loading) {
      wasBeforeWindowRef.current = false;
      loadSummary();
    }
  }, [isBeforeWindow, loadSummary, loading]);

  useEffect(() => {
    if (
      sessionInProgress &&
      examSession &&
      sessionRemainingSec <= 0 &&
      !loading &&
      autoExpiredRefreshRef.current !== examSession.id
    ) {
      autoExpiredRefreshRef.current = examSession.id;
      loadSummary();
    }
  }, [examSession, loadSummary, loading, sessionInProgress, sessionRemainingSec]);

  return (
    <BrandShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Student Identity Banner */}
        <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0B1F3A] border-b-2 border-[#C9A227] inline-block pb-0.5">
              TEEKAY EDUCATIONAL CONSULT · Candidate Profile
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] pt-1">
              {studentProfile?.full_name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#334155] font-mono tabular-nums pt-1">
              <span>
                Level: <strong className="text-[#0B1F3A]">{studentProfile?.level}</strong>
              </span>
              <span aria-hidden="true" className="text-[#C9A227]">
                ·
              </span>
              <span>
                Matric No: <strong className="text-[#0B1F3A]">{studentProfile?.matric_number}</strong>
              </span>
              <span aria-hidden="true" className="text-[#C9A227]">
                ·
              </span>
              <span className="font-sans text-[#334155]">{studentProfile?.email}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/results"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] font-semibold text-sm hover:bg-[#F5F7FA] transition-colors"
            >
              <Award className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
              <span>{resultsPublished ? 'View Published Results' : 'Results Status'}</span>
            </Link>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm">
            {error}
          </div>
        )}

        {/* Single-Sitting Exam Control Card */}
        {loading ? (
          <div className="h-56 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] animate-pulse" />
        ) : (
          <section className="p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#0B1F3A]">
                  Single-Sitting Examination Session
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                  {settings?.title || 'TEEKAY EDUCATIONAL CONSULT CBT'}
                </h2>
                <p className="text-sm text-[#334155] leading-relaxed">
                  All {activeCoursesWithQuestions.length || 4} examination courses are written together in
                  one continuous, supervised sitting. You may switch between the courses inside the exam,
                  but you must remain on the exam screen until you submit or time runs out.
                </p>
              </div>

              {/* Action / Status Area */}
              <div className="shrink-0 flex flex-col items-stretch sm:items-end justify-center gap-3 min-w-[240px]">
                {sessionCompleted ? (
                  <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-left sm:text-right space-y-1.5">
                    <div
                      className={`inline-flex items-center gap-2 text-sm font-bold ${
                        examSession.auto_submit_reason === 'violations'
                          ? 'text-red-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      {examSession.auto_submit_reason === 'violations' ? (
                        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {examSession.auto_submit_reason === 'violations'
                          ? 'Auto-Submitted (Violations)'
                          : examSession.status === 'auto_submitted'
                            ? 'Auto-Submitted (Time Expired)'
                            : 'Examination Submitted'}
                      </span>
                    </div>
                    <p className="text-xs text-[#334155]">
                      Submitted {formatDateTime(examSession.submitted_at, true)}
                    </p>
                    <p className="text-xs text-[#334155]">
                      {resultsPublished
                        ? 'Your results are ready to view.'
                        : 'Results remain hidden until released by the admin.'}
                    </p>
                  </div>
                ) : canResume ? (
                  <>
                    <div className="p-3.5 rounded-lg bg-amber-50 border border-[#C9A227] text-left sm:text-right">
                      <p className="text-xs font-semibold text-[#0B1F3A] uppercase tracking-wider">
                        Exam In Progress · Timer Running
                      </p>
                      <p className="text-2xl font-mono-tabular font-bold text-red-700 mt-0.5">
                        {formatCountdown(sessionRemainingSec)}
                      </p>
                      {examSession && examSession.violation_count > 0 && (
                        <p className="text-xs text-red-700 font-medium mt-1">
                          Recorded leaves: {examSession.violation_count} of {maxViolations}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleEnterExam}
                      className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] transition-colors cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                      <span>Resume Examination</span>
                      <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                    </button>
                  </>
                ) : sessionInProgress && sessionRemainingSec <= 0 ? (
                  <button
                    type="button"
                    onClick={loadSummary}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] font-semibold text-sm hover:bg-[#F5F7FA] cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                    <span>Finalizing Time-Up — Refresh Status</span>
                  </button>
                ) : isBeforeWindow ? (
                  <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-center sm:text-right space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0B1F3A] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                      <span>Exam Opens In</span>
                    </p>
                    <p className="text-2xl font-mono-tabular font-bold text-[#0B1F3A]">
                      {formatCountdown(secondsUntilOpen)}
                    </p>
                    <p className="text-xs text-[#334155]">
                      Starts {formatDateTime(settings?.global_start_at)}
                    </p>
                  </div>
                ) : isAfterWindow ? (
                  <div className="p-4 rounded-lg bg-white border border-red-300 text-left sm:text-right space-y-1">
                    <p className="text-sm font-bold text-red-700 inline-flex items-center gap-1.5">
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Examination Window Closed</span>
                    </p>
                    <p className="text-xs text-[#334155]">
                      Closed {formatDateTime(settings?.global_end_at)}. Late students cannot start.
                    </p>
                  </div>
                ) : activeCoursesWithQuestions.length === 0 ? (
                  <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-sm text-[#334155] inline-flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
                    <span>No questions published yet</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canStartNew}
                    onClick={handleEnterExam}
                    className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                    <span>Start Examination (Full-Screen)</span>
                    <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Key Exam Metadata Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-[#E2E8F0]">
              <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0]">
                <span className="text-xs text-[#334155] block">Total Duration</span>
                <span className="text-base font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
                  {totalDurationMinutes} minutes
                </span>
                {useCourseTimers && (
                  <span className="text-[11px] text-[#334155]">+ individual course timers</span>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0]">
                <span className="text-xs text-[#334155] block">Total Questions</span>
                <span className="text-base font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
                  {totalQuestions} across {activeCoursesWithQuestions.length} courses
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0]">
                <span className="text-xs text-[#334155] block">Exam Window</span>
                <span className="text-xs font-semibold text-[#0B1F3A] font-mono mt-1 block">
                  {settings?.global_start_at ? formatDateTime(settings.global_start_at) : 'Open now'}
                </span>
                <span className="text-xs text-[#334155] font-mono block">
                  to {settings?.global_end_at ? formatDateTime(settings.global_end_at) : 'No cutoff set'}
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0]">
                <span className="text-xs text-[#334155] block">Leave Violation Limit</span>
                <span className="text-base font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
                  {maxViolations} {maxViolations === 1 ? 'warning' : 'warnings'} max
                </span>
                <span className="text-[11px] text-[#334155]">Auto-submits at limit</span>
              </div>
            </div>

            {/* Examination Rules Notice */}
            {!sessionCompleted && (
              <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] border-l-4 border-l-[#C9A227] flex items-start gap-3 text-xs sm:text-sm text-[#334155]">
                <AlertTriangle className="w-5 h-5 text-[#C9A227] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#0B1F3A]">Supervised Examination Rules</p>
                  <p className="leading-relaxed">
                    The exam opens in full-screen mode. Switching tabs or apps, minimizing the browser,
                    exiting full-screen, or refreshing/closing the page is recorded and reported to the
                    administrator while the timer continues running. Reaching{' '}
                    <strong className="text-[#0B1F3A]">{maxViolations}</strong> recorded{' '}
                    {maxViolations === 1 ? 'violation' : 'violations'} will automatically submit your
                    entire exam. Copy, paste, right-click, and the back button are disabled.
                  </p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4 Courses Included in This Sitting (Preview) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-bold text-[#0B1F3A]">Courses Included in This Exam</h2>
            <span className="text-xs text-[#334155]">
              Switch freely between all courses once your exam session begins
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-36 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {courses.map((course) => {
                const attemptDone = course.attempt && course.attempt.status !== 'in_progress';
                return (
                  <div
                    key={course.id}
                    className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs font-mono">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                          <BookOpen className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                          <span>
                            Course 0{course.course_number} · {course.code}
                          </span>
                        </span>
                        <span className="text-[#334155] tabular-nums">
                          {useCourseTimers ? `${course.duration_minutes} mins · ` : ''}
                          {course.question_count} Questions
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[#0B1F3A]">{course.name}</h3>
                      {course.description && (
                        <p className="text-sm text-[#334155] leading-relaxed">{course.description}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                      {!course.is_active ? (
                        <span className="text-[#334155]">Not included (inactive)</span>
                      ) : course.question_count === 0 ? (
                        <span className="text-[#334155]">Awaiting questions</span>
                      ) : attemptDone ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {course.attempt?.auto_submit_reason === 'course_time_expired'
                              ? 'Course time ended (saved)'
                              : 'Submitted'}
                          </span>
                        </span>
                      ) : sessionInProgress ? (
                        <span className="font-semibold text-[#0B1F3A]">In active session</span>
                      ) : (
                        <span className="text-[#334155]">Included in single sitting</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </BrandShell>
  );
}
