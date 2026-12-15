import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Shield } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export function AdminLoginPage() {
  const { role, configured, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (role === 'student') return <Navigate to="/student/dashboard" replace />;

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!configured || !supabase) {
      setError('Authentication service is currently unavailable. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInErr) {
        setError(signInErr.message);
        setSubmitting(false);
        return;
      }

      const detectedRole = await refreshProfile();
      if (detectedRole === 'admin') {
        navigate('/admin/dashboard', { replace: true });
      } else {
        await supabase.auth.signOut();
        setError('Access denied. This account does not have administrator privileges.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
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
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0A2342]">Admin Login</h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Authorized examination administrators only
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 p-3.5 rounded-lg bg-red-50 border border-red-300 text-red-800 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium text-[#0A2342] mb-1.5">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@teekayconsult.com"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-[#0A2342]"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium text-[#0A2342] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-md bg-white border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-[#0A2342]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0A2342]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-md bg-[#0A2342] text-white font-semibold text-sm hover:bg-[#133563] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Verifying Admin...' : 'Sign In to Admin Console'}
            </button>
          </form>

          <p className="mt-6 text-xs text-slate-600 leading-relaxed border-t border-slate-200 pt-4">
            Administrator accounts cannot be created through the student sign-up page.
          </p>
        </div>
      </div>
    </BrandShell>
  );
}
