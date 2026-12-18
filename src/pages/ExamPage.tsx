import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { formatCountdown, formatDurationAway, VIOLATION_LABELS } from '../lib/examFormat';
import { supabase, supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import type {
  ExamStatus,
  OptionKey,
  RecordViolationResponse,
  SittingCoursePayload,
  SittingSessionActivePayload,
  SittingSessionPayload,
  ViolationEventType,
} from '../types/cbt';

const DISPLAY_LABELS: OptionKey[] = ['A', 'B', 'C', 'D'];
const RELOAD_STORAGE_KEY = 'teekay_exam_reloading_session';
const leaveStorageKey = (sessionId: string) => `teekay_active_exam_leave_${sessionId}`;
const backupStorageKey = (sessionId: string) => `teekay_exam_backup_${sessionId}`;

interface LocalBackup {
  answers: Record<string, Record<string, OptionKey | null>>; // attempt_id -> question_id -> option
  flags: Record<string, Record<string, boolean>>;
}

interface CompletedState {
  status: 'submitted' | 'auto_submitted';
  reason: 'time_expired' | 'violations' | 'admin' | null;
  violationCount: number;
  maxViolations: number | null;
}

interface WarningModalState {
  open: boolean;
  eventType: ViolationEventType;
  awaySeconds: number | null;
  recording?: boolean;
  offlinePendingCount?: number;
}

interface QueuedOfflineViolation {
  eventType: ViolationEventType;
  description: string;
  courseId: string | null;
  startedAtMs: number;
  durationSeconds?: number;
}

function exitFullscreenSafely() {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function ExamPage() {
  const { studentProfile, session: authSession } = useAuth();
  const { examId, courseId: routeCourseId } = useParams<{ examId: string; courseId?: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [examData, setExamData] = useState<SittingSessionActivePayload | null>(null);
  const [completed, setCompleted] = useState<CompletedState | null>(null);

  const [activeCourseId, setActiveCourseId] = useState<string>('');
  const [questionIndices, setQuestionIndices] = useState<Record<string, number>>({});
  const [answersByAttempt, setAnswersByAttempt] = useState<Record<string, Record<string, OptionKey | null>>>({});
  const [flagsByAttempt, setFlagsByAttempt] = useState<Record<string, Record<string, boolean>>>({});
  const [courseStatuses, setCourseStatuses] = useState<Record<string, ExamStatus>>({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [courseRemainingMap, setCourseRemainingMap] = useState<Record<string, number>>({});
  const [violationCount, setViolationCount] = useState<number>(0);
  const [maxViolations, setMaxViolations] = useState<number | null>(3);

  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [warningModal, setWarningModal] = useState<WarningModalState>({
    open: false,
    eventType: 'tab_switch',
    awaySeconds: null,
  });

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled && document.documentElement?.requestFullscreen);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [fullscreenUnavailable, setFullscreenUnavailable] = useState<boolean>(!fullscreenSupported);
  const [fullscreenGateMessage, setFullscreenGateMessage] = useState<string | null>(null);

  // Refs for synchronous access inside event listeners & timers (never stale, never pause)
  const initializedRef = useRef(false);
  const examDataRef = useRef<SittingSessionActivePayload | null>(null);
  const activeCourseIdRef = useRef<string>('');
  const answersRef = useRef(answersByAttempt);
  const flagsRef = useRef(flagsByAttempt);
  const courseStatusesRef = useRef(courseStatuses);
  const accessTokenRef = useRef<string>(authSession?.access_token || '');
  const submittingRef = useRef(false);
  const completedRef = useRef(false);
  const pageHideFiredRef = useRef(false);
  const autoSubmitTriggeredRef = useRef(false);
  const courseExpirySyncRef = useRef<string | null>(null);

  const sessionTimerRef = useRef<{ initialMs: number; perfStart: number; wallStart: number } | null>(null);
  const courseTimerRef = useRef<{
    courseId: string;
    initialMs: number;
    perfStart: number;
    wallStart: number;
  } | null>(null);

  const wasFullscreenRef = useRef<boolean>(false);
  const enteringFullscreenRef = useRef<boolean>(false);
  const activeAwayRef = useRef<{ startedAtMs: number; eventType: ViolationEventType } | null>(null);
  const lastViolationClientMsRef = useRef<number>(0);
  const blurTimeoutRef = useRef<number | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const offlineSinceRef = useRef<number | null>(null);
  const offlineViolationQueueRef = useRef<QueuedOfflineViolation[]>([]);
  const violationCountRef = useRef<number>(0);
  const maxViolationsRef = useRef<number | null>(3);

  useEffect(() => {
    examDataRef.current = examData;
  }, [examData]);
  useEffect(() => {
    activeCourseIdRef.current = activeCourseId;
  }, [activeCourseId]);
  useEffect(() => {
    answersRef.current = answersByAttempt;
  }, [answersByAttempt]);
  useEffect(() => {
    flagsRef.current = flagsByAttempt;
  }, [flagsByAttempt]);
  useEffect(() => {
    courseStatusesRef.current = courseStatuses;
  }, [courseStatuses]);
  useEffect(() => {
    accessTokenRef.current = authSession?.access_token || '';
  }, [authSession?.access_token]);
  useEffect(() => {
    violationCountRef.current = violationCount;
  }, [violationCount]);
  useEffect(() => {
    maxViolationsRef.current = maxViolations;
  }, [maxViolations]);

  const showNotice = useCallback((msg: string) => {
    setActionNotice(msg);
    if (noticeTimeoutRef.current) window.clearTimeout(noticeTimeoutRef.current);
    noticeTimeoutRef.current = window.setTimeout(() => {
      setActionNotice(null);
    }, 3500);
  }, []);

  const clearLocalExamStorage = useCallback((sessionId: string) => {
    try {
      localStorage.removeItem(backupStorageKey(sessionId));
      localStorage.removeItem(leaveStorageKey(sessionId));
      sessionStorage.removeItem(RELOAD_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const finalizeCompleted = useCallback(
    (info: CompletedState, sessionId?: string) => {
      if (completedRef.current) return;
      completedRef.current = true;
      submittingRef.current = false;
      setSubmitting(false);
      setConfirmSubmitOpen(false);
      setWarningModal((prev) => ({ ...prev, open: false }));
      if (sessionId) clearLocalExamStorage(sessionId);
      exitFullscreenSafely();
      setCompleted(info);
    },
    [clearLocalExamStorage]
  );

  const syncSessionClock = useCallback((serverNowIso: string, expiresAtIso: string) => {
    const serverMs = new Date(serverNowIso).getTime();
    const expiresMs = new Date(expiresAtIso).getTime();
    const initialMs = Math.max(0, expiresMs - serverMs);
    sessionTimerRef.current = { initialMs, perfStart: performance.now(), wallStart: Date.now() };
    setRemainingSeconds(Math.ceil(initialMs / 1000));
  }, []);

  const syncCourseClock = useCallback((courseId: string, remainingSec: number) => {
    const clamped = Math.max(0, Math.floor(remainingSec));
    courseTimerRef.current = {
      courseId,
      initialMs: clamped * 1000,
      perfStart: performance.now(),
      wallStart: Date.now(),
    };
    setCourseRemainingMap((prev) => ({ ...prev, [courseId]: clamped }));
  }, []);

  const applyServerCourseSnapshots = useCallback(
    (
      serverNow: string,
      expiresAt: string,
      serverActiveCourseId: string | null,
      snapshots: Array<{ course_id: string; status: ExamStatus; remaining_course_seconds: number }>
    ) => {
      syncSessionClock(serverNow, expiresAt);

      const nextStatuses: Record<string, ExamStatus> = {};
      const nextRem: Record<string, number> = {};
      for (const snap of snapshots) {
        nextStatuses[snap.course_id] = snap.status;
        nextRem[snap.course_id] = Math.max(0, Math.floor(snap.remaining_course_seconds));
      }
      setCourseStatuses((prev) => ({ ...prev, ...nextStatuses }));
      setCourseRemainingMap((prev) => ({ ...prev, ...nextRem }));

      const targetId = serverActiveCourseId || activeCourseIdRef.current;
      if (targetId && nextStatuses[targetId] === 'in_progress') {
        if (targetId !== activeCourseIdRef.current && nextStatuses[activeCourseIdRef.current] !== 'in_progress') {
          setActiveCourseId(targetId);
          activeCourseIdRef.current = targetId;
          showNotice('Time for the previous course ended. Your answers were saved and you moved to the next course.');
        }
        syncCourseClock(targetId, nextRem[targetId] ?? 0);
      } else {
        courseTimerRef.current = null;
      }
      courseExpirySyncRef.current = null;
    },
    [showNotice, syncCourseClock, syncSessionClock]
  );

  const flushAllAnswersToServer = useCallback(async (data: SittingSessionActivePayload) => {
    if (!supabase || !navigator.onLine) return;
    const allAns = answersRef.current;
    const allFlags = flagsRef.current;
    const statuses = courseStatusesRef.current;

    for (const course of data.courses) {
      if (statuses[course.course_id] && statuses[course.course_id] !== 'in_progress') continue;
      const cAns = allAns[course.attempt_id] || {};
      const cFlags = allFlags[course.attempt_id] || {};
      for (const q of course.questions) {
        const sel = cAns[q.id] ?? null;
        const flg = Boolean(cFlags[q.id]);
        if (sel !== null || flg) {
          const { data: res } = await supabase.rpc('save_exam_answer', {
            p_attempt_id: course.attempt_id,
            p_question_id: q.id,
            p_selected_option: sel,
            p_is_flagged: flg,
          });
          if (res?.expired) {
            finalizeCompleted(
              {
                status: res.status === 'submitted' ? 'submitted' : 'auto_submitted',
                reason: res.auto_submit_reason || 'time_expired',
                violationCount: violationCountRef.current,
                maxViolations: maxViolationsRef.current,
              },
              data.session_id
            );
            return;
          }
        }
      }
    }
  }, [finalizeCompleted]);

  const runHeartbeat = useCallback(async () => {
    const data = examDataRef.current;
    if (!supabase || !data || completedRef.current || submittingRef.current || !navigator.onLine) return;
    const { data: hb, error } = await supabase.rpc('heartbeat_exam_session', {
      p_session_id: data.session_id,
    });
    if (error || !hb) return;

    if (typeof hb.violation_count === 'number') setViolationCount(hb.violation_count);
    if (hb.max_violations === null || typeof hb.max_violations === 'number') {
      setMaxViolations(hb.max_violations);
    }

    if (hb.status && hb.status !== 'in_progress') {
      finalizeCompleted(
        {
          status: hb.status,
          reason: hb.auto_submit_reason || null,
          violationCount: hb.violation_count ?? violationCountRef.current,
          maxViolations: hb.max_violations ?? maxViolationsRef.current,
        },
        data.session_id
      );
      return;
    }

    if (hb.server_now && hb.expires_at && Array.isArray(hb.courses)) {
      applyServerCourseSnapshots(hb.server_now, hb.expires_at, hb.active_course_id, hb.courses);
    }
  }, [applyServerCourseSnapshots, finalizeCompleted]);

  const requestFullscreenSafely = useCallback(async (): Promise<boolean> => {
    if (!fullscreenSupported) {
      setFullscreenUnavailable(true);
      return false;
    }
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      wasFullscreenRef.current = true;
      return true;
    }
    enteringFullscreenRef.current = true;
    setFullscreenGateMessage(null);
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
      wasFullscreenRef.current = true;
      window.setTimeout(() => {
        enteringFullscreenRef.current = false;
      }, 450);
      return true;
    } catch {
      enteringFullscreenRef.current = false;
      // Only unlock if the browser/iframe genuinely denies fullscreen on a direct click
      setFullscreenUnavailable(true);
      setFullscreenGateMessage(
        'Your browser or device prevented full-screen mode. Stay strictly on this page — leaving is still monitored and recorded.'
      );
      return false;
    }
  }, [fullscreenSupported]);

  const sendViolationKeepalive = useCallback((sessionId: string, eventType: ViolationEventType, description: string) => {
    const token = accessTokenRef.current;
    if (!supabaseUrl || !supabaseAnonKey || !token) return;
    try {
      fetch(`${supabaseUrl}/rest/v1/rpc/record_exam_violation`, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          p_session_id: sessionId,
          p_event_type: eventType,
          p_description: description,
          p_course_id: activeCourseIdRef.current || null,
        }),
      }).catch(() => {});
    } catch {
      // Ignore fetch errors during unload
    }
  }, []);

  const triggerLeaveViolation = useCallback(
    async (eventType: ViolationEventType, description: string) => {
      const data = examDataRef.current;
      if (!data || completedRef.current || submittingRef.current) return;

      const now = Date.now();
      // Client-side debounce so simultaneous blur + visibilitychange + fullscreenchange count once
      if (now - lastViolationClientMsRef.current < 1800) {
        if (!activeAwayRef.current) {
          activeAwayRef.current = { startedAtMs: now, eventType };
        }
        setWarningModal((prev) => ({
          open: true,
          eventType: prev.open && prev.eventType === 'tab_switch' ? prev.eventType : eventType,
          awaySeconds: prev.awaySeconds,
        }));
        return;
      }

      lastViolationClientMsRef.current = now;
      activeAwayRef.current = { startedAtMs: now, eventType };
      setWarningModal({ open: true, eventType, awaySeconds: null, recording: navigator.onLine });

      if (!navigator.onLine || !supabase) {
        offlineViolationQueueRef.current.push({
          eventType,
          description,
          courseId: activeCourseIdRef.current || null,
          startedAtMs: now,
        });
        setWarningModal({
          open: true,
          eventType,
          awaySeconds: null,
          recording: false,
          offlinePendingCount: offlineViolationQueueRef.current.length,
        });
        return;
      }

      const { data: res, error } = await supabase.rpc('record_exam_violation', {
        p_session_id: data.session_id,
        p_event_type: eventType,
        p_description: description,
        p_course_id: activeCourseIdRef.current || null,
      });

      setWarningModal((prev) => (prev.open ? { ...prev, recording: false } : prev));
      if (error || !res) return;
      const parsed = res as RecordViolationResponse;

      if (typeof parsed.violation_count === 'number') setViolationCount(parsed.violation_count);
      if (parsed.max_violations === null || typeof parsed.max_violations === 'number') {
        setMaxViolations(parsed.max_violations);
      }

      if (parsed.auto_submitted || parsed.status !== 'in_progress') {
        finalizeCompleted(
          {
            status: parsed.status === 'submitted' ? 'submitted' : 'auto_submitted',
            reason: parsed.auto_submit_reason || 'violations',
            violationCount: parsed.violation_count,
            maxViolations: parsed.max_violations,
          },
          data.session_id
        );
      }
    },
    [finalizeCompleted]
  );

  const handleReturnFromLeave = useCallback(
    async (eventTypes: ViolationEventType[]) => {
      const data = examDataRef.current;
      if (!data || completedRef.current) return;

      const localAway = activeAwayRef.current
        ? Math.max(1, Math.round((Date.now() - activeAwayRef.current.startedAtMs) / 1000))
        : null;

      if (activeAwayRef.current && eventTypes.includes(activeAwayRef.current.eventType)) {
        activeAwayRef.current = null;
      }

      if (supabase && navigator.onLine) {
        const { data: closeRes } = await supabase.rpc('close_open_exam_violations', {
          p_session_id: data.session_id,
          p_event_types: eventTypes,
          p_rename_close_to_reload: false,
        });

        const duration =
          typeof closeRes?.last_duration_seconds === 'number'
            ? closeRes.last_duration_seconds
            : localAway;

        if ((closeRes?.closed_count ?? 0) > 0 || localAway !== null) {
          setWarningModal((prev) =>
            prev.open
              ? {
                  ...prev,
                  eventType: (closeRes?.last_event_type as ViolationEventType) || prev.eventType,
                  awaySeconds: duration ?? prev.awaySeconds,
                }
              : prev
          );
        }

        await runHeartbeat();
      } else if (localAway !== null) {
        for (let i = offlineViolationQueueRef.current.length - 1; i >= 0; i -= 1) {
          const item = offlineViolationQueueRef.current[i];
          if (eventTypes.includes(item.eventType) && item.durationSeconds === undefined) {
            item.durationSeconds = Math.max(1, Math.round((Date.now() - item.startedAtMs) / 1000));
            break;
          }
        }
        setWarningModal((prev) => (prev.open ? { ...prev, awaySeconds: localAway } : prev));
      }
    },
    [runHeartbeat]
  );

  const executeSubmit = useCallback(
    async (isAuto: boolean) => {
      const data = examDataRef.current;
      if (!supabase || !data || submittingRef.current || completedRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      setConfirmSubmitOpen(false);

      await flushAllAnswersToServer(data);
      if (completedRef.current) return;

      const { data: res, error } = await supabase.rpc('submit_exam_session', {
        p_session_id: data.session_id,
        p_is_auto: isAuto,
      });

      if (error) {
        submittingRef.current = false;
        setSubmitting(false);
        setSubmitError(
          error.message || 'Unable to submit right now. Check your internet connection and try again.'
        );
        if (isAuto) autoSubmitTriggeredRef.current = false;
        return;
      }

      finalizeCompleted(
        {
          status: res?.status === 'auto_submitted' ? 'auto_submitted' : 'submitted',
          reason: res?.auto_submit_reason || (isAuto ? 'time_expired' : null),
          violationCount: violationCountRef.current,
          maxViolations: maxViolationsRef.current,
        },
        data.session_id
      );
    },
    [finalizeCompleted, flushAllAnswersToServer]
  );

  // 1. Initialize or resume the exam session once on mount
  useEffect(() => {
    if (!supabase || initializedRef.current) return;
    if (!examId) {
      setLoading(false);
      setLoadError('No examination selected. Please return to your dashboard.');
      return;
    }
    initializedRef.current = true;
    let mounted = true;

    (async () => {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase.rpc('start_or_resume_exam_session', {
        p_exam_id: examId,
        p_course_id: routeCourseId || null,
      });
      if (!mounted) return;
      setLoading(false);

      if (error || !data) {
        exitFullscreenSafely();
        setLoadError(error?.message || 'Unable to start examination.');
        return;
      }

      const payload = data as SittingSessionPayload;
      if (payload.completed) {
        finalizeCompleted(
          {
            status: payload.status,
            reason: payload.auto_submit_reason,
            violationCount: payload.violation_count,
            maxViolations: payload.max_violations,
          },
          payload.session_id
        );
        return;
      }

      setExamData(payload);
      examDataRef.current = payload;
      setViolationCount(payload.violation_count || 0);
      setMaxViolations(
        payload.max_violations === undefined ? 3 : payload.max_violations
      );

      const initialAnswers: Record<string, Record<string, OptionKey | null>> = {};
      const initialFlags: Record<string, Record<string, boolean>> = {};
      const initialStatuses: Record<string, ExamStatus> = {};
      const initialIndices: Record<string, number> = {};
      const initialCourseRem: Record<string, number> = {};

      for (const course of payload.courses) {
        const aMap: Record<string, OptionKey | null> = {};
        const fMap: Record<string, boolean> = {};
        for (const ans of course.answers || []) {
          aMap[ans.question_id] = ans.selected_option;
          fMap[ans.question_id] = ans.is_flagged;
        }
        initialAnswers[course.attempt_id] = aMap;
        initialFlags[course.attempt_id] = fMap;
        initialStatuses[course.course_id] = course.status;
        initialIndices[course.course_id] = 0;
        initialCourseRem[course.course_id] = course.remaining_course_seconds;
      }

      // Restore any locally buffered answers from an offline drop / refresh
      let hadLocalBackup = false;
      try {
        const raw = localStorage.getItem(backupStorageKey(payload.session_id));
        if (raw) {
          const parsed = JSON.parse(raw) as LocalBackup;
          if (parsed.answers) {
            for (const [attemptId, map] of Object.entries(parsed.answers)) {
              initialAnswers[attemptId] = { ...(initialAnswers[attemptId] || {}), ...map };
            }
            hadLocalBackup = true;
          }
          if (parsed.flags) {
            for (const [attemptId, map] of Object.entries(parsed.flags)) {
              initialFlags[attemptId] = { ...(initialFlags[attemptId] || {}), ...map };
            }
            hadLocalBackup = true;
          }
        }
      } catch {
        // Ignore corrupted backup
      }

      setAnswersByAttempt(initialAnswers);
      setFlagsByAttempt(initialFlags);
      answersRef.current = initialAnswers;
      flagsRef.current = initialFlags;
      setCourseStatuses(initialStatuses);
      courseStatusesRef.current = initialStatuses;
      setQuestionIndices(initialIndices);
      setCourseRemainingMap(initialCourseRem);

      const chosenCourseId = payload.active_course_id || payload.courses[0]?.course_id || '';
      setActiveCourseId(chosenCourseId);
      activeCourseIdRef.current = chosenCourseId;

      syncSessionClock(payload.server_now, payload.expires_at);
      if (payload.use_course_timers && chosenCourseId && initialStatuses[chosenCourseId] === 'in_progress') {
        syncCourseClock(chosenCourseId, initialCourseRem[chosenCourseId] ?? 0);
      }

      const currentlyFs = Boolean(document.fullscreenElement);
      setIsFullscreen(currentlyFs);
      wasFullscreenRef.current = currentlyFs;

      // Sync any locally buffered answers back to Supabase immediately
      if (hadLocalBackup) {
        flushAllAnswersToServer(payload);
      }

      // Detect reload / close-and-reopen when resuming an active session
      let wasReload = false;
      let leftAtMs: number | null = null;
      try {
        wasReload = sessionStorage.getItem(RELOAD_STORAGE_KEY) === payload.session_id;
        sessionStorage.removeItem(RELOAD_STORAGE_KEY);
        const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
        if (navEntries[0]?.type === 'reload') {
          wasReload = true;
        }
        const leaveRaw = localStorage.getItem(leaveStorageKey(payload.session_id));
        localStorage.removeItem(leaveStorageKey(payload.session_id));
        if (leaveRaw) {
          const parsedLeave = JSON.parse(leaveRaw) as { at?: number };
          if (typeof parsedLeave.at === 'number') leftAtMs = parsedLeave.at;
        }
      } catch {
        // Ignore storage errors
      }

      if (payload.is_resumed && (payload.is_sitting || payload.monitor_tab_switching) && supabase) {
        const { data: closeRes } = await supabase.rpc('close_open_exam_violations', {
          p_session_id: payload.session_id,
          p_event_types: ['page_close', 'page_reload', 'tab_switch', 'window_blur', 'window_minimize'],
          p_rename_close_to_reload: wasReload,
        });

        const closedCount = Number(closeRes?.closed_count || 0);
        if (closedCount > 0) {
          setWarningModal({
            open: true,
            eventType: (closeRes?.last_event_type as ViolationEventType) || (wasReload ? 'page_reload' : 'page_close'),
            awaySeconds: typeof closeRes?.last_duration_seconds === 'number' ? closeRes.last_duration_seconds : null,
          });
        } else if (wasReload || leftAtMs !== null) {
          // pagehide beacon did not reach the server before unload — record it now
          const awaySec = leftAtMs ? Math.max(1, Math.round((Date.now() - leftAtMs) / 1000)) : 2;
          const evType: ViolationEventType = wasReload ? 'page_reload' : 'page_close';
          const desc = wasReload
            ? 'Candidate refreshed the exam page'
            : 'Candidate closed or left the exam page and resumed';

          const { data: recRes } = await supabase.rpc('record_exam_violation', {
            p_session_id: payload.session_id,
            p_event_type: evType,
            p_description: desc,
            p_course_id: chosenCourseId || null,
            p_duration_seconds: awaySec,
          });

          if (recRes) {
            const parsed = recRes as RecordViolationResponse;
            if (typeof parsed.violation_count === 'number') setViolationCount(parsed.violation_count);
            if (parsed.max_violations === null || typeof parsed.max_violations === 'number') {
              setMaxViolations(parsed.max_violations);
            }
            if (parsed.auto_submitted || parsed.status !== 'in_progress') {
              finalizeCompleted(
                {
                  status: parsed.status === 'submitted' ? 'submitted' : 'auto_submitted',
                  reason: parsed.auto_submit_reason || 'violations',
                  violationCount: parsed.violation_count,
                  maxViolations: parsed.max_violations,
                },
                payload.session_id
              );
              return;
            }
          }

          setWarningModal({
            open: true,
            eventType: evType,
            awaySeconds: awaySec,
          });
        }
      }
    })();

    return () => {
      mounted = false;
      if (!examDataRef.current && !completedRef.current) {
        initializedRef.current = false;
      }
    };
  }, [examId, finalizeCompleted, flushAllAnswersToServer, routeCourseId, syncCourseClock, syncSessionClock]);

  // 2. Continuous countdown timer (NEVER pauses on tab switch, sleep, or clock rollback)
  useEffect(() => {
    if (!examData || completed) return;

    const interval = window.setInterval(() => {
      const sRef = sessionTimerRef.current;
      if (sRef) {
        const elapsed = Math.max(performance.now() - sRef.perfStart, Math.max(0, Date.now() - sRef.wallStart));
        const leftSec = Math.ceil(Math.max(0, sRef.initialMs - elapsed) / 1000);
        setRemainingSeconds(leftSec);

        if (leftSec <= 0 && !autoSubmitTriggeredRef.current) {
          autoSubmitTriggeredRef.current = true;
          executeSubmit(true);
          return;
        }
      }

      const cRef = courseTimerRef.current;
      if (examData.use_course_timers && cRef && courseStatusesRef.current[cRef.courseId] === 'in_progress') {
        const elapsed = Math.max(performance.now() - cRef.perfStart, Math.max(0, Date.now() - cRef.wallStart));
        const leftSec = Math.ceil(Math.max(0, cRef.initialMs - elapsed) / 1000);
        setCourseRemainingMap((prev) =>
          prev[cRef.courseId] === leftSec ? prev : { ...prev, [cRef.courseId]: leftSec }
        );

        if (leftSec <= 0 && courseExpirySyncRef.current !== cRef.courseId) {
          courseExpirySyncRef.current = cRef.courseId;
          runHeartbeat();
        }
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [completed, examData, executeSubmit, runHeartbeat]);

  // 3. Periodic server heartbeat every 25s
  useEffect(() => {
    if (!examData || completed) return;
    const interval = window.setInterval(() => {
      runHeartbeat();
    }, 25000);
    return () => window.clearInterval(interval);
  }, [completed, examData, runHeartbeat]);

  // 4. Leave detection, full-screen enforcement, reload/close logging, back button & copy/paste blocking
  useEffect(() => {
    if (!examData || completed) return;
    const sessionId = examData.session_id;
    const monitoringOn = Boolean(examData.is_sitting || examData.monitor_tab_switching);

    // Lock browser back button in BOTH modes
    window.history.pushState({ examLock: true, sessionId }, '', window.location.href);

    const handlePopState = () => {
      if (completedRef.current || submittingRef.current) return;
      window.history.pushState({ examLock: true, sessionId }, '', window.location.href);
      showNotice('The browser back button is disabled during the examination.');
    };

    const handleVisibilityChange = () => {
      if (!monitoringOn || completedRef.current || submittingRef.current) return;
      if (document.hidden) {
        if (blurTimeoutRef.current) {
          window.clearTimeout(blurTimeoutRef.current);
          blurTimeoutRef.current = null;
        }
        const isMinimized =
          window.outerWidth === 0 ||
          window.outerHeight === 0 ||
          window.screenX <= -10000 ||
          window.screenY <= -10000;
        triggerLeaveViolation(
          isMinimized ? 'window_minimize' : 'tab_switch',
          isMinimized ? 'Minimized the browser window' : 'Switched to another browser tab'
        );
      } else {
        handleReturnFromLeave(['tab_switch', 'window_blur', 'window_minimize']);
      }
    };

    const handleWindowBlur = () => {
      if (!monitoringOn || completedRef.current || submittingRef.current || enteringFullscreenRef.current) return;
      if (blurTimeoutRef.current) window.clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = window.setTimeout(() => {
        if (
          !document.hidden &&
          !document.hasFocus() &&
          !enteringFullscreenRef.current &&
          !completedRef.current &&
          !submittingRef.current
        ) {
          triggerLeaveViolation('window_blur', 'Switched to another application or window');
        }
      }, 220);
    };

    const handleWindowFocus = () => {
      if (blurTimeoutRef.current) {
        window.clearTimeout(blurTimeoutRef.current);
        blurTimeoutRef.current = null;
      }
      if (monitoringOn && !completedRef.current && !submittingRef.current && activeAwayRef.current) {
        handleReturnFromLeave(['tab_switch', 'window_blur', 'window_minimize']);
      }
    };

    const handleFullscreenChange = () => {
      if (!monitoringOn) return;
      const nowFs = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFs);
      if (nowFs) {
        wasFullscreenRef.current = true;
        handleReturnFromLeave(['fullscreen_exit']);
      } else if (wasFullscreenRef.current && !completedRef.current && !submittingRef.current) {
        triggerLeaveViolation('fullscreen_exit', 'Exited full-screen mode');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (completedRef.current || submittingRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };

    const handlePageHide = () => {
      if (!monitoringOn || completedRef.current || submittingRef.current) return;
      pageHideFiredRef.current = true;
      try {
        sessionStorage.setItem(RELOAD_STORAGE_KEY, sessionId);
        localStorage.setItem(leaveStorageKey(sessionId), JSON.stringify({ at: Date.now() }));
      } catch {
        // Ignore
      }
      sendViolationKeepalive(sessionId, 'page_close', 'Closed or refreshed the exam page');
    };

    const handleBlockClipboard = (e: ClipboardEvent | MouseEvent | DragEvent) => {
      e.preventDefault();
      showNotice('Copy, paste, and right-click are disabled during the examination.');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isBlockedShortcut =
        (ctrlOrMeta && ['c', 'v', 'x', 'a', 'u', 's', 'p', 'r'].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) ||
        e.key === 'F12' ||
        e.key === 'F5' ||
        (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'));

      if (isBlockedShortcut) {
        e.preventDefault();
        showNotice('That keyboard shortcut is disabled during the examination.');
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSaveState('offline');
      if (offlineSinceRef.current === null) {
        offlineSinceRef.current = Date.now();
      }
    };

    const handleOnline = async () => {
      setIsOnline(true);
      const data = examDataRef.current;
      if (!data || completedRef.current || !supabase) return;

      const offlineStart = offlineSinceRef.current;
      offlineSinceRef.current = null;
      const offlineSecs = offlineStart ? Math.max(1, Math.round((Date.now() - offlineStart) / 1000)) : 2;

      await flushAllAnswersToServer(data);
      if (completedRef.current) return;
      setSaveState('saved');

      if (monitoringOn) {
        await supabase.rpc('record_exam_violation', {
          p_session_id: data.session_id,
          p_event_type: 'offline_disconnect',
          p_description: `Internet connection lost for ${formatDurationAway(offlineSecs)} and reconnected`,
          p_course_id: activeCourseIdRef.current || null,
          p_duration_seconds: offlineSecs,
        });

        const queued = [...offlineViolationQueueRef.current];
        offlineViolationQueueRef.current = [];
        let flushedAnyOffline = false;
        for (const item of queued) {
          flushedAnyOffline = true;
          const durNote =
            typeof item.durationSeconds === 'number'
              ? ` (occurred while offline, away ~${formatDurationAway(item.durationSeconds)})`
              : ' (occurred while offline)';
          const { data: res } = await supabase.rpc('record_exam_violation', {
            p_session_id: data.session_id,
            p_event_type: item.eventType,
            p_description: `${item.description}${durNote}`,
            p_course_id: item.courseId,
          });
          if (res?.auto_submitted) {
            finalizeCompleted(
              {
                status: 'auto_submitted',
                reason: res.auto_submit_reason || 'violations',
                violationCount: res.violation_count ?? violationCountRef.current,
                maxViolations: res.max_violations ?? maxViolationsRef.current,
              },
              data.session_id
            );
            return;
          }
        }

        if (flushedAnyOffline && !document.hidden && document.hasFocus()) {
          const closeTypes: ViolationEventType[] = ['tab_switch', 'window_blur', 'window_minimize'];
          if (document.fullscreenElement) closeTypes.push('fullscreen_exit');
          await supabase.rpc('close_open_exam_violations', {
            p_session_id: data.session_id,
            p_event_types: closeTypes,
            p_rename_close_to_reload: false,
          });
        }
      }

      await runHeartbeat();
    };

    window.addEventListener('popstate', handlePopState);
    if (monitoringOn) {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('blur', handleWindowBlur);
      window.addEventListener('focus', handleWindowFocus);
      document.addEventListener('fullscreenchange', handleFullscreenChange);
      window.addEventListener('pagehide', handlePageHide);
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('copy', handleBlockClipboard);
    document.addEventListener('cut', handleBlockClipboard);
    document.addEventListener('paste', handleBlockClipboard);
    document.addEventListener('contextmenu', handleBlockClipboard);
    document.addEventListener('dragstart', handleBlockClipboard);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      if (blurTimeoutRef.current) window.clearTimeout(blurTimeoutRef.current);
      if (noticeTimeoutRef.current) window.clearTimeout(noticeTimeoutRef.current);
      window.removeEventListener('popstate', handlePopState);
      if (monitoringOn) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('blur', handleWindowBlur);
        window.removeEventListener('focus', handleWindowFocus);
        document.removeEventListener('fullscreenchange', handleFullscreenChange);
        window.removeEventListener('pagehide', handlePageHide);
      }
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('copy', handleBlockClipboard);
      document.removeEventListener('cut', handleBlockClipboard);
      document.removeEventListener('paste', handleBlockClipboard);
      document.removeEventListener('contextmenu', handleBlockClipboard);
      document.removeEventListener('dragstart', handleBlockClipboard);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);

      if (monitoringOn && !completedRef.current && !submittingRef.current && !pageHideFiredRef.current) {
        try {
          localStorage.setItem(leaveStorageKey(sessionId), JSON.stringify({ at: Date.now() }));
        } catch {
          // Ignore
        }
        sendViolationKeepalive(sessionId, 'page_close', 'Left the examination page');
      }
    };
  }, [
    completed,
    examData,
    finalizeCompleted,
    flushAllAnswersToServer,
    handleReturnFromLeave,
    runHeartbeat,
    sendViolationKeepalive,
    showNotice,
    triggerLeaveViolation,
  ]);

  const handleSelectCourse = async (course: SittingCoursePayload) => {
    if (!examData || course.course_id === activeCourseId) return;
    setActiveCourseId(course.course_id);
    activeCourseIdRef.current = course.course_id;

    if (!supabase || !navigator.onLine) return;
    const { data: res, error } = await supabase.rpc('switch_exam_course', {
      p_session_id: examData.session_id,
      p_course_id: course.course_id,
    });
    if (error || !res) return;

    if (res.completed) {
      finalizeCompleted(
        {
          status: res.status === 'submitted' ? 'submitted' : 'auto_submitted',
          reason: res.auto_submit_reason || 'time_expired',
          violationCount: violationCountRef.current,
          maxViolations: maxViolationsRef.current,
        },
        examData.session_id
      );
      return;
    }

    if (res.server_now && res.expires_at && Array.isArray(res.courses)) {
      applyServerCourseSnapshots(res.server_now, res.expires_at, res.active_course_id, res.courses);
    }
  };

  const persistAnswer = async (
    course: SittingCoursePayload,
    questionId: string,
    selectedOption: OptionKey | null,
    isFlagged: boolean
  ) => {
    if (!examData || completed) return;
    if (courseStatusesRef.current[course.course_id] !== 'in_progress') return;

    const nextAnswers = {
      ...answersRef.current,
      [course.attempt_id]: {
        ...(answersRef.current[course.attempt_id] || {}),
        [questionId]: selectedOption,
      },
    };
    const nextFlags = {
      ...flagsRef.current,
      [course.attempt_id]: {
        ...(flagsRef.current[course.attempt_id] || {}),
        [questionId]: isFlagged,
      },
    };
    setAnswersByAttempt(nextAnswers);
    setFlagsByAttempt(nextFlags);
    answersRef.current = nextAnswers;
    flagsRef.current = nextFlags;

    try {
      const payload: LocalBackup = { answers: nextAnswers, flags: nextFlags };
      localStorage.setItem(backupStorageKey(examData.session_id), JSON.stringify(payload));
    } catch {
      // Ignore quota
    }

    if (!supabase || !navigator.onLine) {
      setSaveState('offline');
      return;
    }

    setSaveState('saving');
    const { data: res, error } = await supabase.rpc('save_exam_answer', {
      p_attempt_id: course.attempt_id,
      p_question_id: questionId,
      p_selected_option: selectedOption,
      p_is_flagged: isFlagged,
    });

    if (error) {
      setSaveState('offline');
      return;
    }

    if (res?.expired) {
      finalizeCompleted(
        {
          status: res.status === 'submitted' ? 'submitted' : 'auto_submitted',
          reason: res.auto_submit_reason || 'time_expired',
          violationCount: violationCountRef.current,
          maxViolations: maxViolationsRef.current,
        },
        examData.session_id
      );
      return;
    }

    if (res?.course_expired) {
      await runHeartbeat();
      return;
    }

    setSaveState('saved');
  };

  const courseStats = useMemo(() => {
    if (!examData) return { totalQuestions: 0, totalAnswered: 0, byCourse: {} as Record<string, number> };
    let totalQuestions = 0;
    let totalAnswered = 0;
    const byCourse: Record<string, number> = {};
    for (const c of examData.courses) {
      const aMap = answersByAttempt[c.attempt_id] || {};
      const answered = c.questions.filter((q) => Boolean(aMap[q.id])).length;
      byCourse[c.course_id] = answered;
      totalQuestions += c.questions.length;
      totalAnswered += answered;
    }
    return { totalQuestions, totalAnswered, byCourse };
  }, [answersByAttempt, examData]);

  const handleDismissWarning = async () => {
    if (fullscreenSupported && !fullscreenUnavailable && !document.fullscreenElement) {
      await requestFullscreenSafely();
    }
    setWarningModal((prev) => ({ ...prev, open: false }));
  };

  if (loading) {
    return (
      <BrandShell hideFooter lockNavigation>
        <div className="max-w-3xl mx-auto px-6 py-24 text-center text-[#334155]">
          Preparing your supervised examination session...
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

  if (completed) {
    const isViolationSubmit = completed.reason === 'violations';
    const isTimeSubmit = completed.status === 'auto_submitted' && !isViolationSubmit;
    return (
      <BrandShell>
        <div className="max-w-xl mx-auto px-4 py-16 sm:py-24">
          <div
            className={`p-8 sm:p-10 rounded-xl bg-[#F5F7FA] border text-center space-y-5 ${
              isViolationSubmit ? 'border-red-300' : 'border-[#E2E8F0]'
            }`}
          >
            {isViolationSubmit ? (
              <ShieldAlert className="w-12 h-12 text-red-700 mx-auto" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-12 h-12 text-[#C9A227] mx-auto" aria-hidden="true" />
            )}
            <h1 className="text-2xl font-bold text-[#0B1F3A]">
              {isViolationSubmit
                ? 'Examination Auto-Submitted'
                : isTimeSubmit
                  ? 'Time Expired — Auto-Submitted'
                  : 'Submission Confirmed'}
            </h1>
            <p className="text-base text-[#334155] leading-relaxed">
              {isViolationSubmit
                ? `Your examination was automatically submitted because you reached the maximum limit of ${completed.maxViolations ?? 3} recorded leave violations. All saved answers have been recorded.`
                : isTimeSubmit
                  ? 'Your examination timer reached zero and all saved answers were automatically submitted.'
                  : 'Your examination has been submitted successfully.'}
            </p>
            <p className="text-sm font-medium text-[#0B1F3A]">
              Results will be available once released by the administrator.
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

  if (!examData || examData.courses.length === 0) return null;

  const activeCourseIdx = Math.max(
    0,
    examData.courses.findIndex((c) => c.course_id === activeCourseId)
  );
  const activeCourse = examData.courses[activeCourseIdx];
  const activeCourseLocked = courseStatuses[activeCourse.course_id] !== 'in_progress';
  const currentIndex = Math.min(
    questionIndices[activeCourse.course_id] ?? 0,
    Math.max(0, activeCourse.questions.length - 1)
  );
  const currentQuestion = activeCourse.questions[currentIndex];
  const courseAnswers = answersByAttempt[activeCourse.attempt_id] || {};
  const courseFlags = flagsByAttempt[activeCourse.attempt_id] || {};
  const currentAnswer = currentQuestion ? courseAnswers[currentQuestion.id] ?? null : null;
  const currentFlagged = currentQuestion ? Boolean(courseFlags[currentQuestion.id]) : false;
  const isUrgent = remainingSeconds <= 300;
  const activeCourseRem = courseRemainingMap[activeCourse.course_id] ?? 0;
  const isCourseUrgent = examData.use_course_timers && activeCourseRem <= 120 && !activeCourseLocked;
  const nextOpenCourse = examData.courses.find(
    (c, idx) => idx > activeCourseIdx && courseStatuses[c.course_id] === 'in_progress'
  );
  const anyOpenCourse = examData.courses.find((c) => courseStatuses[c.course_id] === 'in_progress');
  const monitoringEnabled = Boolean(examData.is_sitting || examData.monitor_tab_switching);
  const needsFullscreenGate =
    monitoringEnabled && fullscreenSupported && !fullscreenUnavailable && !isFullscreen && !warningModal.open;

  return (
    <BrandShell hideFooter lockNavigation>
      <div
        className="exam-no-select max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5"
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Top Candidate & Timer Bar */}
        <div className="sticky top-[84px] sm:top-[92px] z-30 p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-3 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#334155]">
                <span className="font-bold text-[#0B1F3A]">{studentProfile?.full_name}</span>
                <span aria-hidden="true" className="text-[#C9A227]">·</span>
                <span className="font-mono font-semibold text-[#0B1F3A]">{studentProfile?.level}</span>
                <span aria-hidden="true" className="text-[#C9A227]">·</span>
                <span className="font-mono text-[#334155]">{studentProfile?.matric_number}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#334155]">
                <span className="font-mono tabular-nums">
                  Overall Progress:{' '}
                  <strong className="text-[#0B1F3A]">
                    {courseStats.totalAnswered} / {courseStats.totalQuestions}
                  </strong>
                </span>
                {saveState === 'saving' && <span>Saving...</span>}
                {saveState === 'saved' && isOnline && (
                  <span className="text-emerald-800 font-semibold">Auto-saved</span>
                )}
                {(saveState === 'offline' || !isOnline) && (
                  <span className="text-amber-800 font-semibold inline-flex items-center gap-1">
                    <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Offline · Saved locally</span>
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                    examData.is_sitting
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-white text-[#0B1F3A] border-[#0B1F3A]/40'
                  }`}
                >
                  {examData.is_sitting ? 'Sitting Exam' : 'Flexible Exam'}
                </span>
                {monitoringEnabled && violationCount > 0 && (
                  <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {maxViolations !== null
                        ? `Warnings: ${violationCount} / ${maxViolations}`
                        : `Logged Leaves: ${violationCount}`}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
              {examData.use_course_timers && (
                <div
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono-tabular font-bold ${
                    activeCourseLocked || isCourseUrgent
                      ? 'bg-red-50 border-red-400 text-red-700'
                      : 'bg-white border-[#E2E8F0] text-[#0B1F3A]'
                  }`}
                >
                  <span className="font-sans font-semibold">{activeCourse.code}:</span>
                  <span>{activeCourseLocked ? 'TIME UP' : formatCountdown(activeCourseRem)}</span>
                </div>
              )}

              <div
                aria-live="polite"
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border font-mono-tabular text-lg font-bold ${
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

          {/* Course Switcher Tabs (only shown when exam has multiple courses) */}
          {examData.courses.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-[#E2E8F0]">
              {examData.courses.map((course) => {
                const isActive = course.course_id === activeCourse.course_id;
                const isLocked = courseStatuses[course.course_id] !== 'in_progress';
                const answered = courseStats.byCourse[course.course_id] || 0;
                return (
                  <button
                    key={course.course_id}
                    type="button"
                    onClick={() => handleSelectCourse(course)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                        : isLocked
                          ? 'bg-white border border-[#E2E8F0] text-[#334155] opacity-75'
                          : 'bg-white border border-[#E2E8F0] text-[#0B1F3A] hover:border-[#0B1F3A]'
                    }`}
                  >
                    {isLocked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
                    <span className="font-mono">{course.code}</span>
                    <span className={isActive ? 'text-white/90 font-mono' : 'text-[#334155] font-mono'}>
                      ({answered}/{course.questions.length})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Offline / Fullscreen / Blocked Action Notices */}
        {!isOnline && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-amber-50 border border-[#C9A227] text-[#0B1F3A] text-xs sm:text-sm flex items-center gap-2.5"
          >
            <WifiOff className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
            <span>
              Internet connection dropped. Keep answering — your selections are saved on this device and
              will sync automatically when reconnected. The timer continues running.
            </span>
          </div>
        )}

        {fullscreenGateMessage && (
          <div className="p-3 rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] border-l-4 border-l-[#C9A227] text-xs text-[#334155]">
            {fullscreenGateMessage}
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium"
          >
            {actionNotice}
          </div>
        )}

        {submitError && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm">
            {submitError}
          </div>
        )}

        {/* Main 2-Column Exam Workspace */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${
            needsFullscreenGate || warningModal.open ? 'blur-md pointer-events-none select-none' : ''
          }`}
          aria-hidden={needsFullscreenGate || warningModal.open}
        >
          {/* Question Stage */}
          <div className="lg:col-span-8 p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-6">
            {activeCourseLocked ? (
              <div className="py-12 text-center space-y-4">
                <Lock className="w-10 h-10 text-[#0B1F3A] mx-auto" aria-hidden="true" />
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  {activeCourse.code} — Time Ended
                </h2>
                <p className="text-sm text-[#334155] max-w-md mx-auto">
                  The allocated time for {activeCourse.name} has elapsed. All answers you selected for
                  this course have been saved and locked.
                </p>
                {anyOpenCourse ? (
                  <button
                    type="button"
                    onClick={() => handleSelectCourse(anyOpenCourse)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                  >
                    <span>Continue to {anyOpenCourse.code}</span>
                    <ChevronRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                  >
                    <span>Submit Examination</span>
                  </button>
                )}
              </div>
            ) : currentQuestion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#334155]">
                      {activeCourse.code} — {activeCourse.name}
                    </p>
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0B1F3A]">
                      Question {currentIndex + 1} of {activeCourse.questions.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      persistAnswer(activeCourse, currentQuestion.id, currentAnswer, !currentFlagged)
                    }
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
                        onClick={() =>
                          persistAnswer(activeCourse, currentQuestion.id, opt.key, currentFlagged)
                        }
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
                    onClick={() =>
                      setQuestionIndices((prev) => ({
                        ...prev,
                        [activeCourse.course_id]: Math.max(0, currentIndex - 1),
                      }))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-white border border-[#0B1F3A] text-sm font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Previous</span>
                  </button>

                  {currentIndex < activeCourse.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setQuestionIndices((prev) => ({
                          ...prev,
                          [activeCourse.course_id]: Math.min(
                            activeCourse.questions.length - 1,
                            currentIndex + 1
                          ),
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                    </button>
                  ) : nextOpenCourse ? (
                    <button
                      type="button"
                      onClick={() => handleSelectCourse(nextOpenCourse)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                    >
                      <span>Next Course: {nextOpenCourse.code}</span>
                      <ChevronRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#143159] cursor-pointer"
                    >
                      <Send className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                      <span>Review & Submit Exam</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-[#334155]">No questions available in this course.</p>
            )}
          </div>

          {/* Question Navigator Panel */}
          <aside className="lg:col-span-4 p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0B1F3A]">{activeCourse.code} Questions</h3>
              <span className="text-xs font-mono font-medium text-[#334155] tabular-nums">
                {courseStats.byCourse[activeCourse.course_id] || 0} / {activeCourse.questions.length}
              </span>
            </div>

            {!activeCourseLocked && (
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
                {activeCourse.questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = Boolean(courseAnswers[q.id]);
                  const isFlagged = Boolean(courseFlags[q.id]);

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
                      onClick={() =>
                        setQuestionIndices((prev) => ({
                          ...prev,
                          [activeCourse.course_id]: idx,
                        }))
                      }
                      aria-label={`Go to question ${idx + 1}${isFlagged ? ' (flagged)' : ''}${isAnswered ? ' (answered)' : ''}`}
                      className={`h-10 rounded-md border font-mono text-xs transition-colors cursor-pointer ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="text-xs text-[#334155] border-t border-[#E2E8F0] pt-4 space-y-2">
              <p>Legend: Navy = Current · Navy Outline = Answered · Gold = Flagged</p>
              <div className="pt-2 space-y-1">
                <p className="font-semibold text-[#0B1F3A]">All Courses Summary</p>
                {examData.courses.map((c) => (
                  <div
                    key={c.course_id}
                    className="flex items-center justify-between text-xs font-mono tabular-nums"
                  >
                    <span className={c.course_id === activeCourse.course_id ? 'font-bold text-[#0B1F3A]' : ''}>
                      {c.code}
                    </span>
                    <span>
                      {courseStats.byCourse[c.course_id] || 0} / {c.questions.length}
                      {examData.use_course_timers && (
                        <span className="ml-2 text-[#0B1F3A]">
                          {courseStatuses[c.course_id] !== 'in_progress'
                            ? '(Locked)'
                            : `(${formatCountdown(courseRemainingMap[c.course_id] ?? 0)})`}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="w-full py-3 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
            >
              {examData.courses.length > 1 ? 'Finish & Submit Entire Exam' : 'Finish & Submit Exam'}
            </button>
          </aside>
        </div>
      </div>

      {/* Initial / Re-entry Full-Screen Gate */}
      {needsFullscreenGate && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/85 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 sm:p-8 rounded-xl bg-white border border-[#E2E8F0] shadow-xl text-center space-y-4">
            <Maximize2 className="w-10 h-10 text-[#C9A227] mx-auto" aria-hidden="true" />
            <h2 className="text-xl font-bold text-[#0B1F3A]">Full-Screen Mode Required</h2>
            <p className="text-sm text-[#334155] leading-relaxed">
              This examination must be taken in full-screen mode. Exiting full-screen, switching tabs or
              apps, or closing the page is logged and reported to the administrator.
            </p>
            <p className="text-xs font-mono-tabular font-semibold text-[#0B1F3A]">
              Time Remaining: {formatCountdown(remainingSeconds)}
            </p>
            <button
              type="button"
              onClick={requestFullscreenSafely}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
            >
              <Maximize2 className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
              <span>Enter Full-Screen & Continue Exam</span>
            </button>
          </div>
        </div>
      )}

      {/* Leave Violation Warning Modal */}
      {warningModal.open && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/85 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border-2 border-red-500 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <ShieldAlert className="w-7 h-7 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-bold">Examination Warning</h2>
                <p className="text-xs font-mono font-semibold">
                  {warningModal.recording
                    ? 'Recording violation...'
                    : maxViolations !== null
                      ? `Violation ${Math.min(maxViolations, violationCount + (isOnline ? 0 : warningModal.offlinePendingCount || 0))} of ${maxViolations}`
                      : `Recorded event #${violationCount + (isOnline ? 0 : warningModal.offlinePendingCount || 0)} (log only)`}
                </p>
              </div>
            </div>

            <p className="text-sm font-semibold text-[#0B1F3A] leading-relaxed">
              You left the exam. This has been recorded and reported to the administrator.
            </p>

            <div className="p-3 rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] text-xs text-[#334155] space-y-1">
              <p>
                <strong className="text-[#0B1F3A]">Detected:</strong>{' '}
                {VIOLATION_LABELS[warningModal.eventType]}
              </p>
              {warningModal.awaySeconds !== null && (
                <p>
                  <strong className="text-[#0B1F3A]">Time away:</strong>{' '}
                  {formatDurationAway(warningModal.awaySeconds)}
                </p>
              )}
              <p>
                <strong className="text-[#0B1F3A]">Exam timer (still running):</strong>{' '}
                <span className="font-mono-tabular font-bold text-red-700">
                  {formatCountdown(remainingSeconds)}
                </span>
              </p>
            </div>

            <p className="text-xs text-red-700 font-medium">
              {maxViolations === null
                ? 'This event has been recorded and reported to the administrator.'
                : maxViolations - violationCount <= 1
                  ? 'Final warning: leaving the exam again will auto-submit your exam immediately.'
                  : `After ${maxViolations} recorded violations, your exam will be automatically submitted immediately.`}
            </p>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleDismissWarning}
                className="w-full px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
              >
                {fullscreenSupported && !fullscreenUnavailable && !isFullscreen
                  ? 'Return to Full-Screen & Resume Exam'
                  : 'I Understand, Resume Exam'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Submit Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/65 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#0B1F3A]">
              {examData.courses.length > 1 ? 'Submit Entire Examination?' : 'Submit Examination?'}
            </h3>
            <p className="text-sm text-[#334155]">
              You have answered{' '}
              <strong className="text-[#0B1F3A] font-mono">
                {courseStats.totalAnswered} of {courseStats.totalQuestions}
              </strong>{' '}
              total questions
              {examData.courses.length > 1 ? ` across ${examData.courses.length} courses` : ''}.
              Once submitted, {examData.courses.length > 1 ? 'all courses are' : 'this exam is'}{' '}
              locked and cannot be retaken.
            </p>

            <div className="p-3 rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] space-y-1.5 text-xs font-mono">
              {examData.courses.map((c) => {
                const ans = courseStats.byCourse[c.course_id] || 0;
                const unanswered = c.questions.length - ans;
                return (
                  <div key={c.course_id} className="flex items-center justify-between text-[#334155]">
                    <span className="font-semibold text-[#0B1F3A]">
                      {c.code} – {c.name}
                    </span>
                    <span className={unanswered > 0 ? 'text-amber-800 font-semibold' : 'text-emerald-800 font-semibold'}>
                      {ans}/{c.questions.length}
                    </span>
                  </div>
                );
              })}
            </div>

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
                {submitting
                  ? 'Submitting...'
                  : examData.courses.length > 1
                    ? 'Confirm & Submit All'
                    : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </BrandShell>
  );
}
