import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Eye, EyeOff, Search } from 'lucide-react';
import { csvCell } from '../../lib/examFormat';
import { supabase } from '../../lib/supabase';
import {
  ACADEMIC_LEVELS,
  type Course,
  type ExamAttempt,
  type ExamCourseLink,
  type ExamRecord,
  type ExamResultRow,
  type ExamSessionRecord,
  type ExamViolationRecord,
  type StudentProfile,
} from '../../types/cbt';

interface SubmissionsTabProps {
  students: StudentProfile[];
  courses: Course[];
  exams: ExamRecord[];
  examCourses: ExamCourseLink[];
  attempts: ExamAttempt[];
  results: ExamResultRow[];
  sessions: ExamSessionRecord[];
  violations: ExamViolationRecord[];
  onInspectViolations?: (studentId: string) => void;
  onRefresh: () => Promise<void>;
}

export function SubmissionsTab({
  students,
  courses,
  exams,
  attempts,
  results,
  sessions,
  violations,
  onInspectViolations,
  onRefresh,
}: SubmissionsTabProps) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [examFilter, setExamFilter] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const courseOptions = useMemo(() => {
    return courses
      .filter((c) => levelFilter === 'ALL' || c.level === levelFilter)
      .sort((a, b) => (a.level === b.level ? a.code.localeCompare(b.code) : a.level.localeCompare(b.level)));
  }, [courses, levelFilter]);

  const examOptions = useMemo(() => {
    return exams.filter((e) => levelFilter === 'ALL' || e.level === levelFilter);
  }, [exams, levelFilter]);

  useEffect(() => {
    if (courseFilter !== 'ALL' && !courseOptions.some((c) => c.id === courseFilter)) {
      setCourseFilter('ALL');
    }
    if (examFilter !== 'ALL' && !examOptions.some((e) => e.id === examFilter)) {
      setExamFilter('ALL');
    }
  }, [courseFilter, courseOptions, examFilter, examOptions]);

  const visibleCourses = useMemo(() => {
    if (courseFilter !== 'ALL') {
      return courses.filter((c) => c.id === courseFilter);
    }
    if (levelFilter !== 'ALL') {
      return courses
        .filter((c) => c.level === levelFilter)
        .sort((a, b) => a.code.localeCompare(b.code));
    }
    return [...courses].sort((a, b) =>
      a.level === b.level ? a.code.localeCompare(b.code) : a.level.localeCompare(b.level)
    );
  }, [courseFilter, courses, levelFilter]);

  const violationCountByStudent = useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of violations) {
      if (v.counts_as_violation) {
        map[v.student_id] = (map[v.student_id] || 0) + 1;
      }
    }
    return map;
  }, [violations]);

  const autoViolStudentSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      if (s.status === 'auto_submitted' && s.auto_submit_reason === 'violations') {
        set.add(s.student_id);
      }
    }
    return set;
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const targetCourse = courseFilter !== 'ALL' ? courses.find((c) => c.id === courseFilter) : null;
    const targetExam = examFilter !== 'ALL' ? exams.find((e) => e.id === examFilter) : null;

    return students.filter((s) => {
      if (levelFilter !== 'ALL' && s.level !== levelFilter) return false;
      if (targetCourse && s.level !== targetCourse.level) return false;
      if (targetExam && s.level !== targetExam.level) return false;
      if (
        q &&
        !s.full_name.toLowerCase().includes(q) &&
        !s.matric_number.toLowerCase().includes(q) &&
        !s.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [courseFilter, courses, examFilter, exams, levelFilter, search, students]);

  const getCourseOutcome = (studentId: string, courseId: string) => {
    const resList = results.filter(
      (r) =>
        r.student_id === studentId &&
        r.course_id === courseId &&
        (examFilter === 'ALL' || r.exam_id === examFilter)
    );
    const attList = attempts.filter(
      (a) =>
        a.student_id === studentId &&
        a.course_id === courseId &&
        (examFilter === 'ALL' || a.exam_id === examFilter)
    );
    const latestRes = resList[resList.length - 1];
    const latestAtt = attList[attList.length - 1];
    return { res: latestRes, att: latestAtt };
  };

  const handlePublishToggle = async (studentId: string | null, publish: boolean) => {
    if (!supabase) return;
    setBusyId(studentId ?? 'ALL');
    setFeedback(null);

    const { error } = await supabase.rpc('admin_set_publish_status', {
      p_student_id: studentId,
      p_publish: publish,
    });

    setBusyId(null);
    if (!error) {
      setFeedback(
        studentId === null
          ? publish
            ? 'All student results have been published.'
            : 'All student results have been unpublished.'
          : publish
            ? 'Student results published.'
            : 'Student results unpublished.'
      );
      await onRefresh();
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Full Name',
      'Level',
      'Matric Number',
      'Gmail',
      'Violations',
      'Auto-Submitted (Violations)',
      ...visibleCourses.map((c) => `${c.code} (${c.level})`),
      'Published',
    ];

    const lines = filtered.map((s) => {
      const vCount = violationCountByStudent[s.id] ?? 0;
      const autoViol = autoViolStudentSet.has(s.id);
      const courseScores = visibleCourses.map((c) => {
        const { res, att } = getCourseOutcome(s.id, c.id);
        if (res) return `${res.score}/${res.total_questions} (${res.percentage}%)`;
        if (att?.status === 'in_progress') return 'In Progress';
        return 'Not Attempted';
      });
      return [
        csvCell(s.full_name),
        csvCell(s.level),
        csvCell(s.matric_number),
        csvCell(s.email),
        csvCell(vCount),
        csvCell(autoViol ? 'Yes' : 'No'),
        ...courseScores.map((v) => csvCell(v)),
        csvCell(s.results_published ? 'Yes' : 'No'),
      ].join(',');
    });

    const csvContent = [headers.map((h) => csvCell(h)).join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teekay-educational-consult-cbt-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Bulk Publish Controls & Filters */}
      <div className="flex flex-col xl:flex-row gap-4 justify-between items-stretch xl:items-center p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search
              className="w-4 h-4 text-[#C9A227] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or matric..."
              className="w-full pl-10 pr-3.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <select
            aria-label="Filter submissions by level"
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
            aria-label="Filter submissions by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">All Courses</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} – {c.name} ({c.level})
              </option>
            ))}
          </select>

          {examOptions.length > 0 && (
            <select
              aria-label="Filter submissions by exam"
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
            >
              <option value="ALL">All Exams</option>
              {examOptions.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.is_sitting ? 'Sitting' : 'Flexible'})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busyId === 'ALL'}
            onClick={() => handlePublishToggle(null, true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
            <span>Publish All</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'ALL'}
            onClick={() => handlePublishToggle(null, false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#0B1F3A] text-[#0B1F3A] bg-white font-semibold text-xs hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
            <span>Unpublish All</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#0B1F3A] text-[#0B1F3A] bg-white font-semibold text-xs hover:bg-[#F5F7FA] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Submissions Matrix Table */}
      <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#0B1F3A] bg-[#F5F7FA]">
                <th className="py-3.5 px-4">Candidate</th>
                <th className="py-3.5 px-4">Level</th>
                <th className="py-3.5 px-4">Matric No.</th>
                {visibleCourses.map((c) => (
                  <th key={c.id} className="py-3.5 px-4 text-right whitespace-nowrap">
                    {c.code}
                    {levelFilter === 'ALL' && (
                      <span className="block text-[10px] font-normal text-[#334155]">{c.level}</span>
                    )}
                  </th>
                ))}
                <th className="py-3.5 px-4 text-right">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4 + visibleCourses.length} className="py-10 text-center text-[#334155]">
                    No student submissions match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const vCount = violationCountByStudent[s.id] ?? 0;
                  const autoViol = autoViolStudentSet.has(s.id);

                  return (
                    <tr key={s.id} className="hover:bg-[#F5F7FA]/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0B1F3A]">{s.full_name}</span>
                          {vCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onInspectViolations?.(s.id)}
                              title={`View ${vCount} recorded violation(s) in Exam Monitoring`}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-bold cursor-pointer border ${
                                autoViol
                                  ? 'bg-red-100 border-red-300 text-red-800'
                                  : 'bg-amber-50 border-amber-400 text-amber-900'
                              }`}
                            >
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                {vCount} {autoViol ? '· Auto' : ''}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#334155] font-mono tabular-nums">{s.level}</td>
                      <td className="py-3 px-4 text-[#0B1F3A] font-semibold font-mono tabular-nums whitespace-nowrap">
                        {s.matric_number}
                      </td>
                      {visibleCourses.map((c) => {
                        const { res, att } = getCourseOutcome(s.id, c.id);
                        return (
                          <td
                            key={c.id}
                            className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap"
                          >
                            {res ? (
                              <span className="text-[#0B1F3A] font-semibold">
                                {res.score}/{res.total_questions}{' '}
                                <span className="text-xs text-[#334155] font-normal">
                                  ({res.percentage}%)
                                </span>
                              </span>
                            ) : att?.status === 'in_progress' ? (
                              <span className="text-xs text-amber-800 font-semibold">In Progress</span>
                            ) : (
                              <span className="text-xs text-[#334155]">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => handlePublishToggle(s.id, !s.results_published)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            s.results_published
                              ? 'border border-emerald-700 text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                              : 'bg-[#0B1F3A] text-white hover:bg-[#143159]'
                          }`}
                        >
                          {s.results_published ? 'Published · Unpublish' : 'Publish'}
                        </button>
                      </td>
                    </tr>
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
