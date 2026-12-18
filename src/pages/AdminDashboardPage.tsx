import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, ClipboardCheck, HelpCircle, Users } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { CoursesTab } from '../components/admin/CoursesTab';
import { MonitoringTab } from '../components/admin/MonitoringTab';
import { QuestionsTab } from '../components/admin/QuestionsTab';
import { StudentsTab } from '../components/admin/StudentsTab';
import { SubmissionsTab } from '../components/admin/SubmissionsTab';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  Course,
  ExamAttempt,
  ExamCourseLink,
  ExamRecord,
  ExamResultRow,
  ExamSessionRecord,
  ExamViolationRecord,
  StudentProfile,
} from '../types/cbt';

type AdminTab = 'courses' | 'questions' | 'students' | 'monitoring' | 'submissions';

export function AdminDashboardPage() {
  const { adminProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');
  const [inspectStudentId, setInspectStudentId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [examCourses, setExamCourses] = useState<ExamCourseLink[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [results, setResults] = useState<ExamResultRow[]>([]);
  const [sessions, setSessions] = useState<ExamSessionRecord[]>([]);
  const [violations, setViolations] = useState<ExamViolationRecord[]>([]);

  const realtimeDebounceRef = useRef<number | null>(null);
  const configDebounceRef = useRef<number | null>(null);

  const loadLiveData = useCallback(async (sweepExpired = false) => {
    const client = supabase;
    if (!client) return;

    if (sweepExpired) {
      await client.rpc('admin_auto_submit_expired_sessions');
    }

    const [studentsRes, attemptsRes, resultsRes, sessionsRes, violationsRes] = await Promise.all([
      client.from('students').select('*').order('created_at', { ascending: false }),
      client.from('exam_attempts').select('*'),
      client.from('exam_results').select('*'),
      client.from('exam_sessions').select('*'),
      client
        .from('exam_violations')
        .select('*')
        .order('occurred_at', { ascending: false })
        .limit(2000),
    ]);

    if (studentsRes.data) setStudents(studentsRes.data as StudentProfile[]);
    if (attemptsRes.data) setAttempts(attemptsRes.data as ExamAttempt[]);
    if (resultsRes.data) setResults(resultsRes.data as ExamResultRow[]);
    if (sessionsRes.data) setSessions(sessionsRes.data as ExamSessionRecord[]);
    if (violationsRes.data) setViolations(violationsRes.data as ExamViolationRecord[]);
  }, []);

  const loadConfigData = useCallback(async () => {
    const client = supabase;
    if (!client) return;

    const [coursesRes, examsRes, examCoursesRes] = await Promise.all([
      client.from('courses').select('*').order('level', { ascending: true }).order('code', { ascending: true }),
      client.from('exams').select('*').order('level', { ascending: true }).order('created_at', { ascending: false }),
      client.from('exam_courses').select('*').order('sort_order', { ascending: true }),
    ]);

    if (coursesRes.data) setCourses(coursesRes.data as Course[]);
    if (examsRes.data) setExams(examsRes.data as ExamRecord[]);
    if (examCoursesRes.data) setExamCourses(examCoursesRes.data as ExamCourseLink[]);
  }, []);

  const loadAll = useCallback(
    async (sweepExpired = false) => {
      await Promise.all([loadConfigData(), loadLiveData(sweepExpired)]);
      setLoading(false);
    },
    [loadConfigData, loadLiveData]
  );

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  // Live Realtime updates + periodic fallback sweep so Exam Monitoring updates without refreshing
  useEffect(() => {
    const client = supabase;
    if (!client) return;

    const scheduleLiveReload = () => {
      if (realtimeDebounceRef.current) window.clearTimeout(realtimeDebounceRef.current);
      realtimeDebounceRef.current = window.setTimeout(() => {
        loadLiveData(false);
      }, 350);
    };

    const scheduleConfigReload = () => {
      if (configDebounceRef.current) window.clearTimeout(configDebounceRef.current);
      configDebounceRef.current = window.setTimeout(() => {
        loadConfigData();
      }, 500);
    };

    const channel = client
      .channel('teekay-admin-live-monitoring')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_sessions' }, scheduleLiveReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_violations' }, scheduleLiveReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_attempts' }, scheduleLiveReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, scheduleLiveReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exams' }, scheduleConfigReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_courses' }, scheduleConfigReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, scheduleConfigReload)
      .subscribe();

    const pollInterval = window.setInterval(() => {
      loadLiveData(true);
    }, 12000);

    return () => {
      if (realtimeDebounceRef.current) window.clearTimeout(realtimeDebounceRef.current);
      if (configDebounceRef.current) window.clearTimeout(configDebounceRef.current);
      window.clearInterval(pollInterval);
      client.removeChannel(channel);
    };
  }, [loadConfigData, loadLiveData]);

  const inProgressCount = sessions.filter((s) => s.status === 'in_progress').length;
  const submittedSessionsCount = sessions.filter((s) => s.status !== 'in_progress').length;
  const flaggedStudentsSet = new Set(
    sessions.filter((s) => s.violation_count > 0).map((s) => s.student_id)
  );
  const flaggedCount = flaggedStudentsSet.size;
  const publishedStudentsCount = students.filter((s) => s.results_published).length;

  const handleInspectViolations = (studentId: string) => {
    setInspectStudentId(studentId);
    setActiveTab('monitoring');
  };

  return (
    <BrandShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Top Admin Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <p className="inline-block text-xs font-semibold uppercase tracking-widest text-[#0B1F3A] border-b-2 border-[#C9A227] pb-0.5">
              Administrator Console
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-2">
              TEEKAY EDUCATIONAL CONSULT
            </h1>
            <p className="text-xs text-[#334155] mt-1">
              CBT Management · Signed in as {adminProfile?.full_name || 'Administrator'} ({adminProfile?.email})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#334155] font-mono tabular-nums">
            <div>
              <span className="text-[#334155] font-sans font-medium block">Students</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{students.length}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Exams</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{exams.length}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">In Progress</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{inProgressCount}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Submitted</span>
              <span className="text-lg font-bold text-[#0B1F3A]">{submittedSessionsCount}</span>
            </div>
            <div>
              <span className="text-[#334155] font-sans font-medium block">Flagged</span>
              <span className={`text-lg font-bold ${flaggedCount > 0 ? 'text-red-700' : 'text-[#0B1F3A]'}`}>
                {flaggedCount}
              </span>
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
            <BookOpen className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Courses & Exams</span>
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
            onClick={() => setActiveTab('monitoring')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'monitoring'
                ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                : 'text-[#334155] hover:text-[#0B1F3A] hover:bg-white'
            }`}
          >
            <Activity className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Exam Monitoring{flaggedCount > 0 ? ` (${flaggedCount})` : ''}</span>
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
        {loading ? (
          <div className="py-16 text-center text-sm text-[#334155]">Loading administration data...</div>
        ) : (
          <>
            {activeTab === 'courses' && (
              <CoursesTab
                courses={courses}
                exams={exams}
                examCourses={examCourses}
                sessions={sessions}
                attempts={attempts}
                onRefresh={() => loadAll(false)}
              />
            )}
            {activeTab === 'questions' && (
              <QuestionsTab courses={courses} onRefresh={() => loadAll(false)} />
            )}
            {activeTab === 'students' && (
              <StudentsTab
                students={students}
                courses={courses}
                attempts={attempts}
                onRefresh={() => loadAll(false)}
              />
            )}
            {activeTab === 'monitoring' && (
              <MonitoringTab
                students={students}
                courses={courses}
                exams={exams}
                examCourses={examCourses}
                sessions={sessions}
                attempts={attempts}
                violations={violations}
                initialStudentFilter={inspectStudentId}
                onClearInitialFilter={() => setInspectStudentId(null)}
                onRefresh={() => loadAll(true)}
              />
            )}
            {activeTab === 'submissions' && (
              <SubmissionsTab
                students={students}
                courses={courses}
                exams={exams}
                examCourses={examCourses}
                attempts={attempts}
                results={results}
                sessions={sessions}
                violations={violations}
                onInspectViolations={handleInspectViolations}
                onRefresh={() => loadAll(true)}
              />
            )}
          </>
        )}
      </div>
    </BrandShell>
  );
}
