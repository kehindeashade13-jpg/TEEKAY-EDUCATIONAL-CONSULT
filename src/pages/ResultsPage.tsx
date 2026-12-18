import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Award, Lock } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Course, ExamRecord, ExamResultRow } from '../types/cbt';

export function ResultsPage() {
  const { studentProfile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [results, setResults] = useState<ExamResultRow[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!supabase) {
        setLoading(false);
        return;
      }
      await refreshProfile();
      const [coursesRes, examsRes, resultsRes] = await Promise.all([
        supabase.from('courses').select('*').order('code', { ascending: true }),
        supabase.from('exams').select('*').order('created_at', { ascending: false }),
        supabase.from('exam_results').select('*'),
      ]);
      if (!mounted) return;
      if (coursesRes.data) setCourses(coursesRes.data as Course[]);
      if (examsRes.data) setExams(examsRes.data as ExamRecord[]);
      if (resultsRes.data) setResults(resultsRes.data as ExamResultRow[]);
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshProfile]);

  const isPublished = Boolean(studentProfile?.results_published);
  const totalScore = results.reduce((sum, r) => sum + r.score, 0);
  const totalQuestions = results.reduce((sum, r) => sum + r.total_questions, 0);
  const overallPct =
    totalQuestions > 0 ? ((totalScore / totalQuestions) * 100).toFixed(1) : '0.0';

  const groupedByExam = useMemo(() => {
    const groups: Array<{
      exam: ExamRecord | null;
      key: string;
      rows: Array<{ course: Course; result: ExamResultRow }>;
    }> = [];

    const byExamId: Record<string, ExamResultRow[]> = {};
    for (const r of results) {
      const k = r.exam_id || 'legacy';
      if (!byExamId[k]) byExamId[k] = [];
      byExamId[k].push(r);
    }

    for (const [key, resList] of Object.entries(byExamId)) {
      const exam = key === 'legacy' ? null : exams.find((e) => e.id === key) || null;
      const rows = resList
        .map((result) => {
          const course = courses.find((c) => c.id === result.course_id);
          return course ? { course, result } : null;
        })
        .filter((x): x is { course: Course; result: ExamResultRow } => Boolean(x))
        .sort((a, b) => a.course.code.localeCompare(b.course.code));
      if (rows.length > 0) {
        groups.push({ exam, key, rows });
      }
    }
    return groups;
  }, [courses, exams, results]);

  return (
    <BrandShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div>
          <Link
            to="/student/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] hover:underline mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
            <span>Back to Student Dashboard</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A]">Examination Results</h1>
          <p className="text-sm text-[#334155] mt-1 font-mono">
            {studentProfile?.full_name} · {studentProfile?.level} · {studentProfile?.matric_number}
          </p>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-[#334155]">Checking result status...</div>
        ) : !isPublished ? (
          <div className="p-10 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-center space-y-4">
            <Lock className="w-10 h-10 text-[#C9A227] mx-auto" aria-hidden="true" />
            <h2 className="text-xl font-bold text-[#0B1F3A]">Results Pending Release</h2>
            <p className="text-sm text-[#334155] max-w-md mx-auto leading-relaxed">
              Your examination scores remain sealed until released by the administrator. Please check
              back after official publication.
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-center space-y-3">
            <Award className="w-10 h-10 text-[#C9A227] mx-auto" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0B1F3A]">No Graded Submissions Yet</h2>
            <p className="text-sm text-[#334155]">
              Results are published for your account, and scores will appear here once you complete
              an exam.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary Row */}
            <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-3">
                <Award className="w-8 h-8 text-[#C9A227]" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#0B1F3A] font-semibold">
                    Official Score Summary
                  </p>
                  <p className="text-sm text-[#334155]">
                    Published across {results.length} graded{' '}
                    {results.length === 1 ? 'course' : 'courses'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-8 font-mono tabular-nums">
                <div>
                  <span className="block text-xs text-[#334155]">Total Score</span>
                  <span className="text-2xl font-bold text-[#0B1F3A]">
                    {totalScore} / {totalQuestions}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-[#334155]">Overall Percentage</span>
                  <span className="text-2xl font-bold text-[#0B1F3A] border-b-2 border-[#C9A227] pb-0.5">
                    {overallPct}%
                  </span>
                </div>
              </div>
            </div>

            {/* Grouped per Exam */}
            {groupedByExam.map((group) => (
              <div
                key={group.key}
                className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-[#F5F7FA] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    {group.exam ? group.exam.title : 'Published Examination'}
                  </h2>
                  {group.exam && (
                    <span
                      className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded border ${
                        group.exam.is_sitting
                          ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                          : 'bg-white text-[#0B1F3A] border-[#0B1F3A]/40'
                      }`}
                    >
                      {group.exam.is_sitting ? 'Sitting' : 'Flexible'}
                    </span>
                  )}
                </div>

                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#0B1F3A] bg-white">
                      <th className="py-3 px-5">Course</th>
                      <th className="py-3 px-5 text-right">Score</th>
                      <th className="py-3 px-5 text-right">Percentage</th>
                      <th className="py-3 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {group.rows.map(({ course, result }) => (
                      <tr key={result.id}>
                        <td className="py-3.5 px-5">
                          <span className="font-mono text-xs text-[#0B1F3A] font-semibold block">
                            {course.code}
                          </span>
                          <span className="font-medium text-[#0B1F3A]">{course.name}</span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#334155]">
                          {result.score} / {result.total_questions}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#0B1F3A] font-semibold">
                          {result.percentage}%
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs">
                          <span className="text-emerald-700 font-semibold">Graded & Published</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>
    </BrandShell>
  );
}
