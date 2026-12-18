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
import type { StudentExamItem } from '../types/cbt';

export function StudentDashboardPage() {
  const { studentProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exams, setExams] = useState<StudentExamItem[]>([]);
  const [resultsPublished, setResultsPublished] = useState(false);

  // Confirmation modal for starting a Sitting exam
  const [confirmSittingExam, setConfirmSittingExam] = useState<StudentExamItem | null>(null);

  const [nowServerMs, setNowServerMs] = useState<number>(Date.now());
  const clockSyncRef = useRef<{ serverMs: number; perfMs: number; wallMs: number }>({
    serverMs: Date.now(),
    perfMs: performance.now(),
    wallMs: Date.now(),
  });
  const refreshTriggeredRef = useRef<Record<string, boolean>>({});

  const loadPortalData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('get_student_portal_data');
    setLoading(false);

    if (rpcErr || !data) {
      setError(rpcErr?.message || 'Unable to load your examinations.');
      return;
    }

    const sMs = data.server_now ? new Date(data.server_now).getTime() : Date.now();
    clockSyncRef.current = { serverMs: sMs, perfMs: performance.now(), wallMs: Date.now() };
    setNowServerMs(sMs);
    setExams((data.exams || []) as StudentExamItem[]);
    setResultsPublished(Boolean(data.results_published));
  }, []);

  useEffect(() => {
    refreshProfile();
    loadPortalData();
  }, [loadPortalData, refreshProfile]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const ref = clockSyncRef.current;
      const elapsed = Math.max(performance.now() - ref.perfMs, Math.max(0, Date.now() - ref.wallMs));
      setNowServerMs(ref.serverMs + elapsed);
    }, 500);
    return () => window.clearInterval(interval);
  }, []);

  const requestFullscreenSafe = async () => {
    try {
      if (
        document.fullscreenEnabled &&
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ExamPage shows fallback gate if browser blocks fullscreen
    }
  };

  const handleLaunchSittingExam = async (exam: StudentExamItem) => {
    setConfirmSittingExam(null);
    await requestFullscreenSafe();
    navigate(`/exam/${exam.id}`);
  };

  const handleLaunchFlexibleCourse = async (exam: StudentExamItem, courseId: string) => {
    if (exam.monitor_tab_switching) {
      await requestFullscreenSafe();
    }
    navigate(`/exam/${exam.id}/${courseId}`);
  };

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
          <div
            role="alert"
            className="p-4 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-48 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] animate-pulse" />
            <div className="h-36 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] animate-pulse" />
          </div>
        ) : exams.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-center space-y-3">
            <BookOpen className="w-9 h-9 text-[#C9A227] mx-auto" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0B1F3A]">
              No Active Examinations for {studentProfile?.level}
            </h2>
            <p className="text-sm text-[#334155] max-w-md mx-auto">
              Your administrator has not published any active exams for your academic level yet.
              Please check back shortly.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {exams.map((exam) => {
              const coursesWithQuestions = exam.courses.filter((c) => c.question_count > 0);
              const totalQuestions = coursesWithQuestions.reduce((sum, c) => sum + c.question_count, 0);

              if (exam.is_sitting) {
                const sess = exam.session;
                const startMs = exam.start_at ? new Date(exam.start_at).getTime() : null;
                const endMs = exam.end_at ? new Date(exam.end_at).getTime() : null;
                const isBefore = startMs !== null && !Number.isNaN(startMs) && nowServerMs < startMs;
                const isAfter = endMs !== null && !Number.isNaN(endMs) && nowServerMs >= endMs;
                const secToOpen = isBefore && startMs !== null ? Math.ceil((startMs - nowServerMs) / 1000) : 0;

                const isCompleted = Boolean(sess && sess.status !== 'in_progress');
                const isInProgress = sess?.status === 'in_progress';
                const remSec =
                  isInProgress && sess
                    ? Math.max(0, Math.ceil((new Date(sess.expires_at).getTime() - nowServerMs) / 1000))
                    : 0;
                const canResume = Boolean(isInProgress && remSec > 0);
                const canStart = !sess && !isBefore && !isAfter && coursesWithQuestions.length > 0;
                const maxV = exam.max_violations ?? 3;

                if (isInProgress && sess && remSec <= 0 && !refreshTriggeredRef.current[sess.id]) {
                  refreshTriggeredRef.current[sess.id] = true;
                  window.setTimeout(() => loadPortalData(), 400);
                }

                return (
                  <section
                    key={exam.id}
                    className="p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-6"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                      <div className="space-y-2 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#0B1F3A] text-white">
                            Sitting Exam
                          </span>
                          <span className="text-xs font-mono font-bold text-[#0B1F3A] border-b-2 border-[#C9A227]">
                            {exam.level}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                          {exam.title}
                        </h2>
                        <p className="text-sm text-[#334155] leading-relaxed">
                          All {exam.courses.length} course(s) are written together in one continuous,
                          supervised full-screen sitting. You can move between the courses inside
                          the exam, but you must stay on this page until you finish.
                        </p>
                      </div>

                      <div className="shrink-0 flex flex-col items-stretch sm:items-end justify-center gap-3 min-w-[240px]">
                        {isCompleted && sess ? (
                          <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-left sm:text-right space-y-1">
                            <div
                              className={`inline-flex items-center gap-2 text-sm font-bold ${
                                sess.auto_submit_reason === 'violations'
                                  ? 'text-red-700'
                                  : 'text-emerald-800'
                              }`}
                            >
                              {sess.auto_submit_reason === 'violations' ? (
                                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              )}
                              <span>
                                {sess.auto_submit_reason === 'violations'
                                  ? 'Auto-Submitted (Violations)'
                                  : sess.status === 'auto_submitted'
                                    ? 'Auto-Submitted (Time Expired)'
                                    : 'Examination Submitted'}
                              </span>
                            </div>
                            <p className="text-xs text-[#334155]">
                              {formatDateTime(sess.submitted_at, true)}
                            </p>
                            <p className="text-xs text-[#334155]">
                              {resultsPublished
                                ? 'Scores are available on the Results page.'
                                : 'Results hidden until admin releases them.'}
                            </p>
                          </div>
                        ) : canResume && sess ? (
                          <>
                            <div className="p-3.5 rounded-lg bg-amber-50 border border-[#C9A227] text-left sm:text-right">
                              <p className="text-xs font-semibold text-[#0B1F3A] uppercase tracking-wider">
                                In Progress · Timer Running
                              </p>
                              <p className="text-2xl font-mono-tabular font-bold text-red-700 mt-0.5">
                                {formatCountdown(remSec)}
                              </p>
                              {sess.violation_count > 0 && (
                                <p className="text-xs text-red-700 font-medium mt-1">
                                  Leaves: {sess.violation_count} / {maxV}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleLaunchSittingExam(exam)}
                              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
                            >
                              <PlayCircle className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                              <span>Resume Sitting Exam</span>
                              <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                            </button>
                          </>
                        ) : isBefore ? (
                          <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-center sm:text-right space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#0B1F3A] inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                              <span>Opens In</span>
                            </p>
                            <p className="text-2xl font-mono-tabular font-bold text-[#0B1F3A]">
                              {formatCountdown(secToOpen)}
                            </p>
                            <p className="text-xs text-[#334155]">{formatDateTime(exam.start_at)}</p>
                          </div>
                        ) : isAfter ? (
                          <div className="p-4 rounded-lg bg-white border border-red-300 text-left sm:text-right space-y-1">
                            <p className="text-sm font-bold text-red-700 inline-flex items-center gap-1.5">
                              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Window Closed</span>
                            </p>
                            <p className="text-xs text-[#334155]">
                              Closed {formatDateTime(exam.end_at)}
                            </p>
                          </div>
                        ) : coursesWithQuestions.length === 0 ? (
                          <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-sm text-[#334155] inline-flex items-center gap-2">
                            <Lock className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
                            <span>No questions published yet</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canStart}
                            onClick={() => setConfirmSittingExam(exam)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
                          >
                            <Maximize2 className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                            <span>Start Sitting Exam</span>
                            <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#E2E8F0] text-xs">
                      <div className="p-3 rounded-lg bg-white border border-[#E2E8F0]">
                        <span className="text-[#334155] block">Total Duration</span>
                        <span className="text-sm font-bold text-[#0B1F3A] font-mono">
                          {exam.total_duration_minutes} min
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#E2E8F0]">
                        <span className="text-[#334155] block">Questions</span>
                        <span className="text-sm font-bold text-[#0B1F3A] font-mono">
                          {totalQuestions} ({coursesWithQuestions.length} courses)
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#E2E8F0]">
                        <span className="text-[#334155] block">Exam Window</span>
                        <span className="font-mono font-semibold text-[#0B1F3A]">
                          {exam.start_at ? formatDateTime(exam.start_at) : 'Open now'}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white border border-[#E2E8F0]">
                        <span className="text-[#334155] block">Leave Limit</span>
                        <span className="text-sm font-bold text-[#0B1F3A] font-mono">
                          {maxV} max (auto-submit)
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {exam.courses.map((course) => (
                        <div
                          key={course.id}
                          className="p-4 rounded-lg bg-white border border-[#E2E8F0] space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="font-bold text-[#0B1F3A]">{course.code}</span>
                            <span className="text-[#334155]">
                              {exam.use_course_timers ? `${course.duration_minutes}m · ` : ''}
                              {course.question_count} Qs
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[#0B1F3A]">{course.name}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              // FLEXIBLE EXAM (Sitting OFF)
              return (
                <section
                  key={exam.id}
                  className="p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-5"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-white text-[#0B1F3A] border border-[#0B1F3A]/40">
                        Flexible Exam
                      </span>
                      <span className="text-xs font-mono font-bold text-[#0B1F3A] border-b-2 border-[#C9A227]">
                        {exam.level}
                      </span>
                      {exam.monitor_tab_switching && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300">
                          Tab Monitoring On
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">{exam.title}</h2>
                    <p className="text-sm text-[#334155]">
                      Take these courses separately in any order. Each course has its own timer and
                      one attempt.
                      {exam.monitor_tab_switching && exam.max_violations
                        ? ` Leaving the exam is recorded and auto-submits at ${exam.max_violations} violations.`
                        : exam.monitor_tab_switching
                          ? ' Leaving the exam is recorded and reported to the administrator.'
                          : ''}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {exam.courses.map((course) => {
                      const csess = course.session;
                      const catt = course.attempt;
                      const cStartMs = course.start_at ? new Date(course.start_at).getTime() : null;
                      const cEndMs = course.end_at ? new Date(course.end_at).getTime() : null;
                      const isBefore = cStartMs !== null && !Number.isNaN(cStartMs) && nowServerMs < cStartMs;
                      const isAfter = cEndMs !== null && !Number.isNaN(cEndMs) && nowServerMs >= cEndMs;
                      const secToOpen = isBefore && cStartMs !== null ? Math.ceil((cStartMs - nowServerMs) / 1000) : 0;

                      const isDone = Boolean(
                        (csess && csess.status !== 'in_progress') ||
                          (catt && catt.status !== 'in_progress')
                      );
                      const isInProgress = csess?.status === 'in_progress' || catt?.status === 'in_progress';
                      const expIso = csess?.expires_at || catt?.expires_at || null;
                      const remSec =
                        isInProgress && expIso
                          ? Math.max(0, Math.ceil((new Date(expIso).getTime() - nowServerMs) / 1000))
                          : 0;

                      return (
                        <div
                          key={course.id}
                          className="p-5 rounded-xl bg-white border border-[#E2E8F0] flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span className="font-bold text-[#0B1F3A]">{course.code}</span>
                              <span className="text-[#334155]">
                                {course.duration_minutes} min · {course.question_count} Qs
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-[#0B1F3A]">{course.name}</h3>
                            {(course.start_at || course.end_at) && (
                              <p className="text-[11px] text-[#334155] font-mono">
                                {course.start_at ? `Opens: ${formatDateTime(course.start_at)}` : ''}
                                {course.start_at && course.end_at ? ' · ' : ''}
                                {course.end_at ? `Closes: ${formatDateTime(course.end_at)}` : ''}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[#E2E8F0]">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {csess?.auto_submit_reason === 'violations'
                                    ? 'Auto-Submitted (Violations)'
                                    : csess?.status === 'auto_submitted' || catt?.status === 'auto_submitted'
                                      ? 'Auto-Submitted (Time Up)'
                                      : 'Submitted'}
                                </span>
                              </span>
                            ) : isInProgress && remSec > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleLaunchFlexibleCourse(exam, course.id)}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#143159] cursor-pointer"
                              >
                                <PlayCircle className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                                <span>Resume ({formatCountdown(remSec)} left)</span>
                              </button>
                            ) : isBefore ? (
                              <div className="text-xs font-mono text-[#0B1F3A] flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                                <span>Opens in {formatCountdown(secToOpen)}</span>
                              </div>
                            ) : isAfter ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Window Closed</span>
                              </span>
                            ) : course.question_count === 0 ? (
                              <span className="text-xs text-[#334155]">Awaiting questions</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleLaunchFlexibleCourse(exam, course.id)}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#143159] cursor-pointer"
                              >
                                <span>Start {course.code}</span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Sitting Exams */}
      {confirmSittingExam && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/75 flex items-center justify-center p-4">
          <div className="max-w-lg w-full p-6 sm:p-7 rounded-xl bg-white border-2 border-[#0B1F3A] shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-[#C9A227] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 className="text-lg font-bold text-[#0B1F3A]">Start Sitting Examination?</h3>
                <p className="text-sm font-semibold text-[#0B1F3A] mt-1">
                  This is a sitting exam. You must stay on this page until you finish.
                </p>
              </div>
            </div>

            <ul className="text-xs sm:text-sm text-[#334155] space-y-2 bg-[#F5F7FA] p-4 rounded-lg border border-[#E2E8F0] list-disc pl-6">
              <li>The exam opens in full-screen mode and must remain full-screen until submission.</li>
              <li>
                All {confirmSittingExam.courses.length} course(s) are completed in this single
                session ({confirmSittingExam.total_duration_minutes} minutes total).
              </li>
              <li>
                Switching tabs, minimizing the browser, exiting full-screen, or refreshing is
                recorded and reported to the administrator while the timer keeps running.
              </li>
              <li>
                Reaching{' '}
                <strong className="text-[#0B1F3A]">
                  {confirmSittingExam.max_violations ?? 3}
                </strong>{' '}
                recorded violations will auto-submit your exam immediately.
              </li>
              <li>Copy, paste, right-click, and the back button are disabled.</li>
            </ul>

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSittingExam(null)}
                className="px-4 py-2.5 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleLaunchSittingExam(confirmSittingExam)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#143159] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                <span>I Understand, Start Sitting Exam</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </BrandShell>
  );
}
