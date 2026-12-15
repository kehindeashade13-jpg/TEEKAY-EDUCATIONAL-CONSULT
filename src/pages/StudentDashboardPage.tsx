import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, Clock, Lock, PlayCircle } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { ExamSettings, StudentCourseSummary } from '../types/cbt';

function formatWindowTime(iso: string | null): string {
  if (!iso) return 'Open';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Open';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StudentDashboardPage() {
  const { studentProfile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<StudentCourseSummary[]>([]);
  const [settings, setSettings] = useState<ExamSettings | null>(null);
  const [serverNowMs, setServerNowMs] = useState<number>(Date.now());
  const [resultsPublished, setResultsPublished] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('get_student_courses_summary');
    setLoading(false);

    if (rpcErr || !data) {
      setError(rpcErr?.message || 'Unable to load examination courses.');
      return;
    }

    setCourses((data.courses || []) as StudentCourseSummary[]);
    setSettings((data.settings || null) as ExamSettings | null);
    setServerNowMs(data.server_now ? new Date(data.server_now).getTime() : Date.now());
    setResultsPublished(Boolean(data.results_published));
  }, []);

  useEffect(() => {
    refreshProfile();
    loadSummary();
  }, [loadSummary, refreshProfile]);

  const getCourseAvailability = (c: StudentCourseSummary) => {
    if (!c.is_active) return { canEnter: false, reason: 'Course Inactive' };
    if (c.question_count === 0) return { canEnter: false, reason: 'No Questions Available' };
    if (c.attempt && c.attempt.status !== 'in_progress') {
      return { canEnter: false, reason: 'Completed (1 Attempt Only)' };
    }

    const startIso =
      settings?.timing_mode === 'whole_exam'
        ? settings.global_start_at
        : c.start_at || settings?.global_start_at || null;
    const endIso =
      settings?.timing_mode === 'whole_exam'
        ? settings.global_end_at
        : c.end_at || settings?.global_end_at || null;

    if (startIso && serverNowMs < new Date(startIso).getTime()) {
      return { canEnter: false, reason: `Opens ${formatWindowTime(startIso)}` };
    }
    if (endIso && serverNowMs >= new Date(endIso).getTime()) {
      return { canEnter: false, reason: 'Examination Window Closed' };
    }
    return { canEnter: true, reason: c.attempt?.status === 'in_progress' ? 'Resume Exam' : 'Start Exam' };
  };

  return (
    <BrandShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Student Identity Banner */}
        <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/20 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0A2342]">
              Registered Candidate Profile
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0A2342]">
              {studentProfile?.full_name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700 font-mono tabular-nums pt-1">
              <span>
                Level: <strong className="text-[#0A2342]">{studentProfile?.level}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span>
                Matric No: <strong className="text-[#0A2342]">{studentProfile?.matric_number}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="font-sans text-slate-600">{studentProfile?.email}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/results"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[#0A2342] text-[#0A2342] font-semibold text-sm hover:bg-white transition-colors"
            >
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>{resultsPublished ? 'View Published Results' : 'Results Status'}</span>
            </Link>
          </div>
        </div>

        {/* Timing Mode Notice */}
        {settings && (
          <div className="p-4 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm text-slate-700">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#0A2342] shrink-0" aria-hidden="true" />
              <span>
                {settings.timing_mode === 'whole_exam' ? (
                  <>
                    Whole-Exam Timer Active:{' '}
                    <strong className="text-[#0A2342] font-mono tabular-nums">
                      {settings.whole_exam_duration_minutes} minutes
                    </strong>{' '}
                    shared across all 4 courses.
                  </>
                ) : (
                  <>
                    Per-Course Timer Active: Each course uses its individual time limit.
                  </>
                )}
              </span>
            </div>
            {(settings.global_start_at || settings.global_end_at) && (
              <span className="text-xs text-slate-600 font-mono">
                Window: {formatWindowTime(settings.global_start_at)} –{' '}
                {formatWindowTime(settings.global_end_at)}
              </span>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="p-4 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm">
            {error}
          </div>
        )}

        {/* 4 Available Courses */}
        <div>
          <h2 className="text-xl font-bold text-[#0A2342] mb-4">Available Courses</h2>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-48 rounded-xl bg-[#F4F7FB] border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {courses.map((course) => {
                const status = getCourseAvailability(course);
                const submitted = course.attempt && course.attempt.status !== 'in_progress';
                const inProgress = course.attempt?.status === 'in_progress';

                return (
                  <div
                    key={course.id}
                    className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15 hover:border-[#0A2342]/40 transition-colors flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs font-mono text-[#0A2342]">
                        <span className="font-semibold">
                          Course 0{course.course_number} · {course.code}
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          {settings?.timing_mode === 'whole_exam'
                            ? `${settings.whole_exam_duration_minutes}m (Shared)`
                            : `${course.duration_minutes} mins`}{' '}
                          · {course.question_count} Questions
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-[#0A2342]">{course.name}</h3>
                      {course.description && (
                        <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      {submitted ? (
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Submitted · One attempt completed</span>
                        </div>
                      ) : !status.canEnter ? (
                        <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{status.reason}</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 text-xs text-slate-700">
                          <PlayCircle className="w-4 h-4 text-[#0A2342] shrink-0" aria-hidden="true" />
                          <span>{inProgress ? 'Attempt in progress' : 'Ready to begin (1 attempt)'}</span>
                        </div>
                      )}

                      {status.canEnter && (
                        <button
                          type="button"
                          onClick={() => navigate(`/exam/${course.id}`)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0A2342] text-white font-semibold text-xs hover:bg-[#133563] transition-colors cursor-pointer"
                        >
                          <span>{status.reason}</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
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
