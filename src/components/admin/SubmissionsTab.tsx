import { useState } from 'react';
import { CheckCircle2, Download, Eye, EyeOff, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  ACADEMIC_LEVELS,
  type Course,
  type ExamAttempt,
  type ExamResultRow,
  type StudentProfile,
} from '../../types/cbt';

interface SubmissionsTabProps {
  students: StudentProfile[];
  courses: Course[];
  attempts: ExamAttempt[];
  results: ExamResultRow[];
  onRefresh: () => Promise<void>;
}

export function SubmissionsTab({
  students,
  courses,
  attempts,
  results,
  onRefresh,
}: SubmissionsTabProps) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = students.filter((s) => {
    const matchesLevel = levelFilter === 'ALL' || s.level === levelFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.matric_number.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q);
    return matchesLevel && matchesSearch;
  });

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
      ...courses.map((c) => `${c.code} (${c.name})`),
      'Published',
    ];

    const lines = filtered.map((s) => {
      const courseScores = courses.map((c) => {
        const res = results.find((r) => r.student_id === s.id && r.course_id === c.id);
        const att = attempts.find((a) => a.student_id === s.id && a.course_id === c.id);
        if (res) return `${res.score}/${res.total_questions} (${res.percentage}%)`;
        if (att?.status === 'in_progress') return 'In Progress';
        return 'Not Attempted';
      });
      return [
        `"${s.full_name.replace(/"/g, '""')}"`,
        s.level,
        `"${s.matric_number}"`,
        s.email,
        ...courseScores.map((v) => `"${v}"`),
        s.results_published ? 'Yes' : 'No',
      ].join(',');
    });

    const csvContent = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teekay-cbt-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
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

      {/* Bulk Publish Controls & Filter */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#C9A227] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or matric..."
              className="w-full pl-10 pr-3.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <select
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
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
                {courses.map((c) => (
                  <th key={c.id} className="py-3.5 px-4 text-right whitespace-nowrap">
                    {c.code}
                  </th>
                ))}
                <th className="py-3.5 px-4 text-right">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4 + courses.length} className="py-10 text-center text-[#334155]">
                    No student submissions found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F7FA]/70">
                    <td className="py-3 px-4 font-semibold text-[#0B1F3A] whitespace-nowrap">
                      {s.full_name}
                    </td>
                    <td className="py-3 px-4 text-[#334155] font-mono tabular-nums">{s.level}</td>
                    <td className="py-3 px-4 text-[#0B1F3A] font-semibold font-mono tabular-nums whitespace-nowrap">
                      {s.matric_number}
                    </td>
                    {courses.map((c) => {
                      const res = results.find((r) => r.student_id === s.id && r.course_id === c.id);
                      const att = attempts.find((a) => a.student_id === s.id && a.course_id === c.id);
                      return (
                        <td key={c.id} className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {res ? (
                            <span className="text-[#0B1F3A] font-semibold">
                              {res.score}/{res.total_questions}{' '}
                              <span className="text-xs text-[#334155] font-normal">({res.percentage}%)</span>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
