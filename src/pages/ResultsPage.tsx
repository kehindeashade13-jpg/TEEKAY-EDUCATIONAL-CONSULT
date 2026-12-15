import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Award, Lock } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Course, ExamResultRow } from '../types/cbt';

export function ResultsPage() {
  const { studentProfile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);
  const [results, setResults] = useState<ExamResultRow[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!supabase) {
        setLoading(false);
        return;
      }
      await refreshProfile();
      const [coursesRes, resultsRes] = await Promise.all([
        supabase.from('courses').select('*').order('course_number', { ascending: true }),
        supabase.from('exam_results').select('*'),
      ]);
      if (!mounted) return;
      if (coursesRes.data) setCourses(coursesRes.data as Course[]);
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

  return (
    <BrandShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/student/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A2342] hover:underline mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Student Dashboard</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0A2342]">Examination Results</h1>
            <p className="text-sm text-slate-600 mt-1 font-mono">
              {studentProfile?.full_name} · {studentProfile?.level} · {studentProfile?.matric_number}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-600">Checking result status...</div>
        ) : !isPublished ? (
          <div className="p-10 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/20 text-center space-y-4">
            <Lock className="w-10 h-10 text-[#0A2342] mx-auto" aria-hidden="true" />
            <h2 className="text-xl font-bold text-[#0A2342]">Results Pending Release</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Your examination scores remain sealed until released by the administrator. Please check
              back after official publication.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary Row */}
            <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/25 flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-3">
                <Award className="w-8 h-8 text-[#0A2342]" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#0A2342] font-semibold">
                    Official Score Summary
                  </p>
                  <p className="text-sm text-slate-600">Published across all 4 assessment courses</p>
                </div>
              </div>
              <div className="flex items-center gap-8 font-mono tabular-nums">
                <div>
                  <span className="block text-xs text-slate-600">Total Score</span>
                  <span className="text-2xl font-bold text-[#0A2342]">
                    {totalScore} / {totalQuestions}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-600">Overall Percentage</span>
                  <span className="text-2xl font-bold text-[#0A2342]">{overallPct}%</span>
                </div>
              </div>
            </div>

            {/* 4 Courses Score Table */}
            <div className="rounded-xl bg-white border border-[#0A2342]/20 overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0A2342]/15 text-xs font-semibold text-[#0A2342] bg-[#F4F7FB]">
                    <th className="py-3.5 px-5">Course</th>
                    <th className="py-3.5 px-5 text-right">Score</th>
                    <th className="py-3.5 px-5 text-right">Percentage</th>
                    <th className="py-3.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {courses.map((course) => {
                    const row = results.find((r) => r.course_id === course.id);
                    return (
                      <tr key={course.id}>
                        <td className="py-4 px-5">
                          <span className="font-mono text-xs text-[#0A2342] font-semibold block">
                            {course.code}
                          </span>
                          <span className="font-medium text-slate-900">{course.name}</span>
                        </td>
                        <td className="py-4 px-5 text-right font-mono tabular-nums text-slate-900">
                          {row ? `${row.score} / ${row.total_questions}` : '—'}
                        </td>
                        <td className="py-4 px-5 text-right font-mono tabular-nums text-[#0A2342] font-semibold">
                          {row ? `${row.percentage}%` : '—'}
                        </td>
                        <td className="py-4 px-5 text-right text-xs">
                          {row ? (
                            <span className="text-emerald-700 font-semibold">Graded & Published</span>
                          ) : (
                            <span className="text-slate-500">Not Attempted</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </BrandShell>
  );
}
