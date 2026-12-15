import { Link } from 'react-router-dom';
import { ArrowRight, Award, BookOpenCheck, Clock, ShieldCheck } from 'lucide-react';
import { BrandShell } from '../components/BrandShell';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { role } = useAuth();

  return (
    <BrandShell>
      {/* Hero Section */}
      <section className="border-b border-[#0A2342]/15 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 text-center">
          <p className="text-xs font-semibold tracking-widest text-[#0A2342] uppercase">
            Computer-Based Examination Portal
          </p>
          <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-[#0A2342] leading-[1.12] [text-wrap:balance]">
            Precision Academic Testing Built for Integrity
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Welcome to the official examination platform of{' '}
            <span className="text-[#0A2342] font-semibold">TEEKAY EDUCATION CONSULT</span>.
            Registered candidates complete four timed, randomized assessments with automatic
            progress protection and verified administrative result release.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {role === 'student' ? (
              <Link
                to="/student/dashboard"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0A2342] text-white font-semibold text-sm hover:bg-[#133563] transition-colors whitespace-nowrap"
              >
                <span>Go to Student Dashboard</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : role === 'admin' ? (
              <Link
                to="/admin/dashboard"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0A2342] text-white font-semibold text-sm hover:bg-[#133563] transition-colors whitespace-nowrap"
              >
                <span>Open Admin Console</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/student/signup"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#0A2342] text-white font-semibold text-sm hover:bg-[#133563] transition-colors whitespace-nowrap"
                >
                  <span>Student Sign Up</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/student/login"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md border border-[#0A2342] text-[#0A2342] font-semibold text-sm hover:bg-[#F4F7FB] transition-colors whitespace-nowrap"
                >
                  <span>Student Login</span>
                </Link>
              </>
            )}
          </div>

          <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <span>100L – 500L Candidates</span>
            <span aria-hidden="true">·</span>
            <span>4 Core Courses</span>
            <span aria-hidden="true">·</span>
            <span>Server-Enforced Timing</span>
            <span aria-hidden="true">·</span>
            <Link to="/admin/login" className="text-[#0A2342] font-semibold hover:underline">
              Administrator Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* Assessment Protocol Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0A2342] tracking-tight">
            Examination Standards & Candidate Workflow
          </h2>
          <p className="mt-3 text-slate-600 text-sm sm:text-base">
            Designed to deliver seamless online testing while protecting question integrity and grading fairness.
          </p>
        </div>

        <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15">
            <BookOpenCheck className="w-6 h-6 text-[#0A2342]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0A2342]">
              01. Candidate Registration
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Sign up once with your full name, academic level (100L–500L), unique matriculation number, and Gmail address.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15">
            <Clock className="w-6 h-6 text-[#0A2342]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0A2342]">
              02. Live Auto-Save & Timing
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Responses auto-save continuously across refreshes, backed by a server-verified countdown and automatic submission at zero.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15">
            <ShieldCheck className="w-6 h-6 text-[#0A2342]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0A2342]">
              03. Protected Assessment
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Question and option orders are randomized per student, with copy/paste blocking, tab-switch alerts, and server-side grading.
            </p>
          </div>

          <div className="p-6 rounded-xl bg-[#F4F7FB] border border-[#0A2342]/15">
            <Award className="w-6 h-6 text-[#0A2342]" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-[#0A2342]">
              04. Controlled Result Release
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Scores remain sealed in the database until published by the administrator, then appear across all 4 courses on your Results page.
            </p>
          </div>
        </div>
      </section>
    </BrandShell>
  );
}
