import { useCallback, useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, HelpCircle, Users } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { CoursesTab } from '../components/admin/CoursesTab';
import { QuestionsTab } from '../components/admin/QuestionsTab';
import { StudentsTab } from '../components/admin/StudentsTab';
import { SubmissionsTab } from '../components/admin/SubmissionsTab';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Course, ExamAttempt, ExamResultRow, ExamSettings, StudentProfile } from '../types/cbt';

type AdminTab = 'courses' | 'questions' | 'students' | 'submissions';

export function AdminDashboardPage() {
  const { adminProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);
  const [settings, setSettings] = useState<ExamSettings | null>(null);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [results, setResults] = useState<ExamResultRow[]>([]);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    const [coursesRes, settingsRes, studentsRes, attemptsRes, resultsRes] = await Promise.all([
      supabase.from('courses').select('*').order('course_number', { ascending: true }),
      supabase.from('exam_settings').select('*').eq('id', 1).single(),
      supabase.from('students').select('*').order('created_at', { ascending: false }),
      supabase.from('exam_attempts').select('*'),
      supabase.from('exam_results').select('*'),
    ]);

    if (coursesRes.data) setCourses(coursesRes.data as Course[]);
    if (settingsRes.data) setSettings(settingsRes.data as ExamSettings);
    if (studentsRes.data) setStudents(studentsRes.data as StudentProfile[]);
    if (attemptsRes.data) setAttempts(attemptsRes.data as ExamAttempt[]);
    if (resultsRes.data) setResults(resultsRes.data as ExamResultRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const submittedCount = attempts.filter((a) => a.status !== 'in_progress').length;
  const publishedStudentsCount = students.filter((s) => s.results_published).length;

  return (
    <BrandShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Top Admin Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <p className="inline-block text-xs font-semibold uppercase tracking-widest text-[#0B1F3A] border-b-2 border-[#C9A227] pb-0.5">
              Administrator Console
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-2">
              TEEKAY CBT Management
            </h1>
            <p className="text-xs text-[#334155] mt-1">
              Signed in as {adminProfile?.full_name || 'Administrator'} ({adminProfile?.email})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#334155] font-mono tabular-nums">
            <div>
              <span className="text-[#334155] font-sans font-medium block">Registered Students</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{students.length}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Courses</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{courses.length} / 4</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Submissions</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{submittedCount}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Results Released</span>
              <span className="text-lg font-bold text-[#0B1F3A]">
                {publishedStudentsCount} / {students.length}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'courses'
                ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                : 'text-[#334155] hover:text-[#0B1F3A] hover:bg-white'
            }`}
          >
            <BookOpen
              className={`w-4 h-4 ${activeTab === 'courses' ? 'text-[#C9A227]' : 'text-[#C9A227]'}`}
              aria-hidden="true"
            />
            <span>Courses & Timing</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'questions'
                ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                : 'text-[#334155] hover:text-[#0B1F3A] hover:bg-white'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Question Bank</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'students'
                ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                : 'text-[#334155] hover:text-[#0B1F3A] hover:bg-white'
            }`}
          >
            <Users className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Registered Students ({students.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('submissions')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'submissions'
                ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                : 'text-[#334155] hover:text-[#0B1F3A] hover:bg-white'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Submissions & Publish</span>
          </button>
        </div>

        {/* Active Tab Content */}
        {loading || !settings ? (
          <div className="py-16 text-center text-sm text-[#334155]">Loading administration data...</div>
        ) : (
          <>
            {activeTab === 'courses' && (
              <CoursesTab courses={courses} settings={settings} onRefresh={loadAll} />
            )}
            {activeTab === 'questions' && <QuestionsTab courses={courses} onRefresh={loadAll} />}
            {activeTab === 'students' && <StudentsTab students={students} onRefresh={loadAll} />}
            {activeTab === 'submissions' && (
              <SubmissionsTab
                students={students}
                courses={courses}
                attempts={attempts}
                results={results}
                onRefresh={loadAll}
              />
            )}
          </>
        )}
      </div>
    </BrandShell>
  );
}
