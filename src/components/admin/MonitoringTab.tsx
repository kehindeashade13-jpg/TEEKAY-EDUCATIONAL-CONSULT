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
  sessions: ExamSessionRecord[];
  violations: ExamViolationRecord[];
  maxViolations: number;
  initialStudentFilter?: string | null;
  onClearInitialFilter?: () => void;
  onRefresh: () => Promise<void>;
}

export function MonitoringTab({
  students,
  courses,
  sessions,
  violations,
  maxViolations,
  initialStudentFilter,
  onClearInitialFilter,
  onRefresh,
}: MonitoringTabProps) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!initialStudentFilter) return;
    const match = students.find((s) => s.id === initialStudentFilter);
    if (match) {
      setSearch(match.matric_number);
      setStatusFilter('ALL');
      setLevelFilter('ALL');
      setExpandedIds({ [match.id]: true });
    }
    onClearInitialFilter?.();
  }, [initialStudentFilter, onClearInitialFilter, students]);

  const courseById = useMemo(() => {
    const map: Record<string, Course> = {};
    for (const c of courses) map[c.id] = c;
    return map;
  }, [courses]);

  const sessionByStudent = useMemo(() => {
    const map: Record<string, ExamSessionRecord> = {};
    for (const s of sessions) map[s.student_id] = s;
    return map;
  }, [sessions]);

  const violationsByStudent = useMemo(() => {
    const map: Record<string, ExamViolationRecord[]> = {};
    for (const v of violations) {
      if (!map[v.student_id]) map[v.student_id] = [];
      map[v.student_id].push(v);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());
    }
    return map;
  }, [violations]);

  const studentById = useMemo(() => {
    const map: Record<string, StudentProfile> = {};
    for (const s of students) map[s.id] = s;
    return map;
  }, [students]);

  const summary = useMemo(() => {
    let notStarted = 0;
    let inProgress = 0;
    let submitted = 0;
    let autoTime = 0;
    let autoViolations = 0;
    let flagged = 0;

    for (const st of students) {
      const sess = sessionByStudent[st.id];
      const vList = violationsByStudent[st.id] || [];
      const strikeCount = sess?.violation_count ?? vList.filter((v) => v.counts_as_violation).length;
      if (strikeCount > 0) flagged += 1;

      if (!sess) {
        notStarted += 1;
      } else if (sess.status === 'in_progress') {
        inProgress += 1;
      } else if (sess.status === 'submitted') {
        submitted += 1;
      } else if (sess.auto_submit_reason === 'violations') {
        autoViolations += 1;
      } else {
        autoTime += 1;
      }
    }
    return { notStarted, inProgress, submitted, autoTime, autoViolations, flagged };
  }, [sessionByStudent, students, violationsByStudent]);

  const recentAlerts = useMemo(() => {
    return [...violations]
      .filter((v) => v.counts_as_violation)
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, 5);
  }, [violations]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((st) => {
        if (levelFilter !== 'ALL' && st.level !== levelFilter) return false;
        if (
          q &&
          !st.full_name.toLowerCase().includes(q) &&
          !st.matric_number.toLowerCase().includes(q) &&
          !st.email.toLowerCase().includes(q)
        ) {
          return false;
        }
        const sess = sessionByStudent[st.id];
        const vCount =
          sess?.violation_count ??
          (violationsByStudent[st.id] || []).filter((v) => v.counts_as_violation).length;

        if (statusFilter === 'not_started') return !sess;
        if (statusFilter === 'in_progress') return sess?.status === 'in_progress';
        if (statusFilter === 'submitted') return sess?.status === 'submitted';
        if (statusFilter === 'auto_submitted') return sess?.status === 'auto_submitted';
        if (statusFilter === 'auto_violations') {
          return sess?.status === 'auto_submitted' && sess.auto_submit_reason === 'violations';
        }
        if (statusFilter === 'has_violations') return vCount > 0;
        return true;
      })
      .sort((a, b) => {
        const sa = sessionByStudent[a.id];
        const sb = sessionByStudent[b.id];
        const rank = (s?: ExamSessionRecord) => {
          if (!s) return 4;
          if (s.status === 'in_progress' && s.violation_count > 0) return 0;
          if (s.status === 'in_progress') return 1;
          if (s.status === 'auto_submitted' && s.auto_submit_reason === 'violations') return 2;
          return 3;
        };
        const ra = rank(sa);
        const rb = rank(sb);
        if (ra !== rb) return ra - rb;
        const va = sa?.violation_count ?? 0;
        const vb = sb?.violation_count ?? 0;
        if (va !== vb) return vb - va;
        return a.full_name.localeCompare(b.full_name);
      });
  }, [levelFilter, search, sessionByStudent, statusFilter, students, violationsByStudent]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  };

  const toggleExpand = (studentId: string) => {
    setExpandedIds((prev) => ({ ...prev, [studentId]: !prev[studentId] }));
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
            {summary.submitted + summary.autoTime + summary.autoViolations}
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
          <span className="text-xs font-medium text-[#334155] block">Flagged (With Leaves)</span>
          <span
            className={`text-2xl font-bold font-mono tabular-nums mt-0.5 block ${
              summary.flagged > 0 ? 'text-red-700' : 'text-[#0B1F3A]'
            }`}
          >
            {summary.flagged}
          </span>
        </div>
      </div>

      {/* Recent Violation Feed (shown only when leave violations exist) */}
      {recentAlerts.length > 0 && (
        <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] border-l-4 border-l-red-600 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-red-700 inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Latest Recorded Leave Violations</span>
            </h3>
            <span className="text-[11px] text-[#334155]">Updates automatically</span>
          </div>
          <div className="divide-y divide-[#E2E8F0] bg-white rounded-lg border border-[#E2E8F0]">
            {recentAlerts.map((v) => {
              const st = studentById[v.student_id];
              const sess = sessionByStudent[v.student_id];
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
      <div className="flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-[#C9A227] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, matric, or Gmail..."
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
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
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
                <th className="py-3.5 px-4">Matric No.</th>
                <th className="py-3.5 px-4">Exam Status</th>
                <th className="py-3.5 px-4 text-center">Leaves</th>
                <th className="py-3.5 px-4">Started / Submitted</th>
                <th className="py-3.5 px-4 text-right">Event Log</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#334155]">
                    No candidates match the selected monitoring filter.
                  </td>
                </tr>
              ) : (
                rows.map((st) => {
                  const sess = sessionByStudent[st.id];
                  const events = violationsByStudent[st.id] || [];
                  const strikeCount =
                    sess?.violation_count ?? events.filter((e) => e.counts_as_violation).length;
                  const isExpanded = Boolean(expandedIds[st.id]);
                  const activeCourse =
                    sess?.active_course_id && courseById[sess.active_course_id]
                      ? courseById[sess.active_course_id].code
                      : null;
                  const remSec =
                    sess?.status === 'in_progress'
                      ? Math.max(0, Math.floor((new Date(sess.expires_at).getTime() - nowMs) / 1000))
                      : null;

                  return (
                    <Fragment key={st.id}>
                      <tr className={strikeCount > 0 ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-[#F5F7FA]/70'}>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-[#0B1F3A] block">{st.full_name}</span>
                          <span className="text-xs text-[#334155]">{st.email}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#334155]">{st.level}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {st.matric_number}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {!sess ? (
                            <span className="text-xs font-medium text-[#334155]">Not Started</span>
                          ) : sess.status === 'in_progress' ? (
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
                          ) : sess.status === 'submitted' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Submitted</span>
                            </span>
                          ) : sess.auto_submit_reason === 'violations' ? (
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
                          {strikeCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {strikeCount} / {maxViolations}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#334155]">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#334155] font-mono whitespace-nowrap">
                          {sess ? (
                            <div className="space-y-0.5">
                              <span className="block">Start: {formatDateTime(sess.started_at)}</span>
                              {sess.submitted_at && (
                                <span className="block text-[#0B1F3A]">
                                  End: {formatDateTime(sess.submitted_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {events.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(st.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
                            >
                              <span>
                                {isExpanded ? 'Hide' : 'View'} Log ({events.length})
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

                      {isExpanded && events.length > 0 && (
                        <tr>
                          <td colSpan={7} className="bg-[#F5F7FA] px-4 py-4">
                            <div className="rounded-lg bg-white border border-[#E2E8F0] overflow-hidden">
                              <div className="px-4 py-2.5 bg-[#F5F7FA] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#0B1F3A]">
                                  Recorded Events for {st.full_name} ({st.matric_number})
                                </span>
                                <span className="text-[#334155] font-mono">
                                  Counted violations: {strikeCount} / {maxViolations}
                                </span>
                              </div>
                              <div className="divide-y divide-[#E2E8F0]">
                                {events.map((ev) => {
                                  const stillAway = !ev.returned_at && sess?.status === 'in_progress';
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
