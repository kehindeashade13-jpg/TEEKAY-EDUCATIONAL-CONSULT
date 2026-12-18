import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { parseQuestionsFromFile, parseQuestionsFromText } from '../../lib/questionParser';
import { ACADEMIC_LEVELS, type AcademicLevel, type Course, type OptionKey, type ParsedQuestionDraft, type Question } from '../../types/cbt';

const CUSTOM_COURSE_OPTION = '__CUSTOM_COURSE__';

interface QuestionsTabProps {
  courses: Course[];
  onRefresh: () => Promise<void>;
}

type InputMode = 'single' | 'bulk' | 'file';

export function QuestionsTab({ courses, onRefresh }: QuestionsTabProps) {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');
  const [isCustomCourseMode, setIsCustomCourseMode] = useState(false);
  const [customCourseLevel, setCustomCourseLevel] = useState<AcademicLevel>(
    courses[0]?.level || '100L'
  );
  const [customCourseCode, setCustomCourseCode] = useState('');
  const [customCourseTitle, setCustomCourseTitle] = useState('');
  const [customCourseDuration, setCustomCourseDuration] = useState('30');
  const [savingCustomCourse, setSavingCustomCourse] = useState(false);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<InputMode>('single');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<OptionKey>('A');

  const [bulkText, setBulkText] = useState('');
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [previewDrafts, setPreviewDrafts] = useState<ParsedQuestionDraft[] | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);

  useEffect(() => {
    if (!isCustomCourseMode && courses.length > 0) {
      const exists = courses.some((c) => c.id === selectedCourseId);
      if (!exists) {
        setSelectedCourseId(courses[0].id);
      }
    }
  }, [courses, selectedCourseId, isCustomCourseMode]);

  const coursesByLevel = ACADEMIC_LEVELS.map((lvl) => ({
    level: lvl,
    items: courses
      .filter((c) => c.level === lvl)
      .sort((a, b) => a.code.localeCompare(b.code)),
  })).filter((g) => g.items.length > 0);

  const fetchQuestions = useCallback(async (courseId: string) => {
    if (!supabase || !courseId || courseId === CUSTOM_COURSE_OPTION) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('questions')
      .select('*')
      .eq('course_id', courseId)
      .order('created_at', { ascending: true });
    setLoading(false);
    if (!error && data) {
      setQuestions(data as Question[]);
    }
  }, []);

  useEffect(() => {
    if (!isCustomCourseMode && selectedCourseId) {
      fetchQuestions(selectedCourseId);
    }
  }, [selectedCourseId, isCustomCourseMode, fetchQuestions]);

  const resetSingleForm = () => {
    setEditingId(null);
    setQText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectOpt('A');
  };

  const handleCourseDropdownChange = (value: string) => {
    setPreviewDrafts(null);
    resetSingleForm();
    setFeedback(null);

    if (value === CUSTOM_COURSE_OPTION) {
      const current = courses.find((c) => c.id === selectedCourseId);
      setIsCustomCourseMode(true);
      setCustomCourseLevel(current?.level || '100L');
      setCustomCourseCode('');
      setCustomCourseTitle('');
      setCustomCourseDuration('30');
    } else {
      setIsCustomCourseMode(false);
      setSelectedCourseId(value);
    }
  };

  const handleSaveCustomCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const code = customCourseCode.trim().toUpperCase();
    const name = customCourseTitle.trim();
    const duration = Math.max(1, Math.floor(Number(customCourseDuration) || 30));
    if (!code || !name) {
      setFeedback({ type: 'err', text: 'Please enter both a Course code and a Course title.' });
      return;
    }

    const dup = courses.find(
      (c) => c.level === customCourseLevel && c.code.trim().toUpperCase() === code
    );
    if (dup) {
      setSelectedCourseId(dup.id);
      setIsCustomCourseMode(false);
      setFeedback({
        type: 'ok',
        text: `${code} already exists under ${customCourseLevel} and has been selected.`,
      });
      return;
    }

    setSavingCustomCourse(true);
    const { data, error } = await supabase
      .from('courses')
      .insert({
        level: customCourseLevel,
        code,
        name,
        description: `${customCourseLevel} examination course`,
        duration_minutes: duration,
        course_number: 0,
        is_active: true,
      })
      .select('id')
      .single();

    setSavingCustomCourse(false);
    if (error || !data) {
      setFeedback({ type: 'err', text: error?.message || 'Could not add the new course.' });
      return;
    }

    await onRefresh();
    setSelectedCourseId(data.id);
    setIsCustomCourseMode(false);
    setCustomCourseCode('');
    setCustomCourseTitle('');
    setFeedback({
      type: 'ok',
      text: `Added ${code} – ${name} (${customCourseLevel}). You can now add questions to it or include it in an exam.`,
    });
  };

  const handlePreviewSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!qText.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) {
      setFeedback({ type: 'err', text: 'Please fill in the question and all four options A–D.' });
      return;
    }
    setParseWarnings([]);
    setPreviewDrafts([
      {
        tempId: editingId || 'new-single',
        question_text: qText.trim(),
        option_a: optA.trim(),
        option_b: optB.trim(),
        option_c: optC.trim(),
        option_d: optD.trim(),
        correct_option: correctOpt,
      },
    ]);
  };

  const handleParseBulk = () => {
    setFeedback(null);
    const res = parseQuestionsFromText(bulkText);
    setParseWarnings(res.warnings);
    if (res.questions.length === 0) {
      setFeedback({
        type: 'err',
        text: 'No complete questions detected. Follow the format: Question, A) .. D) .. Answer: A',
      });
      return;
    }
    setPreviewDrafts(res.questions);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const res = await parseQuestionsFromFile(file);
    setParseWarnings(res.warnings);
    if (res.questions.length === 0) {
      setFeedback({
        type: 'err',
        text: res.warnings[0] || 'Could not extract valid questions from the uploaded file.',
      });
      return;
    }
    setPreviewDrafts(res.questions);
    e.target.value = '';
  };

  const handleCommitPreview = async () => {
    if (!supabase || !previewDrafts || previewDrafts.length === 0 || !selectedCourseId) return;
    setSaving(true);
    setFeedback(null);

    if (editingId && previewDrafts.length === 1) {
      const item = previewDrafts[0];
      const { error } = await supabase
        .from('questions')
        .update({
          question_text: item.question_text,
          option_a: item.option_a,
          option_b: item.option_b,
          option_c: item.option_c,
          option_d: item.option_d,
          correct_option: item.correct_option,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingId);

      setSaving(false);
      if (error) {
        setFeedback({ type: 'err', text: error.message });
      } else {
        setPreviewDrafts(null);
        resetSingleForm();
        setFeedback({ type: 'ok', text: 'Question updated successfully.' });
        await fetchQuestions(selectedCourseId);
      }
      return;
    }

    const rows = previewDrafts.map((q) => ({
      course_id: selectedCourseId,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_option: q.correct_option,
    }));

    const { error } = await supabase.from('questions').insert(rows);
    setSaving(false);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setPreviewDrafts(null);
      resetSingleForm();
      setBulkText('');
      setFeedback({ type: 'ok', text: `${rows.length} question(s) added to the course.` });
      await fetchQuestions(selectedCourseId);
    }
  };

  const startEditQuestion = (q: Question) => {
    setMode('single');
    setEditingId(q.id);
    setQText(q.question_text);
    setOptA(q.option_a);
    setOptB(q.option_b);
    setOptC(q.option_c);
    setOptD(q.option_d);
    setCorrectOpt(q.correct_option);
    setPreviewDrafts(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDeleteQuestion = async () => {
    if (!supabase || !deleteTarget) return;
    const { error } = await supabase.from('questions').delete().eq('id', deleteTarget.id);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setFeedback({ type: 'ok', text: 'Question deleted.' });
      await fetchQuestions(selectedCourseId);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-8">
      {/* Course selector */}
      <div className="p-5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1F3A]">Select Course</h2>
            <p className="text-xs text-[#334155]">
              Courses are grouped by academic level, or add a different course right from here.
            </p>
          </div>
          <select
            aria-label="Select Course"
            value={isCustomCourseMode ? CUSTOM_COURSE_OPTION : selectedCourseId}
            onChange={(e) => handleCourseDropdownChange(e.target.value)}
            className="px-3.5 py-2.5 rounded-md bg-white border border-[#0B1F3A]/40 text-[#0B1F3A] font-medium text-sm focus:outline-none focus:border-[#0B1F3A]"
          >
            {coursesByLevel.map((group) => (
              <optgroup key={group.level} label={group.level}>
                {group.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} – {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={CUSTOM_COURSE_OPTION}>Type a different course…</option>
          </select>
        </div>

        {/* Custom Course Entry when "Type a different course…" is selected */}
        {isCustomCourseMode && (
          <form
            onSubmit={handleSaveCustomCourse}
            className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-2">
              <label htmlFor="custom-course-level" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                Level
              </label>
              <select
                id="custom-course-level"
                value={customCourseLevel}
                onChange={(e) => setCustomCourseLevel(e.target.value as AcademicLevel)}
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
              >
                {ACADEMIC_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="custom-course-code" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                Course Code
              </label>
              <input
                id="custom-course-code"
                type="text"
                required
                value={customCourseCode}
                onChange={(e) => setCustomCourseCode(e.target.value)}
                placeholder="e.g. GST 101"
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="custom-course-title" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                Course Title
              </label>
              <input
                id="custom-course-title"
                type="text"
                required
                value={customCourseTitle}
                onChange={(e) => setCustomCourseTitle(e.target.value)}
                placeholder="e.g. Use of English"
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="custom-course-duration" className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                Duration (mins)
              </label>
              <input
                id="custom-course-duration"
                type="number"
                min={1}
                value={customCourseDuration}
                onChange={(e) => setCustomCourseDuration(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                disabled={savingCustomCourse}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                <span>{savingCustomCourse ? 'Adding...' : 'Add Course'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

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
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Input Mode Selector & Creator */}
      <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setPreviewDrafts(null);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'single'
                  ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                  : 'text-[#334155] hover:text-[#0B1F3A]'
              }`}
            >
              {editingId ? 'Edit Question' : 'Single Question'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bulk');
                setEditingId(null);
                setPreviewDrafts(null);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'bulk'
                  ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                  : 'text-[#334155] hover:text-[#0B1F3A]'
              }`}
            >
              Paste in Bulk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('file');
                setEditingId(null);
                setPreviewDrafts(null);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'file'
                  ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                  : 'text-[#334155] hover:text-[#0B1F3A]'
              }`}
            >
              Upload File (CSV/Excel/Word/TXT)
            </button>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetSingleForm}
              className="text-xs text-[#0B1F3A] hover:underline font-semibold cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* Mode 1: Single */}
        {mode === 'single' && (
          <form onSubmit={handlePreviewSingle} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">Question Text</label>
              <textarea
                rows={3}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Enter the examination question..."
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['A', 'B', 'C', 'D'] as OptionKey[]).map((letter) => {
                const val =
                  letter === 'A' ? optA : letter === 'B' ? optB : letter === 'C' ? optC : optD;
                const setter =
                  letter === 'A'
                    ? setOptA
                    : letter === 'B'
                      ? setOptB
                      : letter === 'C'
                        ? setOptC
                        : setOptD;
                return (
                  <div key={letter}>
                    <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                      Option {letter}
                    </label>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => setter(e.target.value)}
                      placeholder={`Enter option ${letter}`}
                      className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-[#0B1F3A]">Correct Answer:</label>
                <select
                  value={correctOpt}
                  onChange={(e) => setCorrectOpt(e.target.value as OptionKey)}
                  className="px-3 py-2 rounded-md bg-white border border-[#0B1F3A]/40 text-[#0B1F3A] font-semibold text-sm focus:outline-none focus:border-[#0B1F3A]"
                >
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                <span>{editingId ? 'Preview Changes' : 'Preview Before Saving'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Mode 2: Bulk Paste */}
        {mode === 'bulk' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#334155] space-y-1">
              <p className="text-[#0B1F3A] font-semibold">Supported Bulk Format:</p>
              <pre className="font-mono text-[#334155] whitespace-pre-wrap">
{`1. What is the powerhouse of the cell?
A) Nucleus
B) Mitochondrion
C) Ribosome
D) Golgi apparatus
Answer: B`}
              </pre>
            </div>

            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Paste multiple questions here..."
              className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParseBulk}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                <span>Parse & Preview Questions</span>
              </button>
            </div>
          </div>
        )}

        {/* Mode 3: File Upload */}
        {mode === 'file' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#334155] space-y-1">
              <p className="text-[#0B1F3A] font-semibold flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                <span>Accepted Formats: .CSV, .XLSX, .XLS, .DOCX, .TXT</span>
              </p>
              <p>
                Spreadsheets (CSV/Excel): 6 columns — Question, Option A, Option B, Option C, Option D, Correct Answer (A–D).
              </p>
              <p>Word (.docx) & Text (.txt): Same numbered block format as Bulk Paste.</p>
            </div>

            <label className="flex flex-col items-center justify-center p-8 rounded-lg border border-dashed border-[#0B1F3A]/40 bg-white hover:bg-[#F5F7FA] cursor-pointer transition-colors">
              <Upload className="w-7 h-7 text-[#C9A227] mb-2" aria-hidden="true" />
              <span className="text-sm font-semibold text-[#0B1F3A]">Click to upload question file</span>
              <span className="text-xs text-[#334155] mt-1">.csv, .xlsx, .xls, .docx, or .txt</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,.docx,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        )}

        {/* Preview Stage */}
        {previewDrafts && previewDrafts.length > 0 && (
          <div className="pt-6 border-t border-[#E2E8F0] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Preview Before Saving ({previewDrafts.length}{' '}
                  {previewDrafts.length === 1 ? 'Question' : 'Questions'})
                </h3>
                <p className="text-xs text-[#334155]">
                  Review each item carefully before committing to the course question bank.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewDrafts(null)}
                  className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold hover:bg-[#F5F7FA] cursor-pointer"
                >
                  Discard Preview
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCommitPreview}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                  <span>{saving ? 'Saving...' : 'Confirm & Save to Course'}</span>
                </button>
              </div>
            </div>

            {parseWarnings.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1">
                {parseWarnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            )}

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {previewDrafts.map((item, idx) => (
                <div
                  key={item.tempId}
                  className="p-4 rounded-lg bg-white border border-[#E2E8F0] space-y-2"
                >
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm font-medium text-[#0B1F3A]">
                      <span className="text-[#0B1F3A] font-mono font-bold mr-2 border-b-2 border-[#C9A227]">
                        #{idx + 1}
                      </span>
                      {item.question_text}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDrafts((prev) =>
                          prev ? prev.filter((x) => x.tempId !== item.tempId) : null
                        )
                      }
                      className="text-xs font-medium text-red-700 hover:underline shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {(['A', 'B', 'C', 'D'] as OptionKey[]).map((k) => {
                      const txt =
                        k === 'A'
                          ? item.option_a
                          : k === 'B'
                            ? item.option_b
                            : k === 'C'
                              ? item.option_c
                              : item.option_d;
                      const isCorrect = item.correct_option === k;
                      return (
                        <div
                          key={k}
                          className={`px-2.5 py-1.5 rounded border ${
                            isCorrect
                              ? 'border-[#0B1F3A] border-l-4 border-l-[#C9A227] bg-white text-[#0B1F3A] font-semibold'
                              : 'border-[#E2E8F0] bg-[#F5F7FA] text-[#334155]'
                          }`}
                        >
                          {k}. {txt} {isCorrect ? '(Correct)' : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Saved Questions List */}
      <div className="p-6 rounded-xl bg-white border border-[#E2E8F0] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B1F3A]">
            Saved Questions ({questions.length})
          </h3>
        </div>

        {loading ? (
          <p className="text-sm text-[#334155] py-6">Loading questions...</p>
        ) : questions.length === 0 ? (
          <p className="text-sm text-[#334155] py-6">
            No questions saved for this course yet. Use the form above to add or import questions.
          </p>
        ) : (
          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm font-medium text-[#0B1F3A]">
                    <span className="text-[#0B1F3A] font-mono font-bold mr-2 border-b-2 border-[#C9A227]">
                      Q{idx + 1}.
                    </span>
                    {q.question_text}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditQuestion(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#0B1F3A] bg-white text-xs text-[#0B1F3A] font-semibold hover:bg-[#F5F7FA] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-300 bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(['A', 'B', 'C', 'D'] as OptionKey[]).map((k) => {
                    const txt =
                      k === 'A'
                        ? q.option_a
                        : k === 'B'
                          ? q.option_b
                          : k === 'C'
                            ? q.option_c
                            : q.option_d;
                    const isCorrect = q.correct_option === k;
                    return (
                      <div
                        key={k}
                        className={`px-3 py-1.5 rounded border ${
                          isCorrect
                            ? 'border-[#0B1F3A] border-l-4 border-l-[#C9A227] bg-white text-[#0B1F3A] font-semibold'
                            : 'border-[#E2E8F0] bg-white text-[#334155]'
                        }`}
                      >
                        {k}) {txt}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#0B1F3A]">Delete Question?</h3>
            <p className="text-sm text-[#334155]">
              This will permanently remove the question from the course bank.
            </p>
            <p className="text-xs text-[#334155] bg-[#F5F7FA] p-3 rounded border border-[#E2E8F0]">
              {deleteTarget.question_text}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteQuestion}
                className="px-4 py-2 rounded-md bg-red-600 text-white font-semibold text-xs hover:bg-red-700 cursor-pointer"
              >
                Delete Question
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
