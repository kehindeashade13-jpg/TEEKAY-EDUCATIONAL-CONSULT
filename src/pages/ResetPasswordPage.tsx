import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { supabase } from '../lib/supabase';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!supabase) {
      setError('Password update service is currently unavailable.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
      } else {
        setDone(true);
        setTimeout(() => navigate('/student/login', { replace: true }), 2000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BrandShell>
      <div className="max-w-md mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="p-6 sm:p-8 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#0A2342] text-white">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0A2342]">Set New Password</h1>
              <p className="text-xs text-slate-600 mt-0.5">Choose a new password for your account</p>
            </div>
          </div>

          {error && (
            <div role="alert" className="mt-6 p-3.5 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {done ? (
            <div role="status" className="mt-6 p-4 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Password updated successfully. Redirecting to login...</span>
              </div>
              <Link to="/student/login" className="inline-block text-[#0A2342] font-semibold hover:underline">
                Continue to Student Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleUpdate} className="mt-6 space-y-4">
              <div>
                <label htmlFor="new-pw" className="block text-sm font-medium text-[#0A2342] mb-1.5">
                  New Password (min. 8 characters)
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-[#0A2342]"
                />
              </div>
              <div>
                <label htmlFor="confirm-new-pw" className="block text-sm font-medium text-[#0A2342] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="confirm-new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-[#0A2342]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-md bg-[#0A2342] text-white font-semibold text-sm hover:bg-[#133563] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </BrandShell>
  );
}
