import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, getSupabaseClient, clearSupabaseAuthStorage } from '../lib/supabase';
import { supabaseService } from '../services/supabaseService';

export interface StudentProfile {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  registeredAt: string;
  role: 'student' | 'cr_admin';
  course?: string;
  semester?: string | number;
  college?: string;
}

interface AuthContextType {
  user: StudentProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  loginStudent: (studentIdOrName: string, passwordInput: string) => Promise<{ success: boolean; error?: string }>;
  registerStudent: (input: {
    studentId: string;
    fullName: string;
    registrationCode: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ success: boolean; error?: string }>;
  resetPassword: (input: {
    studentId: string;
    registrationCode: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (show: boolean) => void;
  authMode: 'login' | 'register' | 'forgot_password';
  setAuthMode: (mode: 'login' | 'register' | 'forgot_password') => void;
  updateProfile?: (data: Partial<StudentProfile>) => void;
  unlockAdmin: (password: string) => Promise<{ success: boolean; message?: string }>;
  lockAdmin: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<StudentProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot_password'>('login');
  const [isAdminOverride, setIsAdminOverride] = useState<boolean>(false);
  const [isAdminLocked, setIsAdminLocked] = useState<boolean>(false);

  const mapAuthUserToProfile = (authUser: any): StudentProfile => {
    const isAdminRole = authUser.app_metadata?.role === 'admin' || authUser.app_metadata?.role === 'cr';
    return {
      id: authUser.id,
      studentId: authUser.user_metadata?.student_id || (isAdminRole ? 'admin' : authUser.email?.split('@')[0] || 'student'),
      fullName: authUser.user_metadata?.full_name || (isAdminRole ? 'CR Admin' : 'Student'),
      email: authUser.email || '',
      registeredAt: authUser.created_at || new Date().toISOString(),
      role: isAdminRole ? 'cr_admin' : 'student',
      course: authUser.user_metadata?.course,
      semester: authUser.user_metadata?.semester,
      college: authUser.user_metadata?.college
    };
  };

  // Restore / sync active Supabase Auth session exclusively (no localStorage auth)
  useEffect(() => {
    // Purge legacy localStorage auth & custom Supabase config keys
    try {
      localStorage.removeItem('mscit_current_student');
      localStorage.removeItem('studysync_is_admin');
      localStorage.removeItem('mscit_authorized_roster');
      localStorage.removeItem('mscit_registered_students');
      localStorage.removeItem('mscit_admin_password');
      localStorage.removeItem('custom_supabase_url');
      localStorage.removeItem('custom_supabase_key');
    } catch {}

    const client = getSupabaseClient();
    if (!client) {
      setUser(null);
      setIsAdminOverride(false);
      setShowAuthModal(true);
      setIsLoading(false);
      return;
    }
    let mounted = true;
    let unsubscribeAuth: (() => void) | undefined;

    const restoreSession = async () => {
      try {
        await supabaseService.verifyConnection();
        const activeClient = getSupabaseClient() || client;
        const { data } = await activeClient.auth.getSession();
        if (!mounted) return;
        const authUser = data?.session?.user;
        if (authUser) {
          // Verify that the cached JWT user still exists in Supabase auth.users
          const { data: userCheck, error: userErr } = await activeClient.auth.getUser();
          if (!mounted) return;
          if (userErr || !userCheck?.user) {
            try { await activeClient.auth.signOut({ scope: 'local' }); } catch {}
            clearSupabaseAuthStorage();
            setUser(null);
            setIsAdminOverride(false);
            setShowAuthModal(true);
          } else {
            const restored = mapAuthUserToProfile(userCheck.user);
            setUser(restored);
            if (restored.role === 'cr_admin') {
              setIsAdminOverride(true);
              setIsAdminLocked(false);
            }
            setShowAuthModal(false);
          }
        } else {
          setUser(null);
          setIsAdminOverride(false);
          setShowAuthModal(true);
        }

        const { data: authListener } = activeClient.auth.onAuthStateChange((_event, session) => {
          if (!mounted) return;
          if (session?.user) {
            const profile = mapAuthUserToProfile(session.user);
            setUser(profile);
            if (profile.role === 'cr_admin') {
              setIsAdminOverride(true);
              setIsAdminLocked(false);
            }
            setShowAuthModal(false);
          } else {
            setUser(null);
            setIsAdminOverride(false);
            setIsAdminLocked(false);
            setShowAuthModal(true);
          }
        });
        unsubscribeAuth = () => authListener?.subscription?.unsubscribe();
      } catch {
        if (mounted) {
          setUser(null);
          setShowAuthModal(true);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    restoreSession();

    return () => {
      mounted = false;
      unsubscribeAuth?.();
    };
  }, []);

  const isAdmin = (user?.role === 'cr_admin' && !isAdminLocked) || isAdminOverride;

  const unlockAdmin = async (password: string): Promise<{ success: boolean; message?: string }> => {
    const cleanPass = (password || '').trim();
    if (!cleanPass) {
      return { success: false, message: 'Admin password is required.' };
    }

    if (!isSupabaseConfigured()) {
      return { success: false, message: 'Supabase authentication is not configured.' };
    }

    const adminRes = await supabaseService.loginWithSupabase('admin', cleanPass);
    if (adminRes.success && adminRes.user) {
      setUser(adminRes.user);
      setIsAdminOverride(true);
      setIsAdminLocked(false);
      return { success: true };
    }
    return { success: false, message: adminRes.error || 'Invalid admin credentials.' };
  };

  const lockAdmin = () => {
    setIsAdminOverride(false);
    setIsAdminLocked(true);
  };

  const loginStudent = async (studentIdOrName: string, passwordInput: string): Promise<{ success: boolean; error?: string }> => {
    const cleanInput = studentIdOrName.trim();
    if (!cleanInput || !passwordInput) {
      return { success: false, error: 'Student ID / Name and password are required.' };
    }

    if (!isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication is not configured.' };
    }

    const isCloudLive = await supabaseService.verifyConnection();
    if (!isCloudLive) {
      return { success: false, error: supabaseService.getLastConnectionError() || 'Unable to connect to Supabase database.' };
    }

    const cloudRes = await supabaseService.loginWithSupabase(cleanInput, passwordInput);
    if (cloudRes.success && cloudRes.user) {
      setUser(cloudRes.user);
      if (cloudRes.user.role === 'cr_admin') {
        setIsAdminOverride(true);
        setIsAdminLocked(false);
      }
      setShowAuthModal(false);
      return { success: true };
    }
    return { success: false, error: cloudRes.error || 'Invalid Student ID / Name or password.' };
  };

  const registerStudent = async (input: {
    studentId: string;
    fullName: string;
    registrationCode: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!input.studentId.trim() || !input.fullName.trim() || !input.password) {
      return { success: false, error: 'All fields are required.' };
    }
    if (input.password !== input.confirmPassword) {
      return { success: false, error: 'Passwords do not match.' };
    }
    if (input.password.length < 4) {
      return { success: false, error: 'Password must be at least 4 characters long.' };
    }
    if (input.registrationCode.trim() !== 'MSCIT2026') {
      return { success: false, error: 'Invalid Registration Code. Default batch code is MSCIT2026.' };
    }

    if (!isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication is not configured.' };
    }

    const isCloudLive = await supabaseService.verifyConnection();
    if (!isCloudLive) {
      return { success: false, error: supabaseService.getLastConnectionError() || 'Unable to connect to Supabase database.' };
    }

    const cloudRes = await supabaseService.registerWithSupabase({
      studentId: input.studentId.trim(),
      fullName: input.fullName.trim(),
      password: input.password,
      registrationCode: input.registrationCode.trim()
    });
    if (cloudRes.success && cloudRes.user) {
      setUser(cloudRes.user);
      setShowAuthModal(false);
      return { success: true };
    }
    return { success: false, error: cloudRes.error || 'Registration failed.' };
  };

  const resetPassword = async (input: {
    studentId: string;
    registrationCode: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const cleanInput = input.studentId.trim();
    if (!cleanInput || !input.newPassword) {
      return { success: false, error: 'Student ID / Name and new password are required.' };
    }
    if (input.newPassword !== input.confirmPassword) {
      return { success: false, error: 'Passwords do not match.' };
    }
    if (input.newPassword.length < 4) {
      return { success: false, error: 'New password must be at least 4 characters long.' };
    }
    if (input.registrationCode.trim() !== 'MSCIT2026') {
      return { success: false, error: 'Invalid Registration Code. Default batch code is MSCIT2026.' };
    }

    if (!isSupabaseConfigured()) {
      return { success: false, error: 'Supabase authentication is not configured.' };
    }

    const isCloudLive = await supabaseService.verifyConnection();
    if (!isCloudLive) {
      return { success: false, error: supabaseService.getLastConnectionError() || 'Unable to connect to Supabase database.' };
    }
    const cloudReset = await supabaseService.resetPasswordWithSupabase({
      identifier: cleanInput,
      registrationCode: input.registrationCode.trim(),
      newPassword: input.newPassword
    });
    if (cloudReset.success) {
      return { success: true };
    }
    return { success: false, error: cloudReset.error || 'Password reset failed.' };
  };

  const updateProfile = (data: Partial<StudentProfile>) => {
    if (!user) return;
    const updated = { ...user, ...data };
    setUser(updated);
    const client = getSupabaseClient();
    if (client) {
      client.auth.updateUser({
        data: {
          full_name: updated.fullName,
          course: updated.course,
          semester: updated.semester,
          college: updated.college
        }
      }).catch(() => {});
    }
  };

  const logout = async () => {
    setIsAdminOverride(false);
    setIsAdminLocked(false);
    const client = getSupabaseClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch {}
    }
    setUser(null);
    setShowAuthModal(true);
  };

  const value = useMemo(() => ({
    user,
    isAuthenticated: !!user,
    isLoading,
    isAdmin,
    loginStudent,
    registerStudent,
    resetPassword,
    logout,
    showAuthModal,
    setShowAuthModal,
    authMode,
    setAuthMode,
    updateProfile,
    unlockAdmin,
    lockAdmin
  }), [user, isLoading, isAdmin, showAuthModal, authMode]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
