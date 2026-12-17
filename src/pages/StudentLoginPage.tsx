import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, LogIn } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

const GMAIL_REGEX = /^[a-z0-9._%+-]+@gmail\.com$/i;

export function StudentLoginPage() {
  const { role, configured, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetSending, setResetSending] = useState(false);

  if (role === 'student') return <Navigate to="/student/dashboard" replace />;
  if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!configured || !supabase) {
      setError('Sign-in service is currently unavailable. Please try again later.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!GMAIL_REGEX.test(cleanEmail)) {
      setError('Please sign in with your registered @gmail.com address.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (signInErr) {
        setError(signInErr.message);
        setSubmitting(false);
        return;
      }

      const detectedRole = await refreshProfile();
      if (detectedRole === 'student') {
        navigate('/student/dashboard', { replace: true });
      } else if (detectedRole === 'admin') {
        await supabase.auth.signOut();
        setError('This account is an administrator account. Please sign in on the Admin Login page.');
      } else {
        await supabase.auth.signOut();
        setError('No student profile was found for this account. Please sign up first.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetStatus(null);

    if (!configured || !supabase) {
      setError('Password reset service is currently unavailable. Please try again later.');
      return;
    }

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!GMAIL_REGEX.test(cleanEmail)) {
      setError('Enter a valid @gmail.com address.');
      return;
    }

    setResetSending(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetErr) {
        setError(resetErr.message);
      } else {
        setResetStatus(`Password reset link sent to ${cleanEmail}. Check your inbox and spam folder.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link.');
    } finally {
      setResetSending(false);
    }
  };

  return (
    <BrandShell>
      <div className="max-w-md mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#0B1F3A] text-[#C9A227]">
              {forgotMode ? <KeyRound className="w-5 h-5" aria-hidden="true" /> : <LogIn className="w-5 h-5" aria-hidden="true" />}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0B1F3A]">
                {forgotMode ? 'Reset Student Password' : 'Student Login'}
              </h1>
              <p className="text-xs text-[#334155] mt-0.5">
                {forgotMode
                  ? 'Receive a password recovery link via Gmail'
                  : 'Sign in to your TEEKAY EDUCATIONAL CONSULT candidate account'}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 p-3.5 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {resetStatus && (
            <div
              role="status"
              className="mt-6 p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{resetStatus}</span>
            </div>
          )}

          {!forgotMode ? (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                  Gmail Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="candidate@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-sm font-medium text-[#0B1F3A]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setResetEmail(email);
                      setError(null);
                      setResetStatus(null);
                    }}
                    className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#334155] hover:text-[#0B1F3A]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                  Registered Gmail Address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="candidate@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <button
                type="submit"
                disabled={resetSending}
                className="w-full py-3 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {resetSending ? 'Sending Link...' : 'Send Password Reset Email'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError(null);
                  setResetStatus(null);
                }}
                className="w-full py-2.5 px-4 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors cursor-pointer"
              >
                Back to Student Login
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-[#334155]">
            New candidate?{' '}
            <Link to="/student/signup" className="text-[#0B1F3A] font-semibold hover:underline">
              Create student account
            </Link>
          </p>
        </div>
      </div>
    </BrandShell>
  );
}
