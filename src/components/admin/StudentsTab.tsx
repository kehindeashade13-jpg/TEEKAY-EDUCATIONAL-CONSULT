import { useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, KeyRound, Mail, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { ACADEMIC_LEVELS, type AcademicLevel, type StudentProfile } from '../../types/cbt';

interface StudentsTabProps {
  students: StudentProfile[];
  onRefresh: () => Promise<void>;
}

export function StudentsTab({ students, onRefresh }: StudentsTabProps) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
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

      {/* Search & Level Filter */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-stretch sm:items-center p-4 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, matric number, or Gmail..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-md bg-white border border-slate-300 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:border-[#0A2342]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200 overflow-x-auto">
          {['ALL', ...ACADEMIC_LEVELS].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                levelFilter === lvl ? 'bg-[#0A2342] text-white' : 'text-slate-600 hover:text-[#0A2342]'
              }`}
            >
              {lvl === 'ALL' ? 'All Levels' : lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Students Table */}
      <div className="rounded-xl bg-white border border-[#0A2342]/15 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#0A2342]/15 text-xs font-semibold text-[#0A2342] bg-[#F4F7FB]">
                <th className="py-3.5 px-4">Full Name</th>
                <th className="py-3.5 px-4">Level</th>
                <th className="py-3.5 px-4">Matric Number</th>
                <th className="py-3.5 px-4">Gmail Address</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No registered students match your search or level filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F4F7FB]/60">
                    <td className="py-3 px-4 font-medium text-slate-900">{s.full_name}</td>
                    <td className="py-3 px-4 text-slate-700 font-mono tabular-nums">{s.level}</td>
                    <td className="py-3 px-4 text-[#0A2342] font-semibold font-mono tabular-nums">
                      {s.matric_number}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{s.email}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-700 hover:border-[#0A2342] hover:text-[#0A2342] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(s);
                            setNewPassword('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#0A2342]/40 text-xs text-[#0A2342] font-medium hover:bg-[#F4F7FB] cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reset Password</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-300 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="max-w-md w-full p-6 rounded-xl bg-white border border-[#0A2342]/30 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold text-[#0A2342]">Edit Student Profile</h3>
            <div>
              <label className="block text-xs text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-[#0A2342]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-700 mb-1">Level</label>
                <select
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value as AcademicLevel)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-[#0A2342]"
                >
                  {ACADEMIC_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-700 mb-1">Matric Number</label>
                <input
                  type="text"
                  required
                  value={editMatric}
                  onChange={(e) => setEditMatric(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-slate-900 text-sm font-mono focus:outline-none focus:border-[#0A2342]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditStudent(null)}
                className="px-4 py-2 rounded-md border border-[#0A2342] text-xs font-semibold text-[#0A2342] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-md bg-[#0A2342] text-white font-semibold text-xs hover:bg-[#133563] disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-[#0A2342]/30 shadow-xl space-y-5">
            <div>
              <h3 className="text-lg font-bold text-[#0A2342]">Reset Student Password</h3>
              <p className="text-xs text-slate-600 mt-1">
                {resetTarget.full_name} ({resetTarget.matric_number}) · {resetTarget.email}
              </p>
            </div>

            <form onSubmit={handleDirectPasswordReset} className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Set New Password Directly (min. 8 characters)
              </label>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-[#0A2342]"
              />
              <button
                type="submit"
                disabled={resetting}
                className="w-full py-2.5 rounded-md bg-[#0A2342] text-white font-semibold text-xs hover:bg-[#133563] disabled:opacity-50 cursor-pointer"
              >
                {resetting ? 'Updating...' : 'Apply New Password'}
              </button>
            </form>

            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <p className="text-xs text-slate-600">Or send a password recovery email to their Gmail:</p>
              <button
                type="button"
                disabled={resetting}
                onClick={handleSendResetEmail}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md border border-[#0A2342] text-[#0A2342] text-xs font-semibold hover:bg-[#F4F7FB] cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send Reset Email to {resetTarget.email}</span>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-md border border-slate-300 text-xs text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-white border border-red-300 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-red-700">Delete Student Account?</h3>
            <p className="text-sm text-slate-700">
              This will permanently remove{' '}
              <span className="font-semibold text-[#0A2342]">{deleteTarget.full_name}</span> (
              {deleteTarget.matric_number}) and all their exam submissions and results.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md border border-[#0A2342] text-xs font-semibold text-[#0A2342] cursor-pointer"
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
