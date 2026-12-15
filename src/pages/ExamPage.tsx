import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { ExamSessionPayload, OptionKey } from '../types/cbt';

const DISPLAY_LABELS: OptionKey[] = ['A', 'B', 'C', 'D'];

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function ExamPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { studentProfile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<ExamSessionPayload | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const timerStartRef = useRef<{ initialMs: number; perfStart: number } | null>(null);
  const autoSubmitTriggeredRef = useRef(false);

  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [tabWarningOpen, setTabWarningOpen] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  useEffect(() => {
    if (!supabase || !courseId) return;
    let mounted = true;

    (async () => {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase.rpc('start_or_resume_exam', {
        p_course_id: courseId,
      });

      if (!mounted) return;
      setLoading(false);

      if (error || !data) {
        setLoadError(error?.message || 'Unable to start examination.');
        return;
      }

      const payload = data as ExamSessionPayload;
      setSessionData(payload);
      setTabSwitchCount(payload.tab_switch_count || 0);

      const ansMap: Record<string, OptionKey | null> = {};
      const flagMap: Record<string, boolean> = {};
      for (const a of payload.answers || []) {
        ansMap[a.question_id] = a.selected_option;
        flagMap[a.question_id] = a.is_flagged;
      }

      const localKey = `teekay_exam_backup_${payload.attempt_id}`;
      try {
        const rawBackup = localStorage.getItem(localKey);
        if (rawBackup) {
          const parsed = JSON.parse(rawBackup) as {
            answers?: Record<string, OptionKey | null>;
            flags?: Record<string, boolean>;
          };
          if (parsed.answers) Object.assign(ansMap, parsed.answers);
          if (parsed.flags) Object.assign(flagMap, parsed.flags);
        }
      } catch {
        // Ignore corrupted backup
      }

      setAnswers(ansMap);
      setFlags(flagMap);

      const serverNowMs = new Date(payload.server_now).getTime();
      const expiresMs = new Date(payload.expires_at).getTime();
      const initialMs = Math.max(0, expiresMs - serverNowMs);
      timerStartRef.current = { initialMs, perfStart: performance.now() };
      setRemainingSeconds(Math.ceil(initialMs / 1000));
    })();

    return () => {
      mounted = false;
    };
  }, [courseId]);

  const executeSubmit = useCallback(
    async (isAuto: boolean) => {
      if (!supabase || !sessionData || submitting || submittedSuccess) return;
      setSubmitting(true);
      setConfirmSubmitOpen(false);

      const localKey = `teekay_exam_backup_${sessionData.attempt_id}`;
      for (const q of sessionData.questions) {
        const sel = answers[q.id] ?? null;
        const flg = Boolean(flags[q.id]);
        if (sel !== null || flg) {
          await supabase.rpc('save_exam_answer', {
            p_attempt_id: sessionData.attempt_id,
            p_question_id: q.id,
            p_selected_option: sel,
            p_is_flagged: flg,
          });
        }
      }

      const { error } = await supabase.rpc('submit_exam_attempt', {
        p_attempt_id: sessionData.attempt_id,
        p_is_auto: isAuto,
      });

      setSubmitting(false);
      if (!error) {
        try {
          localStorage.removeItem(localKey);
        } catch {
          // ignore
        }
        setSubmittedSuccess(true);
      }
    },
    [answers, flags, sessionData, submittedSuccess, submitting]
  );

  useEffect(() => {
    if (!sessionData || submittedSuccess) return;

    const interval = window.setInterval(() => {
      const ref = timerStartRef.current;
      if (!ref) return;
      const elapsed = performance.now() - ref.perfStart;
      const leftMs = Math.max(0, ref.initialMs - elapsed);
      const leftSec = Math.ceil(leftMs / 1000);
      setRemainingSeconds(leftSec);

      if (leftSec <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        executeSubmit(true);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [executeSubmit, sessionData, submittedSuccess]);

  useEffect(() => {
    if (!sessionData || submittedSuccess) return;

    const handleVisibility = async () => {
      if (document.hidden && supabase) {
        setTabWarningOpen(true);
        const { data } = await supabase.rpc('record_tab_switch', {
          p_attempt_id: sessionData.attempt_id,
        });
        if (typeof data === 'number') setTabSwitchCount(data);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'a', 'u', 's', 'p'].includes(e.key.toLowerCase())) ||
        e.key === 'F12'
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sessionData, submittedSuccess]);

  const persistAnswer = async (
    questionId: string,
    selectedOption: OptionKey | null,
    isFlagged: boolean
  ) => {
    if (!sessionData) return;

    const nextAnswers = { ...answers, [questionId]: selectedOption };
    const nextFlags = { ...flags, [questionId]: isFlagged };
    setAnswers(nextAnswers);
    setFlags(nextFlags);

    const localKey = `teekay_exam_backup_${sessionData.attempt_id}`;
    try {
      localStorage.setItem(
        localKey,
        JSON.stringify({ answers: nextAnswers, flags: nextFlags })
      );
    } catch {
      // ignore storage quota
    }

    if (!supabase) return;
    setSaveState('saving');
    const { data, error } = await supabase.rpc('save_exam_answer', {
      p_attempt_id: sessionData.attempt_id,
      p_question_id: questionId,
      p_selected_option: selectedOption,
      p_is_flagged: isFlagged,
    });

    if (error) {
      setSaveState('offline');
      return;
    }

    if (data?.expired) {
      setSubmittedSuccess(true);
      return;
    }

    setSaveState('saved');
  };

  useEffect(() => {
    if (!sessionData || submittedSuccess) return;
    const handleOnline = async () => {
      if (!supabase) return;
      for (const q of sessionData.questions) {
        const sel = answers[q.id] ?? null;
        const flg = Boolean(flags[q.id]);
        if (sel !== null || flg) {
          await supabase.rpc('save_exam_answer', {
            p_attempt_id: sessionData.attempt_id,
            p_question_id: q.id,
            p_selected_option: sel,
            p_is_flagged: flg,
          });
        }
      }
      setSaveState('saved');
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [answers, flags, sessionData, submittedSuccess]);

  if (loading) {
    return (
      <BrandShell hideFooter lockNavigation>
        <div className="max-w-3xl mx-auto px-6 py-24 text-center text-[#334155]">
          Preparing your randomized examination paper...
        </div>
      </BrandShell>
    );
  }

  if (loadError) {
    return (
      <BrandShell>
        <div className="max-w-xl mx-auto px-4 py-16">
          <div className="p-8 rounded-xl bg-[#F5F7FA] border border-red-300 space-y-4 text-center">
            <AlertTriangle className="w-10 h-10 text-red-700 mx-auto" aria-hidden="true" />
            <h1 className="text-xl font-bold text-[#0B1F3A]">Unable to Open Examination</h1>
            <p className="text-sm text-[#334155]">{loadError}</p>
            <Link
              to="/student/dashboard"
              className="inline-block px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159]"
            >
              Return to Student Dashboard
            </Link>
          </div>
        </div>
      </BrandShell>
    );
  }

  if (submittedSuccess) {
    return (
      <BrandShell>
        <div className="max-w-xl mx-auto px-4 py-16 sm:py-24">
          <div className="p-8 sm:p-10 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-center space-y-5">
            <CheckCircle2 className="w-12 h-12 text-[#C9A227] mx-auto" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-[#0B1F3A]">Submission Confirmed</h1>
            <p className="text-base text-[#334155] leading-relaxed">
              Your exam has been submitted successfully. Results will be available once released by the admin.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigate('/student/dashboard', { replace: true })}
                className="px-6 py-3 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
              >
                Return to Student Dashboard
              </button>
            </div>
          </div>
        </div>
      </BrandShell>
    );
  }

  if (!sessionData || sessionData.questions.length === 0) return null;

  const currentQuestion = sessionData.questions[currentIndex];
  const currentAnswer = answers[currentQuestion.id] ?? null;
  const currentFlagged = Boolean(flags[currentQuestion.id]);
  const answeredCount = sessionData.questions.filter((q) => Boolean(answers[q.id])).length;
  const isUrgent = remainingSeconds <= 120;

  return (
    <BrandShell hideFooter lockNavigation>
      <div
        className="exam-no-select max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Top Student & Timer Bar */}
        <div className="sticky top-[73px] z-30 p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-mono font-semibold text-[#0B1F3A]">
              {sessionData.course.code} — {sessionData.course.name}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#334155]">
              <span className="font-semibold text-[#0B1F3A]">{studentProfile?.full_name}</span>
              <span aria-hidden="true" className="text-[#C9A227]">
                ·
              </span>
              <span className="font-mono font-semibold text-[#0B1F3A]">{studentProfile?.level}</span>
              <span aria-hidden="true" className="text-[#C9A227]">
                ·
              </span>
              <span className="font-mono text-[#334155]">{studentProfile?.matric_number}</span>
            </div>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-5">
            <div className="text-xs text-[#334155]">
              {saveState === 'saving' && 'Saving...'}
              {saveState === 'saved' && <span className="text-emerald-700 font-semibold">Auto-saved</span>}
              {saveState === 'offline' && <span className="text-amber-800 font-semibold">Buffered offline</span>}
            </div>

            <div
              aria-live="polite"
              className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-lg border font-mono-tabular text-lg font-bold ${
                isUrgent
                  ? 'bg-red-50 border-red-500 text-red-700'
                  : 'bg-white border-[#0B1F3A] text-[#0B1F3A]'
              }`}
            >
              <Clock className={`w-5 h-5 ${isUrgent ? 'text-red-700' : 'text-[#C9A227]'}`} aria-hidden="true" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Exam Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Stage */}
          <div className="lg:col-span-8 p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#0B1F3A]">
                Question {currentIndex + 1} of {sessionData.questions.length}
              </span>

              <button
                type="button"
                onClick={() => persistAnswer(currentQuestion.id, currentAnswer, !currentFlagged)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  currentFlagged
                    ? 'bg-amber-50 border-[#C9A227] text-[#0B1F3A]'
                    : 'bg-white border-[#0B1F3A] text-[#0B1F3A] hover:bg-[#F5F7FA]'
                }`}
              >
                <Flag className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                <span>{currentFlagged ? 'Flagged for Review' : 'Flag for Review'}</span>
              </button>
            </div>

            <h2 className="text-lg sm:text-xl font-semibold text-[#0B1F3A] leading-relaxed">
              {currentQuestion.question_text}
            </h2>

            <div className="space-y-3">
              {currentQuestion.options.map((opt, optIdx) => {
                const displayLetter = DISPLAY_LABELS[optIdx];
                const isSelected = currentAnswer === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => persistAnswer(currentQuestion.id, opt.key, currentFlagged)}
                    className={`w-full text-left p-4 rounded-lg border transition-colors flex items-start gap-3.5 cursor-pointer ${
                      isSelected
                        ? 'bg-white border-2 border-[#0B1F3A] text-[#0B1F3A] font-medium'
                        : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#0B1F3A]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                        isSelected
                          ? 'bg-[#0B1F3A] text-white border border-[#C9A227]'
                          : 'bg-[#F5F7FA] border border-[#E2E8F0] text-[#0B1F3A]'
                      }`}
                    >
                      {displayLetter}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed pt-0.5">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Prev / Next Navigation */}
            <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-white border border-[#0B1F3A] text-sm font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              {currentIndex < sessionData.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(sessionData.questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                >
                  <Send className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                  <span>Submit Exam</span>
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Panel */}
          <aside className="lg:col-span-4 p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1F3A]">Question Navigator</h3>
              <span className="text-xs font-mono font-medium text-[#334155] tabular-nums">
                {answeredCount} / {sessionData.questions.length} Answered
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
              {sessionData.questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(answers[q.id]);
                const isFlagged = Boolean(flags[q.id]);

                let cls = 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#0B1F3A]';
                if (isCurrent) {
                  cls = 'bg-[#0B1F3A] border-[#C9A227] border-2 text-white font-bold';
                } else if (isFlagged) {
                  cls = 'bg-amber-50 border-[#C9A227] text-[#0B1F3A] font-semibold';
                } else if (isAnswered) {
                  cls = 'bg-white border-[#0B1F3A] text-[#0B1F3A] font-semibold';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Go to question ${idx + 1}${isFlagged ? ' (flagged)' : ''}${isAnswered ? ' (answered)' : ''}`}
                    className={`h-10 rounded-md border font-mono text-xs transition-colors cursor-pointer relative ${cls}`}
                  >
                    {idx + 1}
                    {isFlagged && !isCurrent && <span className="sr-only">Flagged</span>}
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-[#334155] space-y-1.5 border-t border-[#E2E8F0] pt-4">
              <p>Legend: Navy = Current · Navy Outline = Answered · Gold Outline = Flagged</p>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="w-full py-3 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
            >
              Finish & Submit Exam
            </button>
          </aside>
        </div>
      </div>

      {/* Confirm Submit Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#0B1F3A]">Submit Examination?</h3>
            <p className="text-sm text-[#334155]">
              You have answered{' '}
              <strong className="text-[#0B1F3A] font-mono">
                {answeredCount} of {sessionData.questions.length}
              </strong>{' '}
              questions. Once submitted, this attempt is locked and cannot be retaken.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => executeSubmit(false)}
                className="px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Confirm Submission'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab Switch Warning Modal */}
      {tabWarningOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-red-400 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <ShieldAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h3 className="text-lg font-bold">Tab Switching Warning</h3>
            </div>
            <p className="text-sm text-[#334155] leading-relaxed">
              Leaving or switching away from the examination tab is prohibited and has been recorded
              (recorded switches: <strong className="font-mono text-red-700">{tabSwitchCount}</strong>).
              Please remain on this window until you submit.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setTabWarningOpen(false)}
                className="px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] cursor-pointer"
              >
                I Understand, Resume Exam
              </button>
            </div>
          </div>
        </div>
      )}
    </BrandShell>
  );
}
