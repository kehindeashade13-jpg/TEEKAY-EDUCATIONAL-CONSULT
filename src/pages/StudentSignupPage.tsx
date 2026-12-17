import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { ACADEMIC_LEVELS, type AcademicLevel } from '../types/cbt';

const GMAIL_REGEX = /^[a-z0-9._%+-]+@gmail\.com$/i;

export function StudentSignupPage() {
  const { role, configured, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [level, setLevel] = useState<AcademicLevel>('100L');
  const [matricNumber, setMatricNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  if (role === 'student') return <Navigate to="/student/dashboard" replace />;
  if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmationMessage(null);

    if (!configured || !supabase) {
      setError('Registration service is currently unavailable. Please try again later.');
      return;
    }

    const cleanName = fullName.trim();
    const cleanMatric = matricNumber.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setError('Full name is required.');
      return;
    }
    if (!cleanMatric) {
      setError('Matric number is required.');
      return;
    }
    if (!GMAIL_REGEX.test(cleanEmail)) {
      setError('Only valid @gmail.com email addresses are accepted.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: avail, error: availErr } = await supabase.rpc('check_student_registration_available', {
        p_email: cleanEmail,
        p_matric: cleanMatric,
      });

      if (availErr) {
        throw new Error(availErr.message || 'Unable to verify registration details.');
      }

      if (avail?.email_exists) {
        setError('This Gmail address is already registered. Please sign in or reset your password.');
        setSubmitting(false);
        return;
      }
      if (avail?.matric_exists) {
        setError('This matric number is already registered. Each matric number can only be registered once.');
        setSubmitting(false);
        return;
      }

      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/student/login`,
          data: {
            role: 'student',
            full_name: cleanName,
            level,
            matric_number: cleanMatric,
          },
        },
      });

      if (signUpErr) {
        const msg = signUpErr.message.toLowerCase();
        if (msg.includes('already registered') || msg.includes('already exists')) {
          setError('This Gmail address is already registered.');
        } else if (msg.includes('matric')) {
          setError('This matric number is already registered.');
        } else {
          setError(signUpErr.message);
        }
        setSubmitting(false);
        return;
      }

      if (signUpData.session) {
        await refreshProfile();
        navigate('/student/dashboard', { replace: true });
      } else {
        setConfirmationMessage(
          `Account created for ${cleanName} (${cleanMatric}). Please check ${cleanEmail} for a verification link if email confirmation is enabled, then sign in.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BrandShell>
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="p-6 sm:p-8 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#0B1F3A] text-[#C9A227]">
              <UserPlus className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0B1F3A]">Student Sign Up</h1>
              <p className="text-xs text-[#334155] mt-0.5">
                Register your candidate profile for TEEKAY EDUCATIONAL CONSULT CBT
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

          {confirmationMessage && (
            <div
              role="status"
              className="mt-6 p-4 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{confirmationMessage}</span>
              </div>
              <Link
                to="/student/login"
                className="inline-block px-4 py-2 rounded-md bg-[#0B1F3A] text-white font-semibold text-xs hover:bg-[#143159]"
              >
                Proceed to Student Login
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="signup-fullname" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                Full Name
              </label>
              <input
                id="signup-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Adebayo Oluwaseun"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="signup-level" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                  Level
                </label>
                <select
                  id="signup-level"
                  required
                  value={level}
                  onChange={(e) => setLevel(e.target.value as AcademicLevel)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] text-sm focus:outline-none focus:border-[#0B1F3A]"
                >
                  {ACADEMIC_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="signup-matric" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                  Matric Number
                </label>
                <input
                  id="signup-matric"
                  type="text"
                  required
                  value={matricNumber}
                  onChange={(e) => setMatricNumber(e.target.value)}
                  placeholder="e.g. TK/2026/0142"
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm font-mono focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                Gmail Address
              </label>
              <input
                id="signup-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="candidate@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
              <p className="mt-1 text-xs text-[#334155]">Only valid @gmail.com addresses are permitted.</p>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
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

            <div>
              <label htmlFor="signup-confirm" className="block text-sm font-medium text-[#0B1F3A] mb-1.5">
                Confirm Password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#E2E8F0] text-[#0B1F3A] placeholder-[#64748B] text-sm focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 py-3 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Student Account...' : 'Create Student Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#334155]">
            Already registered?{' '}
            <Link to="/student/login" className="text-[#0B1F3A] font-semibold hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </BrandShell>
  );
}
