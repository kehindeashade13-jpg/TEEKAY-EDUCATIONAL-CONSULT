import { useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, KeyRound, Mail, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  ACADEMIC_LEVELS,
  type AcademicLevel,
  type Course,
  type ExamAttempt,
  type StudentProfile,
} from '../../types/cbt';

interface StudentsTabProps {
  students: StudentProfile[];
  courses?: Course[];
  attempts?: ExamAttempt[];
  onRefresh: () => Promise<void>;
}

export function StudentsTab({ students, courses = [], attempts = [], onRefresh }: StudentsTabProps) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editStudent, setEditStudent] = useState<StudentProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editLevel, setEditLevel] = useState<AcademicLevel>('100L');
  const [editMatric, setEditMatric] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [resetTarget, setResetTarget] = useState<StudentProfile | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StudentProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const courseOptions = courses
    .filter((c) => levelFilter === 'ALL' || c.level === levelFilter)
    .sort((a, b) => (a.level === b.level ? a.code.localeCompare(b.code) : a.level.localeCompare(b.level)));

  const filtered = students.filter((s) => {
    const matchesLevel = levelFilter === 'ALL' || s.level === levelFilter;
    let matchesCourse = true;
    if (courseFilter !== 'ALL') {
      const selectedCourse = courses.find((c) => c.id === courseFilter);
      const hasAttempt = attempts.some(
        (a) => a.student_id === s.id && a.course_id === courseFilter
      );
      matchesCourse = Boolean(hasAttempt || (selectedCourse && s.level === selectedCourse.level));
    }
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.matric_number.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q);
    return matchesLevel && matchesCourse && matchesSearch;
  });

  const openEdit = (s: StudentProfile) => {
    setEditStudent(s);
    setEditName(s.full_name);
    setEditLevel(s.level);
    setEditMatric(s.matric_number);
    setFeedback(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !editStudent) return;
    setSavingEdit(true);
    setFeedback(null);

    const { error } = await supabase
      .from('students')
      .update({
        full_name: editName.trim(),
        level: editLevel,
        matric_number: editMatric.trim().toUpperCase(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', editStudent.id);

    setSavingEdit(false);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setEditStudent(null);
      setFeedback({ type: 'ok', text: 'Student details updated.' });
      await onRefresh();
    }
  };

  const handleDirectPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !session?.access_token) return;
    if (newPassword.length < 8) {
      setFeedback({ type: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }

    setResetting(true);
    setFeedback(null);
    try {
      const resp = await fetch(`/api/admin/students/${resetTarget.user_id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ newPassword }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setFeedback({ type: 'err', text: json.error || 'Failed to update password.' });
      } else {
        setResetTarget(null);
        setNewPassword('');
        setFeedback({ type: 'ok', text: `Password updated for ${resetTarget.full_name}.` });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while updating password.' });
    } finally {
      setResetting(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!supabase || !resetTarget) return;
    setResetting(true);
    setFeedback(null);
    const { error } = await supabase.auth.resetPasswordForEmail(resetTarget.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetting(false);
    if (error) {
      setFeedback({ type: 'err', text: error.message });
    } else {
      setResetTarget(null);
      setNewPassword('');
      setFeedback({ type: 'ok', text: `Password reset email sent to ${resetTarget.email}.` });
    }
  };

  const handleDeleteStudent = async () => {
    if (!supabase || !deleteTarget) return;
    setDeleting(true);
    setFeedback(null);

    try {
      if (session?.access_token) {
        const resp = await fetch(`/api/admin/students/${deleteTarget.user_id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (resp.ok) {
          setDeleteTarget(null);
          setDeleting(false);
          setFeedback({ type: 'ok', text: `${deleteTarget.full_name} has been deleted.` });
          await onRefresh();
          return;
        }
      }

      const { error } = await supabase.from('students').delete().eq('id', deleteTarget.id);
      if (error) {
        setFeedback({ type: 'err', text: error.message });
      } else {
        setFeedback({ type: 'ok', text: `Student record for ${deleteTarget.full_name} removed.` });
        await onRefresh();
      }
    } finally {
      setDeleteTarget(null);
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Search, Level & Course Filter */}
      <div className="flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center p-4 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#C9A227] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by full name, matric number, or Gmail..."
              className="w-full pl-10 pr-3.5 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm placeholder-[#64748B] focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>

          {courses.length > 0 && (
            <select
              aria-label="Filter students by course"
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
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[#E2E8F0] overflow-x-auto">
          {['ALL', ...ACADEMIC_LEVELS].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                setLevelFilter(lvl);
                setCourseFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                levelFilter === lvl
                  ? 'bg-[#0B1F3A] text-white border-b-2 border-[#C9A227]'
                  : 'text-[#334155] hover:text-[#0B1F3A]'
              }`}
            >
              {lvl === 'ALL' ? 'All Levels' : lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Students Table */}
      <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#0B1F3A] bg-[#F5F7FA]">
                <th className="py-3.5 px-4">Full Name</th>
                <th className="py-3.5 px-4">Level</th>
                <th className="py-3.5 px-4">Matric Number</th>
                <th className="py-3.5 px-4">Gmail Address</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#334155]">
                    No registered students match your search or level filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F7FA]/70">
                    <td className="py-3 px-4 font-semibold text-[#0B1F3A]">{s.full_name}</td>
                    <td className="py-3 px-4 text-[#334155] font-mono tabular-nums">{s.level}</td>
                    <td className="py-3 px-4 text-[#0B1F3A] font-semibold font-mono tabular-nums">
                      {s.matric_number}
                    </td>
                    <td className="py-3 px-4 text-[#334155]">{s.email}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(s);
                            setNewPassword('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#0B1F3A] text-xs text-[#0B1F3A] font-semibold hover:bg-[#F5F7FA] cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                          <span>Reset Password</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-red-300 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Student Modal */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold text-[#0B1F3A]">Edit Student Profile</h3>
            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Level</label>
                <select
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value as AcademicLevel)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                >
                  {ACADEMIC_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">Matric Number</label>
                <input
                  type="text"
                  required
                  value={editMatric}
                  onChange={(e) => setEditMatric(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditStudent(null)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#E2E8F0] shadow-xl space-y-5">
            <div>
              <h3 className="text-lg font-bold text-[#0B1F3A]">Reset Student Password</h3>
              <p className="text-xs text-[#334155] mt-1">
                {resetTarget.full_name} ({resetTarget.matric_number}) · {resetTarget.email}
              </p>
            </div>

            <form onSubmit={handleDirectPasswordReset} className="space-y-3">
              <label className="block text-xs font-semibold text-[#0B1F3A]">
                Set New Password Directly (min. 8 characters)
              </label>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full px-3 py-2 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
              <button
                type="submit"
                disabled={resetting}
                className="w-full py-2.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159] disabled:opacity-50 cursor-pointer"
              >
                {resetting ? 'Updating...' : 'Apply New Password'}
              </button>
            </form>

            <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5">
              <p className="text-xs text-[#334155]">Or send a password recovery email to their Gmail:</p>
              <button
                type="button"
                disabled={resetting}
                onClick={handleSendResetEmail}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold hover:bg-[#F5F7FA] cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-[#C9A227]" aria-hidden="true" />
                <span>Send Reset Email to {resetTarget.email}</span>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-md bg-white border border-[#0B1F3A] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F5F7FA] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-red-300 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-red-700">Delete Student Account?</h3>
            <p className="text-sm text-[#334155]">
              This will permanently remove{' '}
              <span className="font-semibold text-[#0B1F3A]">{deleteTarget.full_name}</span> (
              {deleteTarget.matric_number}) and all their exam submissions and results.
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
                disabled={deleting}
                onClick={handleDeleteStudent}
                className="px-4 py-2 rounded-md bg-red-600 text-white font-semibold text-xs hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
