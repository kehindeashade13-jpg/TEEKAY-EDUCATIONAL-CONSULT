import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Course, ExamSettings } from '../../types/cbt';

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

interface CoursesTabProps {
  courses: Course[];
  settings: ExamSettings;
  onRefresh: () => Promise<void>;
}

export function CoursesTab({ courses, settings, onRefresh }: CoursesTabProps) {
  const [title, setTitle] = useState(settings.title);
  const [timingMode, setTimingMode] = useState<'per_course' | 'whole_exam'>(settings.timing_mode);
  const [wholeDuration, setWholeDuration] = useState(String(settings.whole_exam_duration_minutes));
  const [globalStart, setGlobalStart] = useState(toLocalDatetimeValue(settings.global_start_at));
  const [globalEnd, setGlobalEnd] = useState(toLocalDatetimeValue(settings.global_end_at));
  const [savingSettings, setSavingSettings] = useState(false);

  const buildDrafts = (list: Course[]) => {
    const map: Record<string, {
      code: string;
      name: string;
      description: string;
      duration_minutes: string;
      start_at: string;
      end_at: string;
      is_active: boolean;
    }> = {};
    for (const c of list) {
      map[c.id] = {
        code: c.code,
        name: c.name,
        description: c.description,
        duration_minutes: String(c.duration_minutes),
        start_at: toLocalDatetimeValue(c.start_at),
        end_at: toLocalDatetimeValue(c.end_at),
        is_active: c.is_active,
      };
    }
    return map;
  };

  const [courseDrafts, setCourseDrafts] = useState(() => buildDrafts(courses));

  useEffect(() => {
    setCourseDrafts(buildDrafts(courses));
  }, [courses]);

  const [savingCourseId, setSavingCourseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);
    const dur = Math.max(1, Number(wholeDuration) || 60);
    setSavingSettings(true);

    const { error } = await supabase
      .from('exam_settings')
      .update({
        title: title.trim() || 'TEEKAY CBT EXAMINATION',
        timing_mode: timingMode,
        whole_exam_duration_minutes: dur,
        global_start_at: fromLocalDatetimeValue(globalStart),
        global_end_at: fromLocalDatetimeValue(globalEnd),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    setSavingSettings(false);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({ type: 'ok', text: 'Exam timing configuration saved.' });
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
        code: draft.code.trim(),
        name: draft.name.trim(),
        description: draft.description.trim(),
        duration_minutes: Math.max(1, Number(draft.duration_minutes) || 30),
        start_at: fromLocalDatetimeValue(draft.start_at),
        end_at: fromLocalDatetimeValue(draft.end_at),
        is_active: draft.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', courseId);

    setSavingCourseId(null);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({ type: 'ok', text: `${draft.code} (${draft.name}) updated.` });
      await onRefresh();
    }
  };

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-lg border text-sm flex items-center gap-2.5 ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-300 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Global Exam Timing & Window Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-5"
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#C9A227]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-[#0B1F3A]">Exam Timing & Schedule Window</h2>
              <p className="text-xs text-[#334155]">
                Choose whether candidates are timed per course or across the entire 4-course exam.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
            <span>{savingSettings ? 'Saving...' : 'Save Timing Settings'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Examination Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Timing Mode</label>
            <select
              value={timingMode}
              onChange={(e) => setTimingMode(e.target.value as 'per_course' | 'whole_exam')}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
            >
              <option value="per_course">Per Course Duration</option>
              <option value="whole_exam">Whole Exam Duration</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
              Whole Exam Duration (mins)
            </label>
            <input
              type="number"
              min={1}
              value={wholeDuration}
              onChange={(e) => setWholeDuration(e.target.value)}
              disabled={timingMode !== 'whole_exam'}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono disabled:opacity-50 focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
              Global Start Window (optional)
            </label>
            <input
              type="datetime-local"
              value={globalStart}
              onChange={(e) => setGlobalStart(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
              Global End Window (optional)
            </label>
            <input
              type="datetime-local"
              value={globalEnd}
              onChange={(e) => setGlobalEnd(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
        </div>
      </form>

      {/* Exactly 4 Courses */}
      <div>
        <h2 className="text-lg font-bold text-[#0B1F3A] mb-4">Manage 4 Examination Courses</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {courses.map((course) => {
            const draft = courseDrafts[course.id];
            if (!draft) return null;
            return (
              <div
                key={course.id}
                className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] hover:border-[#0B1F3A]/40 transition-colors space-y-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#0B1F3A] border-b-2 border-[#C9A227] pb-0.5">
                    Course 0{course.course_number}
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.is_active}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, is_active: e.target.checked },
                        }))
                      }
                      className="accent-[#0B1F3A] w-4 h-4"
                    />
                    <span>Active for Students</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">Course Code</label>
                    <input
                      type="text"
                      value={draft.code}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, code: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#334155] mb-1">Course Name</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Description</label>
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) =>
                      setCourseDrafts((prev) => ({
                        ...prev,
                        [course.id]: { ...draft, description: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#334155] text-sm focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">Duration (mins)</label>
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
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">Course Start (opt.)</label>
                    <input
                      type="datetime-local"
                      value={draft.start_at}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, start_at: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#334155] text-xs focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">Course End (opt.)</label>
                    <input
                      type="datetime-local"
                      value={draft.end_at}
                      onChange={(e) =>
                        setCourseDrafts((prev) => ({
                          ...prev,
                          [course.id]: { ...draft, end_at: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#334155] text-xs focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={savingCourseId === course.id}
                    onClick={() => handleSaveCourse(course.id)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                    <span>{savingCourseId === course.id ? 'Saving...' : 'Save Course'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
