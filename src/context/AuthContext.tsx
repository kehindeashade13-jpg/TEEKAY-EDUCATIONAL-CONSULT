import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AdminProfile, StudentProfile, UserRole } from '../types/cbt';

interface AuthContextValue {
  loading: boolean;
  configured: boolean;
  session: Session | null;
  role: UserRole;
  adminProfile: AdminProfile | null;
  studentProfile: StudentProfile | null;
  refreshProfile: () => Promise<UserRole>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('none');
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);

  const loadRoleProfile = useCallback(async (activeSession: Session | null): Promise<UserRole> => {
    if (!supabase || !activeSession) {
      setRole('none');
      setAdminProfile(null);
      setStudentProfile(null);
      return 'none';
    }

    const { data, error } = await supabase.rpc('get_my_profile');
    if (error || !data) {
      setRole('none');
      setAdminProfile(null);
      setStudentProfile(null);
      return 'none';
    }

    if (data.role === 'admin' && data.admin) {
      setRole('admin');
      setAdminProfile(data.admin as AdminProfile);
      setStudentProfile(null);
      return 'admin';
    }

    if (data.role === 'student' && data.student) {
      setRole('student');
      setStudentProfile(data.student as StudentProfile);
      setAdminProfile(null);
      return 'student';
    }

    setRole('none');
    setAdminProfile(null);
    setStudentProfile(null);
    return 'none';
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserRole> => {
    if (!supabase) return 'none';
    const { data } = await supabase.auth.getSession();
    setSession(data.session ?? null);
    return loadRoleProfile(data.session ?? null);
  }, [loadRoleProfile]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      await loadRoleProfile(data.session ?? null);
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      loadRoleProfile(nextSession).finally(() => {
        if (mounted) setLoading(false);
      });
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadRoleProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setRole('none');
    setAdminProfile(null);
    setStudentProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        configured: isSupabaseConfigured,
        session,
        role,
        adminProfile,
        studentProfile,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
