import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import {
  formatCountdown,
  formatDateTime,
  formatDurationAway,
  VIOLATION_LABELS,
} from '../../lib/examFormat';
import {
  ACADEMIC_LEVELS,
  type Course,
  type ExamAttempt,
  type ExamCourseLink,
  type ExamRecord,
  type ExamSessionRecord,
  type ExamViolationRecord,
  type StudentProfile,
} from '../../types/cbt';

type StatusFilter =
  | 'ALL'
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'auto_submitted'
  | 'auto_violations'
  | 'has_violations';

interface MonitoringTabProps {
  students: StudentProfile[];
  courses: Course[];
  exams: ExamRecord[];
  examCourses: ExamCourseLink[];
  sessions: ExamSessionRecord[];
  attempts: ExamAttempt[];
  violations: ExamViolationRecord[];
  initialStudentFilter?: string | null;
  onClearInitialFilter?: () => void;
  onRefresh: () => Promise<void>;
}

interface MonitoringRow {
  rowKey: string;
  student: StudentProfile;
  session: ExamSessionRecord | null;
  exam: ExamRecord | null;
  course: Course | null;
  events: ExamViolationRecord[];
  strikeCount: number;
  maxViolations: number | null;
  sessionCourseIds: string[];
}

export function MonitoringTab({
  students,
  courses,
  exams,
  examCourses,
  sessions,
  attempts,
  violations,
  initialStudentFilter,
  onClearInitialFilter,
  onRefresh,
}: MonitoringTabProps) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const courseById = useMemo(() => {
    const map: Record<string, Course> = {};
    for (const c of courses) map[c.id] = c;
    return map;
  }, [courses]);

  const examById = useMemo(() => {
    const map: Record<string, ExamRecord> = {};
    for (const ex of exams) map[ex.id] = ex;
    return map;
  }, [exams]);

  const studentById = useMemo(() => {
    const map: Record<string, StudentProfile> = {};
    for (const s of students) map[s.id] = s;
    return map;
  }, [students]);

  const filteredCourseOptions = useMemo(() => {
    return courses
      .filter((c) => levelFilter === 'ALL' || c.level === levelFilter)
      .sort((a, b) => (a.level === b.level ? a.code.localeCompare(b.code) : a.level.localeCompare(b.level)));
  }, [courses, levelFilter]);

  useEffect(() => {
    if (courseFilter !== 'ALL' && !filteredCourseOptions.some((c) => c.id === courseFilter)) {
      setCourseFilter('ALL');
    }
  }, [courseFilter, filteredCourseOptions]);

  const allRows = useMemo<MonitoringRow[]>(() => {
    const sessionsByStudent: Record<string, ExamSessionRecord[]> = {};
    for (const s of sessions) {
      if (!sessionsByStudent[s.student_id]) sessionsByStudent[s.student_id] = [];
      sessionsByStudent[s.student_id].push(s);
    }

    const violationsBySession: Record<string, ExamViolationRecord[]> = {};
    const violationsByStudentNoSession: Record<string, ExamViolationRecord[]> = {};
    for (const v of violations) {
      if (v.session_id) {
        if (!violationsBySession[v.session_id]) violationsBySession[v.session_id] = [];
        violationsBySession[v.session_id].push(v);
      } else {
        if (!violationsByStudentNoSession[v.student_id]) violationsByStudentNoSession[v.student_id] = [];
        violationsByStudentNoSession[v.student_id].push(v);
      }
    }

    const rows: MonitoringRow[] = [];

    for (const st of students) {
      const stSessions = (sessionsByStudent[st.id] || []).sort(
        (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
      );

      if (stSessions.length === 0) {
        const orphanEvents = (violationsByStudentNoSession[st.id] || []).sort(
          (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
        );
        rows.push({
          rowKey: `${st.id}:none`,
          student: st,
          session: null,
          exam: null,
          course: null,
          events: orphanEvents,
          strikeCount: orphanEvents.filter((e) => e.counts_as_violation).length,
          maxViolations: null,
          sessionCourseIds: [],
        });
        continue;
      }

      for (const sess of stSessions) {
        const exam = sess.exam_id ? examById[sess.exam_id] || null : null;
        const course = sess.course_id ? courseById[sess.course_id] || null : null;
        const events = [
          ...(violationsBySession[sess.id] || []),
        ].sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

        const sessionCourseIds = sess.course_id
          ? [sess.course_id]
          : Array.from(
              new Set([
                ...attempts.filter((a) => a.session_id === sess.id).map((a) => a.course_id),
                ...(sess.exam_id
                  ? examCourses.filter((ec) => ec.exam_id === sess.exam_id).map((ec) => ec.course_id)
                  : []),
              ])
            );

        const maxV =
          sess.max_violations_snapshot !== undefined
            ? sess.max_violations_snapshot
            : exam?.max_violations ?? null;

        rows.push({
          rowKey: sess.id,
          student: st,
          session: sess,
          exam,
          course,
          events,
          strikeCount: sess.violation_count ?? events.filter((e) => e.counts_as_violation).length,
          maxViolations: maxV,
          sessionCourseIds,
        });
      }
    }

    return rows;
  }, [attempts, courseById, examById, examCourses, sessions, students, violations]);

  useEffect(() => {
    if (!initialStudentFilter) return;
    const match = students.find((s) => s.id === initialStudentFilter);
    if (match) {
      setSearch(match.matric_number);
      setStatusFilter('ALL');
      setLevelFilter('ALL');
      setCourseFilter('ALL');
      const expandMap: Record<string, boolean> = {};
      for (const r of allRows) {
        if (r.student.id === match.id && r.events.length > 0) {
          expandMap[r.rowKey] = true;
        }
      }
      setExpandedKeys(expandMap);
    }
    onClearInitialFilter?.();
  }, [allRows, initialStudentFilter, onClearInitialFilter, students]);

  const summary = useMemo(() => {
    let notStarted = 0;
    let inProgress = 0;
    let submitted = 0;
    let autoViolations = 0;
    const flaggedStudents = new Set<string>();

    for (const r of allRows) {
      if (r.strikeCount > 0) flaggedStudents.add(r.student.id);
      if (!r.session) {
        notStarted += 1;
      } else if (r.session.status === 'in_progress') {
        inProgress += 1;
      } else if (r.session.status === 'submitted') {
        submitted += 1;
      } else if (r.session.auto_submit_reason === 'violations') {
        autoViolations += 1;
      } else {
        submitted += 1;
      }
    }
    return { notStarted, inProgress, submitted, autoViolations, flagged: flaggedStudents.size };
  }, [allRows]);

  const recentAlerts = useMemo(() => {
    return [...violations]
      .filter((v) => v.counts_as_violation)
      .filter((v) => {
        const st = studentById[v.student_id];
        if (levelFilter !== 'ALL' && st?.level !== levelFilter) return false;
        if (courseFilter !== 'ALL' && v.course_id !== courseFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, 5);
  }, [courseFilter, levelFilter, studentById, violations]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows
      .filter((r) => {
        if (levelFilter !== 'ALL' && r.student.level !== levelFilter) return false;
        if (courseFilter !== 'ALL') {
          const matchesCourse = r.sessionCourseIds.includes(courseFilter);
          if (!matchesCourse) return false;
        }
        if (
          q &&
          !r.student.full_name.toLowerCase().includes(q) &&
          !r.student.matric_number.toLowerCase().includes(q) &&
          !r.student.email.toLowerCase().includes(q) &&
          !(r.exam?.title || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        if (statusFilter === 'not_started') return !r.session;
        if (statusFilter === 'in_progress') return r.session?.status === 'in_progress';
        if (statusFilter === 'submitted') return r.session?.status === 'submitted';
        if (statusFilter === 'auto_submitted') return r.session?.status === 'auto_submitted';
        if (statusFilter === 'auto_violations') {
          return r.session?.status === 'auto_submitted' && r.session.auto_submit_reason === 'violations';
        }
        if (statusFilter === 'has_violations') return r.strikeCount > 0;
        return true;
      })
      .sort((a, b) => {
        const rank = (r: MonitoringRow) => {
          if (!r.session) return 4;
          if (r.session.status === 'in_progress' && r.strikeCount > 0) return 0;
          if (r.session.status === 'in_progress') return 1;
          if (r.session.status === 'auto_submitted' && r.session.auto_submit_reason === 'violations') return 2;
          return 3;
        };
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        if (a.strikeCount !== b.strikeCount) return b.strikeCount - a.strikeCount;
        return a.student.full_name.localeCompare(b.student.full_name);
      });
  }, [allRows, courseFilter, levelFilter, search, statusFilter]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  };

  const toggleExpand = (rowKey: string) => {
    setExpandedKeys((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  return (
    <div className="space-y-6">
      {/* Live Summary Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
          <span className="text-xs font-medium text-[#334155] block">In Progress</span>
          <span className="text-2xl font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
            {summary.inProgress}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
          <span className="text-xs font-medium text-[#334155] block">Not Started</span>
          <span className="text-2xl font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
            {summary.notStarted}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
          <span className="text-xs font-medium text-[#334155] block">Submitted / Auto-Submitted</span>
          <span className="text-2xl font-bold text-[#0B1F3A] font-mono tabular-nums mt-0.5 block">
            {summary.submitted + summary.autoViolations}
          </span>
          <span className="text-[11px] text-[#334155]">
            {summary.autoViolations} auto-submitted for violations
          </span>
        </div>
        <div
          className={`p-4 rounded-xl border ${
            summary.flagged > 0 ? 'bg-red-50 border-red-300' : 'bg-[#F5F7FA] border-[#E2E8F0]'
          }`}
        >
          <span className="text-xs font-medium text-[#334155] block">Flagged Students</span>
          <span
            className={`text-2xl font-bold font-mono tabular-nums mt-0.5 block ${
              summary.flagged > 0 ? 'text-red-700' : 'text-[#0B1F3A]'
            }`}
          >
            {summary.flagged}
          </span>
        </div>
      </div>

      {/* Recent Violation Feed */}
      {recentAlerts.length > 0 && (
        <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] border-l-4 border-l-red-600 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-red-700 inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Latest Recorded Leave Violations</span>
            </h3>
            <span className="text-[11px] text-[#334155]">Live updates active</span>
          </div>
          <div className="divide-y divide-[#E2E8F0] bg-white rounded-lg border border-[#E2E8F0]">
            {recentAlerts.map((v) => {
              const st = studentById[v.student_id];
              const sess = v.session_id ? sessions.find((s) => s.id === v.session_id) : null;
              const stillAway = !v.returned_at && sess?.status === 'in_progress';
              const liveAway = stillAway
                ? Math.max(1, Math.floor((nowMs - new Date(v.occurred_at).getTime()) / 1000))
                : v.duration_away_seconds;
              return (
                <div
                  key={v.id}
                  className="px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-[#0B1F3A]">
                      {st ? st.full_name : 'Candidate'}
                    </span>
                    {st && <span className="font-mono text-[#334155]">({st.matric_number})</span>}
                    <span className="text-red-700 font-semibold">
                      {VIOLATION_LABELS[v.event_type] || v.event_type}
                    </span>
                    {v.course_id && courseById[v.course_id] && (
                      <span className="font-mono text-[#334155]">
                        · {courseById[v.course_id].code}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-[#334155]">
                    <span>
                      {stillAway
                        ? `Still away (${formatDurationAway(liveAway)})`
                        : `Away: ${formatDurationAway(liveAway)}`}
                    </span>
                    <span>{formatDateTime(v.occurred_at, true)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col xl:flex-row gap-3 justify-between items-stretch xl:items-center p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search
              className="w-4 h-4 text-[#C9A227] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, matric, exam..."
              className="w-full pl-10 pr-3.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <select
            aria-label="Filter by level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">All Levels</option>
            {ACADEMIC_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">All Courses</option>
            {filteredCourseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} – {c.name} ({c.level})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by exam status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">All Statuses</option>
            <option value="in_progress">In Progress</option>
            <option value="not_started">Not Started</option>
            <option value="submitted">Submitted</option>
            <option value="auto_submitted">Auto-Submitted (All)</option>
            <option value="auto_violations">Auto-Submitted (Violations)</option>
            <option value="has_violations">Any Violations / Leaves</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#C9A227] ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{refreshing ? 'Syncing...' : 'Sync Now'}</span>
        </button>
      </div>

      {/* Monitoring Table */}
      <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#0B1F3A] bg-[#F5F7FA]">
                <th className="py-3.5 px-4">Candidate</th>
                <th className="py-3.5 px-4">Level</th>
                <th className="py-3.5 px-4">Exam / Mode</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-center">Leaves</th>
                <th className="py-3.5 px-4">Started / Submitted</th>
                <th className="py-3.5 px-4 text-right">Event Log</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#334155]">
                    No candidates match the selected monitoring filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const isExpanded = Boolean(expandedKeys[r.rowKey]);
                  const activeCourse =
                    r.session?.active_course_id && courseById[r.session.active_course_id]
                      ? courseById[r.session.active_course_id].code
                      : r.course?.code || null;
                  const remSec =
                    r.session?.status === 'in_progress'
                      ? Math.max(
                          0,
                          Math.floor((new Date(r.session.expires_at).getTime() - nowMs) / 1000)
                        )
                      : null;

                  return (
                    <Fragment key={r.rowKey}>
                      <tr
                        className={
                          r.strikeCount > 0
                            ? 'bg-red-50/40 hover:bg-red-50/70'
                            : 'hover:bg-[#F5F7FA]/70'
                        }
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-[#0B1F3A] block">
                            {r.student.full_name}
                          </span>
                          <span className="text-xs font-mono text-[#334155]">
                            {r.student.matric_number}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#334155]">{r.student.level}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {r.session ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    r.exam?.is_sitting !== false && !r.course
                                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                                      : 'bg-white text-[#0B1F3A] border-[#0B1F3A]/40'
                                  }`}
                                >
                                  {r.course ? 'Flexible' : 'Sitting'}
                                </span>
                                <span className="text-xs font-semibold text-[#0B1F3A]">
                                  {r.course ? r.course.code : r.exam?.title || 'Sitting Exam'}
                                </span>
                              </div>
                              {r.course && r.exam && (
                                <span className="block text-[11px] text-[#334155]">
                                  {r.exam.title}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#334155]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {!r.session ? (
                            <span className="text-xs font-medium text-[#334155]">Not Started</span>
                          ) : r.session.status === 'in_progress' ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A]">
                                <Clock className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                                <span>In Progress</span>
                              </span>
                              <span className="block text-[11px] font-mono text-[#334155]">
                                {activeCourse ? `${activeCourse} · ` : ''}
                                {remSec !== null ? `${formatCountdown(remSec)} left` : ''}
                              </span>
                            </div>
                          ) : r.session.status === 'submitted' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Submitted</span>
                            </span>
                          ) : r.session.auto_submit_reason === 'violations' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-100 border border-red-300 text-xs font-bold text-red-800">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Auto-Submitted (Violations)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Auto-Submitted (Time Up)</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-mono whitespace-nowrap">
                          {r.strikeCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {r.maxViolations !== null
                                  ? `${r.strikeCount} / ${r.maxViolations}`
                                  : `${r.strikeCount} (log only)`}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#334155]">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#334155] font-mono whitespace-nowrap">
                          {r.session ? (
                            <div className="space-y-0.5">
                              <span className="block">Start: {formatDateTime(r.session.started_at)}</span>
                              {r.session.submitted_at && (
                                <span className="block text-[#0B1F3A]">
                                  End: {formatDateTime(r.session.submitted_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {r.events.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(r.rowKey)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
                            >
                              <span>
                                {isExpanded ? 'Hide' : 'View'} Log ({r.events.length})
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-[#334155]">No events</span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && r.events.length > 0 && (
                        <tr>
                          <td colSpan={7} className="bg-[#F5F7FA] px-4 py-4">
                            <div className="rounded-lg bg-white border border-[#E2E8F0] overflow-hidden">
                              <div className="px-4 py-2.5 bg-[#F5F7FA] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#0B1F3A]">
                                  Recorded Events for {r.student.full_name} ({r.student.matric_number})
                                </span>
                                <span className="text-[#334155] font-mono">
                                  Counted violations:{' '}
                                  {r.maxViolations !== null
                                    ? `${r.strikeCount} / ${r.maxViolations}`
                                    : `${r.strikeCount} (log only)`}
                                </span>
                              </div>
                              <div className="divide-y divide-[#E2E8F0]">
                                {r.events.map((ev) => {
                                  const stillAway = !ev.returned_at && r.session?.status === 'in_progress';
                                  const awaySec = stillAway
                                    ? Math.max(
                                        1,
                                        Math.floor((nowMs - new Date(ev.occurred_at).getTime()) / 1000)
                                      )
                                    : ev.duration_away_seconds;
                                  const cCode =
                                    ev.course_id && courseById[ev.course_id]
                                      ? courseById[ev.course_id].code
                                      : null;
                                  return (
                                    <div
                                      key={ev.id}
                                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        {ev.counts_as_violation ? (
                                          <AlertTriangle
                                            className="w-3.5 h-3.5 text-red-700 shrink-0"
                                            aria-hidden="true"
                                          />
                                        ) : ev.event_type === 'offline_disconnect' ? (
                                          <WifiOff
                                            className="w-3.5 h-3.5 text-[#C9A227] shrink-0"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <AlertTriangle
                                            className="w-3.5 h-3.5 text-[#C9A227] shrink-0"
                                            aria-hidden="true"
                                          />
                                        )}
                                        <span
                                          className={`font-semibold ${
                                            ev.counts_as_violation ? 'text-red-700' : 'text-[#0B1F3A]'
                                          }`}
                                        >
                                          {VIOLATION_LABELS[ev.event_type] || ev.event_type}
                                        </span>
                                        {!ev.counts_as_violation && (
                                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#F5F7FA] border border-[#E2E8F0] text-[#334155]">
                                            Logged event (no strike)
                                          </span>
                                        )}
                                        {cCode && (
                                          <span className="font-mono text-[#334155]">· {cCode}</span>
                                        )}
                                        {ev.description && (
                                          <span className="text-[#334155]">— {ev.description}</span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-4 font-mono text-[11px] text-[#334155] shrink-0">
                                        <span className={stillAway ? 'text-red-700 font-semibold' : ''}>
                                          {stillAway
                                            ? `Still away (${formatDurationAway(awaySec)})`
                                            : `Away: ${formatDurationAway(awaySec)}`}
                                        </span>
                                        <span>{formatDateTime(ev.occurred_at, true)}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
