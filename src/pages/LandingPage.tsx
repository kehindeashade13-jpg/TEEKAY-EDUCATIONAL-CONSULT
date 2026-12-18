import { Link } from 'react-router-dom';
import { ArrowRight, Award, BookOpenCheck, Clock, ShieldCheck } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { role } = useAuth();

  return (
    <BrandShell>
      {/* Hero Section */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 text-center">
          <p className="text-xs font-semibold tracking-widest text-[#0B1F3A] uppercase">
            Computer-Based Examination Portal
          </p>
          <div className="w-16 h-0.5 bg-[#C9A227] mx-auto mt-3" aria-hidden="true" />
          <h1 className="mt-5 text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1F3A] leading-[1.12] [text-wrap:balance]">
            Precision Academic Testing Built for Integrity
          </h1>
          <p className="mt-5 text-base sm:text-lg text-[#334155] leading-relaxed max-w-2xl mx-auto">
            Welcome to the official examination platform of{' '}
            <span className="text-[#0B1F3A] font-semibold">TEEKAY EDUCATIONAL CONSULT</span>.
            Registered candidates complete multiple timed, randomized courses across sitting or
            flexible exam modes with automatic progress protection and verified administrative
            result release.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {role === 'student' ? (
              <Link
                to="/student/dashboard"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] transition-colors whitespace-nowrap"
              >
                <span>Go to Student Dashboard</span>
                <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
              </Link>
            ) : role === 'admin' ? (
              <Link
                to="/admin/dashboard"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] transition-colors whitespace-nowrap"
              >
                <span>Open Admin Console</span>
                <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/student/signup"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0B1F3A] text-white font-semibold text-sm hover:bg-[#143159] transition-colors whitespace-nowrap"
                >
                  <span>Student Sign Up</span>
                  <ArrowRight className="w-4 h-4 text-[#C9A227]" aria-hidden="true" />
                </Link>
                <Link
                  to="/student/login"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-white border border-[#0B1F3A] text-[#0B1F3A] font-semibold text-sm hover:bg-[#F5F7FA] transition-colors whitespace-nowrap"
                >
                  <span>Student Login</span>
                </Link>
              </>
            )}
          </div>

          <div className="mt-10 pt-6 border-t border-[#E2E8F0] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#334155]">
            <span>100L – 500L Candidates</span>
            <span aria-hidden="true" className="text-[#C9A227]">·</span>
            <span>Multiple Timed Courses</span>
            <span aria-hidden="true" className="text-[#C9A227]">·</span>
            <span>Server-Enforced Timing</span>
            <span aria-hidden="true" className="text-[#C9A227]">·</span>
            <Link to="/admin/login" className="text-[#0B1F3A] font-semibold hover:underline">
              Administrator Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* Assessment Protocol Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 bg-white">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] tracking-tight">
            Examination Standards & Candidate Workflow
          </h2>
          <p className="mt-3 text-[#334155] text-sm sm:text-base">
            Designed to deliver seamless online testing while protecting question integrity and grading fairness.
          </p>
        </div>

        <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
            <BookOpenCheck className="w-6 h-6 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0B1F3A]">
              01. Candidate Registration
            </h3>
            <p className="mt-2 text-sm text-[#334155] leading-relaxed">
              Sign up once with your full name, academic level (100L–500L), unique matriculation number, and Gmail address.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
            <Clock className="w-6 h-6 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0B1F3A]">
              02. Live Auto-Save & Timing
            </h3>
            <p className="mt-2 text-sm text-[#334155] leading-relaxed">
              Responses auto-save continuously across refreshes, backed by a server-verified countdown and automatic submission at zero.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
            <ShieldCheck className="w-6 h-6 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0B1F3A]">
              03. Protected Assessment
            </h3>
            <p className="mt-2 text-sm text-[#334155] leading-relaxed">
              Question and option orders are randomized per student in full-screen mode, with copy/paste blocking, leave monitoring, and server-side grading.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
            <Award className="w-6 h-6 text-[#C9A227]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0B1F3A]">
              04. Controlled Result Release
            </h3>
            <p className="mt-2 text-sm text-[#334155] leading-relaxed">
              Scores remain sealed in the database until published by the administrator, then appear for every course in your exam on your Results page.
            </p>
          </div>
        </div>
      </section>
    </BrandShell>
  );
}
