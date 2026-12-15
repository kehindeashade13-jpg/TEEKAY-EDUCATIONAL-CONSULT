import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BrandShell } from './BrandShell';

function FullPageLoader() {
  return (
    <BrandShell>
      <div className="max-w-7xl mx-auto px-6 py-24 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 rounded-full border-2 border-[#E2E8F0] border-t-[#0B1F3A] animate-spin" />
          <p className="text-sm font-medium text-[#334155]">Verifying credentials...</p>
        </div>
      </div>
    </BrandShell>
  );
}

export function RequireStudent({ children }: { children: React.ReactNode }) {
  const { loading, role } = useAuth();
  if (loading) return <FullPageLoader />;
  if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (role !== 'student') return <Navigate to="/student/login" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { loading, role } = useAuth();
  if (loading) return <FullPageLoader />;
  if (role === 'student') return <Navigate to="/student/dashboard" replace />;
  if (role !== 'admin') return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}
