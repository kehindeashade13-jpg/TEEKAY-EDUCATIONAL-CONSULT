import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface BrandShellProps {
  children: React.ReactNode;
  hideFooter?: boolean;
  lockNavigation?: boolean;
}

export function BrandShell({ children, hideFooter = false, lockNavigation = false }: BrandShellProps) {
  const { role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    setMobileMenuOpen(false);
    navigate('/');
  };

  const navLinkClass = (path: string) => {
    const active = location.pathname === path;
    return `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 pb-1 ${
      active
        ? 'text-[#0B1F3A] font-semibold border-b-2 border-[#C9A227]'
        : 'text-[#334155] hover:text-[#0B1F3A]'
    }`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#334155]">
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title & Motto directly underneath */}
          <Link
            to={lockNavigation ? '#' : '/'}
            onClick={(e) => {
              if (lockNavigation) e.preventDefault();
            }}
            className="flex flex-col items-start shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] rounded"
          >
            <span className="text-base sm:text-lg lg:text-xl font-bold text-[#0B1F3A] whitespace-nowrap leading-tight">
              TEEKAY EDUCATIONAL CONSULT
            </span>
            <span className="font-script text-lg sm:text-xl text-[#0B1F3A] leading-snug mt-0.5 border-b-2 border-[#C9A227] pb-0.5">
              Impacting Lives
            </span>
          </Link>

          {/* Zone 2: Clean single-line navigation links */}
          {!lockNavigation && (
            <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
              <Link to="/" className={navLinkClass('/')}>
                Home
              </Link>
              {role === 'student' && (
                <>
                  <Link to="/student/dashboard" className={navLinkClass('/student/dashboard')}>
                    Dashboard
                  </Link>
                  <Link to="/results" className={navLinkClass('/results')}>
                    Results
                  </Link>
                </>
              )}
              {role === 'admin' && (
                <Link to="/admin/dashboard" className={navLinkClass('/admin/dashboard')}>
                  Admin Console
                </Link>
              )}
              {role === 'none' && (
                <>
                  <Link to="/student/login" className={navLinkClass('/student/login')}>
                    Student Login
                  </Link>
                  <Link to="/student/signup" className={navLinkClass('/student/signup')}>
                    Student Sign Up
                  </Link>
                  <Link to="/admin/login" className={navLinkClass('/admin/login')}>
                    Admin Portal
                  </Link>
                </>
              )}
            </nav>
          )}

          {/* Zone 3: Primary Action */}
          {!lockNavigation && (
            <div className="hidden md:flex items-center gap-3 shrink-0">
              {role === 'none' ? (
                <Link
                  to="/student/signup"
                  className="px-5 py-2.5 text-sm font-semibold rounded-md bg-[#0B1F3A] text-white hover:bg-[#143159] transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
                >
                  Register Candidate
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}

          {!lockNavigation && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2.5 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] hover:bg-[#F5F7FA]"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>

        {/* Mobile Drawer */}
        {!lockNavigation && mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E2E8F0] bg-[#F5F7FA] px-4 py-4 space-y-3">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
            >
              Home
            </Link>
            {role === 'student' && (
              <>
                <Link
                  to="/student/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
                >
                  Dashboard
                </Link>
                <Link
                  to="/results"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
                >
                  Results
                </Link>
              </>
            )}
            {role === 'admin' && (
              <Link
                to="/admin/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
              >
                Admin Console
              </Link>
            )}
            {role === 'none' && (
              <>
                <Link
                  to="/student/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
                >
                  Student Login
                </Link>
                <Link
                  to="/student/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
                >
                  Student Sign Up
                </Link>
                <Link
                  to="/admin/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-sm font-medium text-[#334155] hover:text-[#0B1F3A]"
                >
                  Admin Portal
                </Link>
              </>
            )}
            {role !== 'none' && (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full text-left py-2 text-sm font-semibold text-[#0B1F3A]"
              >
                Sign Out
              </button>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 bg-white">{children}</main>

      {!hideFooter && (
        <footer className="border-t border-[#E2E8F0] bg-[#F5F7FA]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex flex-col items-start">
              <p className="text-base font-bold text-[#0B1F3A]">
                TEEKAY EDUCATIONAL CONSULT
              </p>
              <p className="font-script text-2xl text-[#0B1F3A] mt-1 leading-snug border-b-2 border-[#C9A227] pb-0.5">
                Impacting Lives
              </p>
              <p className="text-xs text-[#334155] mt-3">
                © {new Date().getFullYear()} TEEKAY EDUCATIONAL CONSULT. All rights reserved.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm text-[#334155]">
              <Link to="/" className="hover:text-[#0B1F3A] font-medium transition-colors">
                Home
              </Link>
              <Link to="/student/login" className="hover:text-[#0B1F3A] font-medium transition-colors">
                Student Login
              </Link>
              <Link to="/student/signup" className="hover:text-[#0B1F3A] font-medium transition-colors">
                Student Sign Up
              </Link>
              <Link to="/admin/login" className="hover:text-[#0B1F3A] font-medium transition-colors">
                Admin Login
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
