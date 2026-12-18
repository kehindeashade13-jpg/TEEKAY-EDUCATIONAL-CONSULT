import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  ACADEMIC_LEVELS,
  type AcademicLevel,
  type Course,
  type ExamAttempt,
  type ExamCourseLink,
  type ExamRecord,
  type ExamSessionRecord,
} from '../../types/cbt';

function toLocalDatetimeValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeValue(localStr: string): string | null {
  if (!localStr.trim()) return null;
  const d = new Date(localStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not set';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

interface CoursesTabProps {
  courses: Course[];
  exams: ExamRecord[];
  examCourses: ExamCourseLink[];
  sessions: ExamSessionRecord[];
  attempts: ExamAttempt[];
  onRefresh: () => Promise<void>;
}

interface CourseTimingDraft {
  duration_minutes: string;
  start_at: string;
  end_at: string;
}

export function CoursesTab({
  courses,
  exams,
  examCourses,
  sessions,
  attempts,
  onRefresh,
}: CoursesTabProps) {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Question counts per course for the exam builder
  const [questionCounts, setQuestionCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    (async () => {
      const { data } = await client.from('questions').select('course_id');
      if (!active || !data) return;
      const counts: Record<string, number> = {};
      for (const row of data as Array<{ course_id: string }>) {
        counts[row.course_id] = (counts[row.course_id] || 0) + 1;
      }
      setQuestionCounts(counts);
    })();
    return () => {
      active = false;
    };
  }, [courses.length]);

  // Helper: map examId -> started count
  const examStartedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const s of sessions) {
      if (s.exam_id) map[s.exam_id] = true;
    }
    for (const a of attempts) {
      if (a.exam_id) map[a.exam_id] = true;
    }
    return map;
  }, [sessions, attempts]);

  // ========================
  // EXAM BUILDER STATE
  // ========================
  const [showExamForm, setShowExamForm] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examLevel, setExamLevel] = useState<AcademicLevel>('100L');
  const [isSitting, setIsSitting] = useState(true);
  const [monitorTabSwitching, setMonitorTabSwitching] = useState(true);
  const [maxViolationsInput, setMaxViolationsInput] = useState('3');
  const [useCourseTimers, setUseCourseTimers] = useState(false);
  const [totalDuration, setTotalDuration] = useState('90');
  const [examStart, setExamStart] = useState('');
  const [examEnd, setExamEnd] = useState('');
  const [examActive, setExamActive] = useState(true);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [courseTimings, setCourseTimings] = useState<Record<string, CourseTimingDraft>>({});
  const [savingExam, setSavingExam] = useState(false);
  const [deleteExamTarget, setDeleteExamTarget] = useState<ExamRecord | null>(null);

  const isEditingLockedExam = Boolean(editingExamId && examStartedMap[editingExamId]);

  const coursesForExamLevel = useMemo(
    () =>
      courses
        .filter((c) => c.level === examLevel)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [courses, examLevel]
  );

  const openNewExamForm = (defaultLevel: AcademicLevel = '100L') => {
    setFeedback(null);
    setEditingExamId(null);
    setExamTitle(`${defaultLevel} Examination`);
    setExamLevel(defaultLevel);
    setIsSitting(true);
    setMonitorTabSwitching(true);
    setMaxViolationsInput('3');
    setUseCourseTimers(false);
    setTotalDuration('90');
    setExamStart('');
    setExamEnd('');
    setExamActive(true);
    const levelCourses = courses.filter((c) => c.level === defaultLevel);
    setSelectedCourseIds(levelCourses.map((c) => c.id));
    const timingMap: Record<string, CourseTimingDraft> = {};
    for (const c of levelCourses) {
      timingMap[c.id] = {
        duration_minutes: String(c.duration_minutes || 30),
        start_at: '',
        end_at: '',
      };
    }
    setCourseTimings(timingMap);
    setShowExamForm(true);
  };

  const openEditExamForm = (exam: ExamRecord) => {
    setFeedback(null);
    setEditingExamId(exam.id);
    setExamTitle(exam.title);
    setExamLevel(exam.level);
    setIsSitting(exam.is_sitting);
    setMonitorTabSwitching(exam.monitor_tab_switching);
    setMaxViolationsInput(
      exam.max_violations === null || exam.max_violations === undefined
        ? ''
        : String(exam.max_violations)
    );
    setUseCourseTimers(exam.use_course_timers);
    setTotalDuration(String(exam.total_duration_minutes || 90));
    setExamStart(toLocalDatetimeValue(exam.start_at));
    setExamEnd(toLocalDatetimeValue(exam.end_at));
    setExamActive(exam.is_active);

    const links = examCourses
      .filter((ec) => ec.exam_id === exam.id)
      .sort((a, b) => a.sort_order - b.sort_order);

    setSelectedCourseIds(links.map((l) => l.course_id));
    const timingMap: Record<string, CourseTimingDraft> = {};
    for (const c of courses.filter((x) => x.level === exam.level)) {
      const link = links.find((l) => l.course_id === c.id);
      timingMap[c.id] = {
        duration_minutes: String(link?.duration_minutes ?? c.duration_minutes ?? 30),
        start_at: toLocalDatetimeValue(link?.start_at ?? null),
        end_at: toLocalDatetimeValue(link?.end_at ?? null),
      };
    }
    setCourseTimings(timingMap);
    setShowExamForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExamLevelChange = (lvl: AcademicLevel) => {
    if (isEditingLockedExam) return;
    setExamLevel(lvl);
    const levelCourses = courses.filter((c) => c.level === lvl);
    setSelectedCourseIds(levelCourses.map((c) => c.id));
    setCourseTimings((prev) => {
      const next = { ...prev };
      for (const c of levelCourses) {
        if (!next[c.id]) {
          next[c.id] = {
            duration_minutes: String(c.duration_minutes || 30),
            start_at: '',
            end_at: '',
          };
        }
      }
      return next;
    });
  };

  const toggleCourseInExam = (course: Course) => {
    setSelectedCourseIds((prev) => {
      if (prev.includes(course.id)) {
        return prev.filter((id) => id !== course.id);
      }
      setCourseTimings((tPrev) => ({
        ...tPrev,
        [course.id]: tPrev[course.id] || {
          duration_minutes: String(course.duration_minutes || 30),
          start_at: '',
          end_at: '',
        },
      }));
      return [...prev, course.id];
    });
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    if (selectedCourseIds.length === 0) {
      setFeedback({ type: 'err', text: 'Select at least one course to include in this exam.' });
      return;
    }

    const startIso = isSitting ? fromLocalDatetimeValue(examStart) : null;
    const endIso = isSitting ? fromLocalDatetimeValue(examEnd) : null;

    if (isSitting && startIso && endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setFeedback({ type: 'err', text: 'Exam End Time must be later than Exam Start Time.' });
      return;
    }

    if (!isSitting) {
      for (const cid of selectedCourseIds) {
        const t = courseTimings[cid];
        const cs = t ? fromLocalDatetimeValue(t.start_at) : null;
        const ce = t ? fromLocalDatetimeValue(t.end_at) : null;
        if (cs && ce && new Date(ce).getTime() <= new Date(cs).getTime()) {
          const courseName = courses.find((c) => c.id === cid)?.code || 'Selected course';
          setFeedback({
            type: 'err',
            text: `${courseName}: End Time must be later than Start Time.`,
          });
          return;
        }
      }
    }

    const parsedMaxViolations = maxViolationsInput.trim()
      ? Math.max(1, Math.floor(Number(maxViolationsInput)))
      : null;

    const finalMaxViolations = isSitting
      ? parsedMaxViolations ?? 3
      : monitorTabSwitching
        ? parsedMaxViolations
        : null;

    const payload = {
      title: examTitle.trim() || `${examLevel} Examination`,
      level: examLevel,
      is_sitting: isSitting,
      monitor_tab_switching: isSitting ? true : monitorTabSwitching,
      max_violations: finalMaxViolations,
      use_course_timers: isSitting ? useCourseTimers : false,
      total_duration_minutes: Math.max(1, Math.floor(Number(totalDuration) || 90)),
      start_at: startIso,
      end_at: endIso,
      is_active: examActive,
      updated_at: new Date().toISOString(),
    };

    setSavingExam(true);
    let targetExamId = editingExamId;

    if (editingExamId) {
      const updatePayload = isEditingLockedExam
        ? {
            title: payload.title,
            monitor_tab_switching: payload.monitor_tab_switching,
            max_violations: payload.max_violations,
            use_course_timers: payload.use_course_timers,
            total_duration_minutes: payload.total_duration_minutes,
            start_at: payload.start_at,
            end_at: payload.end_at,
            is_active: payload.is_active,
            updated_at: payload.updated_at,
          }
        : payload;

      const { error } = await supabase.from('exams').update(updatePayload).eq('id', editingExamId);
      if (error) {
        setSavingExam(false);
        setFeedback({ type: 'err', text: error.message });
        return;
      }
    } else {
      const { data, error } = await supabase
        .from('exams')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data) {
        setSavingExam(false);
        setFeedback({ type: 'err', text: error?.message || 'Failed to create exam.' });
        return;
      }
      targetExamId = data.id;
    }

    if (targetExamId) {
      const existingLinks = examCourses.filter((ec) => ec.exam_id === targetExamId);
      const existingIds = existingLinks.map((l) => l.course_id);
      const toRemove = existingLinks.filter((l) => !selectedCourseIds.includes(l.course_id));

      for (const rem of toRemove) {
        const hasAttempt = attempts.some(
          (a) => a.exam_id === targetExamId && a.course_id === rem.course_id
        );
        if (hasAttempt) {
          setSavingExam(false);
          const code = courses.find((c) => c.id === rem.course_id)?.code || 'A course';
          setFeedback({
            type: 'err',
            text: `${code} cannot be removed because a student already has an attempt for it in this exam.`,
          });
          await onRefresh();
          return;
        }
        await supabase.from('exam_courses').delete().eq('id', rem.id);
      }

      const orderedIds = courses
        .filter((c) => selectedCourseIds.includes(c.id))
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((c) => c.id);

      for (let idx = 0; idx < orderedIds.length; idx++) {
        const cid = orderedIds[idx];
        const course = courses.find((c) => c.id === cid);
        const timing = courseTimings[cid];
        const dur = Math.max(
          1,
          Math.floor(Number(timing?.duration_minutes) || course?.duration_minutes || 30)
        );
        const linkPayload = {
          exam_id: targetExamId,
          course_id: cid,
          duration_minutes: dur,
          start_at: isSitting ? null : fromLocalDatetimeValue(timing?.start_at || ''),
          end_at: isSitting ? null : fromLocalDatetimeValue(timing?.end_at || ''),
          sort_order: idx + 1,
        };

        if (existingIds.includes(cid)) {
          await supabase
            .from('exam_courses')
            .update({
              duration_minutes: linkPayload.duration_minutes,
              start_at: linkPayload.start_at,
              end_at: linkPayload.end_at,
              sort_order: linkPayload.sort_order,
            })
            .eq('exam_id', targetExamId)
            .eq('course_id', cid);
        } else {
          const { error: linkErr } = await supabase.from('exam_courses').insert(linkPayload);
          if (linkErr) {
            setSavingExam(false);
            setFeedback({ type: 'err', text: linkErr.message });
            return;
          }
        }
      }
    }

    setSavingExam(false);
    setShowExamForm(false);
    setEditingExamId(null);
    setFeedback({
      type: 'ok',
      text: editingExamId
        ? 'Exam updated successfully.'
        : `Created ${isSitting ? 'Sitting' : 'Flexible'} exam "${payload.title}" for ${examLevel}.`,
    });
    await onRefresh();
  };

  const handleToggleExamActive = async (exam: ExamRecord) => {
    if (!supabase) return;
    setFeedback(null);
    const { error } = await supabase
      .from('exams')
      .update({ is_active: !exam.is_active, updated_at: new Date().toISOString() })
      .eq('id', exam.id);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      await onRefresh();
    }
  };

  const confirmDeleteExam = async () => {
    if (!supabase || !deleteExamTarget) return;
    const { error } = await supabase.from('exams').delete().eq('id', deleteExamTarget.id);
    setDeleteExamTarget(null);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({ type: 'ok', text: `Deleted exam "${deleteExamTarget.title}".` });
      await onRefresh();
    }
  };

  // ========================
  // COURSE BANK STATE
  // ========================
  const [courseLevelFilter, setCourseLevelFilter] = useState<string>('ALL');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newLevel, setNewLevel] = useState<AcademicLevel>('100L');
  const [newDesc, setNewDesc] = useState('');
  const [newDuration, setNewDuration] = useState('30');
  const [addingCourse, setAddingCourse] = useState(false);

  const [courseDrafts, setCourseDrafts] = useState<
    Record<
      string,
      {
        code: string;
        name: string;
        level: AcademicLevel;
        description: string;
        duration_minutes: string;
        is_active: boolean;
      }
    >
  >({});

  useEffect(() => {
    const map: typeof courseDrafts = {};
    for (const c of courses) {
      map[c.id] = {
        code: c.code,
        name: c.name,
        level: c.level,
        description: c.description || '',
        duration_minutes: String(c.duration_minutes || 30),
        is_active: c.is_active,
      };
    }
    setCourseDrafts(map);
  }, [courses]);

  const [savingCourseId, setSavingCourseId] = useState<string | null>(null);
  const [deleteCourseTarget, setDeleteCourseTarget] = useState<Course | null>(null);

  const filteredCourses = useMemo(() => {
    const list =
      courseLevelFilter === 'ALL'
        ? courses
        : courses.filter((c) => c.level === courseLevelFilter);
    return [...list].sort((a, b) => {
      if (a.level !== b.level) return a.level.localeCompare(b.level);
      return a.code.localeCompare(b.code);
    });
  }, [courses, courseLevelFilter]);

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const code = newCode.trim().toUpperCase();
    const name = newName.trim();
    if (!code || !name) {
      setFeedback({ type: 'err', text: 'Please enter both Course Code and Course Title.' });
      return;
    }

    setAddingCourse(true);
    const { error } = await supabase.from('courses').insert({
      level: newLevel,
      code,
      name,
      description: newDesc.trim() || `${newLevel} examination course`,
      duration_minutes: Math.max(1, Math.floor(Number(newDuration) || 30)),
      course_number: 0,
      is_active: true,
    });
    setAddingCourse(false);

    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setNewCode('');
      setNewName('');
      setNewDesc('');
      setNewDuration('30');
      setFeedback({ type: 'ok', text: `Added ${code} – ${name} (${newLevel}).` });
      await onRefresh();
    }
  };

  const handleSaveCourse = async (courseId: string) => {
    if (!supabase) return;
    const draft = courseDrafts[courseId];
    if (!draft) return;
    setFeedback(null);
    setSavingCourseId(courseId);

    const { error } = await supabase
      .from('courses')
      .update({
        code: draft.code.trim().toUpperCase(),
        name: draft.name.trim(),
        level: draft.level,
        description: draft.description.trim(),
        duration_minutes: Math.max(1, Math.floor(Number(draft.duration_minutes) || 30)),
        is_active: draft.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', courseId);

    setSavingCourseId(null);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({
        type: 'ok',
        text: `Updated ${draft.code.toUpperCase()} – ${draft.name} (${draft.level}).`,
      });
      await onRefresh();
    }
  };

  const confirmDeleteCourse = async () => {
    if (!supabase || !deleteCourseTarget) return;
    const { error } = await supabase.from('courses').delete().eq('id', deleteCourseTarget.id);
    const target = deleteCourseTarget;
    setDeleteCourseTarget(null);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({ type: 'ok', text: `Deleted ${target.code} – ${target.name}.` });
      await onRefresh();
    }
  };

  return (
    <div className="space-y-10">
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-lg border text-sm flex items-center gap-2.5 ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-300 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SECTION A: EXAM SETUP & LIST */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-[#C9A227]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-[#0B1F3A]">Examinations & Sitting Mode</h2>
              <p className="text-xs text-[#334155]">
                Create exams per academic level, pick which courses are included, and choose Sitting
                (one supervised session) or Flexible (separate per-course exams).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNewExamForm('100L')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>Create New Exam</span>
          </button>
        </div>

        {/* Exam Builder Form */}
        {showExamForm && (
          <form
            onSubmit={handleSaveExam}
            className="p-6 rounded-xl bg-[#F5F7FA] border-2 border-[#0B1F3A]/20 space-y-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                {editingExamId ? 'Edit Examination' : 'Create New Examination'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowExamForm(false);
                  setEditingExamId(null);
                }}
                className="p-1.5 rounded hover:bg-white text-[#334155] cursor-pointer"
                aria-label="Close exam form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEditingLockedExam && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2.5">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <span>
                  <strong>Mode and level are locked.</strong> At least one student has already
                  started this exam, so its academic level and Sitting/Flexible mode cannot be
                  changed. You can still update timing, title, and monitoring limits.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                  Exam Title
                </label>
                <input
                  type="text"
                  required
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g. 200L First Semester Mock"
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                  Academic Level
                </label>
                <select
                  value={examLevel}
                  disabled={isEditingLockedExam}
                  onChange={(e) => handleExamLevelChange(e.target.value as AcademicLevel)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-medium disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-[#0B1F3A]"
                >
                  {ACADEMIC_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={examActive}
                    onChange={(e) => setExamActive(e.target.checked)}
                    className="accent-[#0B1F3A] w-4 h-4"
                  />
                  <span>Visible to {examLevel} students</span>
                </label>
              </div>
            </div>

            {/* Sitting exam toggle switch */}
            <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A]">Sitting exam</p>
                  <p className="text-xs text-[#334155] mt-0.5">
                    {isSitting
                      ? 'ON — One sitting: all ticked courses are written together in a single full-screen supervised session with tab-leave detection and auto-submit on violation limit.'
                      : 'OFF — Flexible: each ticked course is a separate exam with its own start window and duration. Students take courses in any order.'}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isSitting}
                  aria-label="Sitting exam"
                  disabled={isEditingLockedExam}
                  onClick={() => setIsSitting((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isSitting ? 'bg-[#0B1F3A]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      isSitting ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {!isSitting && (
                <div className="pt-3 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-[#0B1F3A]">Monitor tab switching</p>
                    <p className="text-[11px] text-[#334155]">
                      {monitorTabSwitching
                        ? 'ON — Full-screen lock and leave detection are active. Violations are logged for admins; leave Max Violations blank to log only without auto-submit.'
                        : 'OFF — Students are not put in full-screen or flagged for switching tabs.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={monitorTabSwitching}
                    aria-label="Monitor tab switching"
                    onClick={() => setMonitorTabSwitching((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                      monitorTabSwitching ? 'bg-[#0B1F3A]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        monitorTabSwitching ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {/* Timing fields */}
            {isSitting ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Total Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={totalDuration}
                    onChange={(e) => setTotalDuration(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Max Leave Violations
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={maxViolationsInput}
                    onChange={(e) => setMaxViolationsInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <p className="text-[11px] text-[#334155] mt-1">Default 3 — auto-submits at limit</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Start Time (Window Opens)
                  </label>
                  <input
                    type="datetime-local"
                    value={examStart}
                    onChange={(e) => setExamStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    End Time (Window Closes)
                  </label>
                  <input
                    type="datetime-local"
                    value={examEnd}
                    onChange={(e) => setExamEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div className="md:col-span-2 lg:col-span-4">
                  <label className="inline-flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCourseTimers}
                      onChange={(e) => setUseCourseTimers(e.target.checked)}
                      className="accent-[#0B1F3A] w-4 h-4 mt-0.5"
                    />
                    <span className="text-xs text-[#0B1F3A]">
                      <strong>Enable individual timer for each course (optional)</strong>
                      <span className="block text-[#334155]">
                        Each ticked course gets its own minute limit below inside the single sitting.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            ) : (
              monitorTabSwitching && (
                <div className="max-w-xs">
                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                    Max Violations for Auto-Submit (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={maxViolationsInput}
                    onChange={(e) => setMaxViolationsInput(e.target.value)}
                    placeholder="Blank = log only (no auto-submit)"
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <p className="text-[11px] text-[#334155] mt-1">
                    Leave empty to only log violations without auto-submitting.
                  </p>
                </div>
              )
            )}

            {/* Included courses checklist */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A]">
                  {examLevel} Courses Included ({selectedCourseIds.length} selected)
                </h4>
              </div>

              {coursesForExamLevel.length === 0 ? (
                <p className="text-xs text-[#334155] p-4 rounded-lg bg-white border border-[#E2E8F0]">
                  No courses exist for {examLevel} yet. Add courses in the Course Bank section below
                  first.
                </p>
              ) : (
                <div className="space-y-2">
                  {coursesForExamLevel.map((course) => {
                    const checked = selectedCourseIds.includes(course.id);
                    const timing = courseTimings[course.id] || {
                      duration_minutes: String(course.duration_minutes || 30),
                      start_at: '',
                      end_at: '',
                    };
                    return (
                      <div
                        key={course.id}
                        className={`p-3.5 rounded-lg border transition-colors ${
                          checked
                            ? 'bg-white border-[#0B1F3A]/40'
                            : 'bg-white/60 border-[#E2E8F0]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCourseInExam(course)}
                              className="accent-[#0B1F3A] w-4 h-4"
                            />
                            <span className="text-sm font-semibold text-[#0B1F3A]">
                              <span className="font-mono">{course.code}</span> – {course.name}
                            </span>
                            <span className="text-[11px] text-[#334155]">
                              ({questionCounts[course.id] || 0} Qs)
                            </span>
                          </label>

                          {checked && isSitting && useCourseTimers && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-[#334155]">Course mins:</span>
                              <input
                                type="number"
                                min={1}
                                value={timing.duration_minutes}
                                onChange={(e) =>
                                  setCourseTimings((prev) => ({
                                    ...prev,
                                    [course.id]: { ...timing, duration_minutes: e.target.value },
                                  }))
                                }
                                className="w-20 px-2 py-1 rounded border border-[#E2E8F0] text-xs font-mono text-[#0B1F3A]"
                              />
                            </div>
                          )}
                        </div>

                        {checked && !isSitting && (
                          <div className="mt-3 pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                                Duration (mins)
                              </label>
                              <input
                                type="number"
                                min={1}
                                required
                                value={timing.duration_minutes}
                                onChange={(e) =>
                                  setCourseTimings((prev) => ({
                                    ...prev,
                                    [course.id]: { ...timing, duration_minutes: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-xs font-mono text-[#0B1F3A]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                                Start Window (optional)
                              </label>
                              <input
                                type="datetime-local"
                                value={timing.start_at}
                                onChange={(e) =>
                                  setCourseTimings((prev) => ({
                                    ...prev,
                                    [course.id]: { ...timing, start_at: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-xs text-[#0B1F3A]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#334155] mb-1">
                                End Window (optional)
                              </label>
                              <input
                                type="datetime-local"
                                value={timing.end_at}
                                onChange={(e) =>
                                  setCourseTimings((prev) => ({
                                    ...prev,
                                    [course.id]: { ...timing, end_at: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-xs text-[#0B1F3A]"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setShowExamForm(false);
                  setEditingExamId(null);
                }}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExam}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                <span>{savingExam ? 'Saving...' : editingExamId ? 'Update Exam' : 'Save Exam'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Existing Exams List */}
        {exams.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-sm text-[#334155]">
            No exams created yet. Click <strong>Create New Exam</strong> above to configure an exam
            for any level.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {exams.map((exam) => {
              const linked = examCourses
                .filter((ec) => ec.exam_id === exam.id)
                .map((ec) => courses.find((c) => c.id === ec.course_id))
                .filter((c): c is Course => Boolean(c));
              const hasStarted = Boolean(examStartedMap[exam.id]);

              return (
                <div
                  key={exam.id}
                  className="p-5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#0B1F3A] border-b-2 border-[#C9A227]">
                          {exam.level}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            exam.is_sitting
                              ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                              : 'bg-white text-[#0B1F3A] border-[#0B1F3A]/40'
                          }`}
                        >
                          {exam.is_sitting ? 'Sitting' : 'Flexible'}
                        </span>
                        {!exam.is_active && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                            Hidden
                          </span>
                        )}
                        {hasStarted && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Mode locked</span>
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-[#0B1F3A]">{exam.title}</h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditExamForm(exam)}
                        className="p-1.5 rounded border border-[#0B1F3A]/30 bg-white text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
                        title="Edit exam"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#C9A227]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteExamTarget(exam)}
                        className="p-1.5 rounded border border-red-300 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Delete exam"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#334155]">
                    <strong>Courses ({linked.length}):</strong>{' '}
                    {linked.length > 0 ? linked.map((c) => c.code).join(', ') : 'None selected'}
                  </p>

                  <div className="text-xs text-[#334155] space-y-1">
                    {exam.is_sitting ? (
                      <>
                        <p>
                          Total duration: <strong className="font-mono text-[#0B1F3A]">{exam.total_duration_minutes} min</strong> · Max violations:{' '}
                          <strong className="font-mono text-[#0B1F3A]">{exam.max_violations ?? 3}</strong>
                        </p>
                        <p>
                          Window: {formatDateTime(exam.start_at)} – {formatDateTime(exam.end_at)}
                        </p>
                      </>
                    ) : (
                      <p>
                        Tab monitoring:{' '}
                        <strong className="text-[#0B1F3A]">
                          {exam.monitor_tab_switching ? 'On' : 'Off'}
                        </strong>
                        {exam.monitor_tab_switching && (
                          <span>
                            {' '}
                            ·{' '}
                            {exam.max_violations
                              ? `Auto-submit at ${exam.max_violations} violations`
                              : 'Log only (no auto-submit)'}
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleExamActive(exam)}
                      className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
                    >
                      {exam.is_active ? 'Hide from students' : 'Publish to students'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditExamForm(exam)}
                      className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
                    >
                      Configure courses & timing
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION B: UNLIMITED COURSE BANK */}
      <section className="space-y-5 pt-6 border-t border-[#E2E8F0]">
        <div>
          <h2 className="text-lg font-bold text-[#0B1F3A]">
            Course Bank ({courses.length} Courses)
          </h2>
          <p className="text-xs text-[#334155]">
            Add, rename, edit, or delete courses for any level. Editing a course keeps all of its
            saved questions intact.
          </p>
        </div>

        {/* Add New Course Form */}
        <form
          onSubmit={handleAddCourse}
          className="p-5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Level</label>
            <select
              value={newLevel}
              onChange={(e) => setNewLevel(e.target.value as AcademicLevel)}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-medium focus:outline-none focus:border-[#0B1F3A]"
            >
              {ACADEMIC_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Course Code</label>
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="e.g. BCH 201"
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Course Title</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. General Biochemistry I"
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Default Mins</label>
            <input
              type="number"
              min={1}
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={addingCourse}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
              <span>{addingCourse ? 'Adding...' : 'Add Course'}</span>
            </button>
          </div>
          <div className="md:col-span-12">
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional short description..."
              className="w-full px-3 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] placeholder-[#64748B] text-xs focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
        </form>

        {/* Level Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', ...ACADEMIC_LEVELS].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setCourseLevelFilter(lvl)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                courseLevelFilter === lvl
                  ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                  : 'bg-[#F5F7FA] border border-[#E2E8F0] text-[#334155] hover:text-[#0B1F3A]'
              }`}
            >
              {lvl === 'ALL' ? `All (${courses.length})` : `${lvl} (${courses.filter((c) => c.level === lvl).length})`}
            </button>
          ))}
        </div>

        {/* Editable Course Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCourses.map((course) => {
            const draft = courseDrafts[course.id];
            if (!draft) return null;
            return (
              <div
                key={course.id}
                className="p-5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0B1F3A]/40 transition-colors space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#0B1F3A] border-b-2 border-[#C9A227]">
                      {course.level}
                    </span>
                    <span className="text-xs text-[#334155]">
                      {questionCounts[course.id] || 0} questions
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteCourseTarget(course)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-300 text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#334155] mb-1">
                      Level
                    </label>
                    <select
                      value={draft.level}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, level: e.target.value as AcademicLevel },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-[#F5F7FA] text-[#0B1F3A] text-xs font-medium"
                    >
                      {ACADEMIC_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#334155] mb-1">
                      Code
                    </label>
                    <input
                      type="text"
                      value={draft.code}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, code: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-[#0B1F3A] text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-medium text-[#334155] mb-1">
                      Course Title
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-[#0B1F3A] text-xs"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) =>
                    setCourseDrafts((prev) => ({
                      ...prev,
                      [course.id]: { ...draft, description: e.target.value },
                    }))
                  }
                  placeholder="Course description"
                  className="w-full px-2.5 py-1.5 rounded border border-[#E2E8F0] text-[#334155] text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#334155]">Default mins:</span>
                    <input
                      type="number"
                      min={1}
                      value={draft.duration_minutes}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, duration_minutes: e.target.value },
                        }))
                      }
                      className="w-16 px-2 py-1 rounded border border-[#E2E8F0] text-[#0B1F3A] text-xs font-mono"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingCourseId === course.id}
                    onClick={() => handleSaveCourse(course.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                    <span>{savingCourseId === course.id ? 'Saving...' : 'Save Course'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Delete Exam Confirmation Modal */}
      {deleteExamTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#0B1F3A]">Delete Exam?</h3>
            <p className="text-sm text-[#334155]">
              Are you sure you want to delete <strong>{deleteExamTarget.title}</strong> (
              {deleteExamTarget.level})? This will remove linked attempts and sessions for this
              exam.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteExamTarget(null)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteExam}
                className="px-4 py-2 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                Delete Exam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Course Confirmation Modal */}
      {deleteCourseTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#0B1F3A]">Delete Course?</h3>
            <p className="text-sm text-[#334155]">
              Deleting <strong>{deleteCourseTarget.code} – {deleteCourseTarget.name}</strong> (
              {deleteCourseTarget.level}) will also permanently delete all{' '}
              <strong>{questionCounts[deleteCourseTarget.id] || 0}</strong> questions saved under
              it.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteCourseTarget(null)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteCourse}
                className="px-4 py-2 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                Delete Course
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
