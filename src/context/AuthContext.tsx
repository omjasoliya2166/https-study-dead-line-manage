import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured, getSupabaseClient } from '../lib/supabase';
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
  const supabaseConfigured = isSupabaseConfigured();

  const [user, setUser] = useState<StudentProfile | null>(() => {
    if (supabaseConfigured) return null;
    try {
      const stored = localStorage.getItem('mscit_current_student');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(supabaseConfigured);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(() => {
    if (supabaseConfigured) return false;
    return !localStorage.getItem('mscit_current_student');
  });
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot_password'>('login');
  const [isAdminOverride, setIsAdminOverride] = useState<boolean>(() => {
    if (supabaseConfigured) return false;
    try {
      return localStorage.getItem('studysync_is_admin') === 'true';
    } catch {
      return false;
    }
  });

  const mapAuthUserToProfile = (authUser: any): StudentProfile => {
    const isAdminRole = authUser.app_metadata?.role === 'admin' || authUser.app_metadata?.role === 'cr';
    return {
      id: authUser.id,
      studentId: authUser.user_metadata?.student_id || (isAdminRole ? 'admin' : authUser.email?.split('@')[0] || 'student'),
      fullName: authUser.user_metadata?.full_name || (isAdminRole ? 'CR Admin' : 'Student'),
      email: authUser.email || '',
      registeredAt: authUser.created_at || new Date().toISOString(),
      role: isAdminRole ? 'cr_admin' : 'student'
    };
  };

  // Restore / sync active Supabase Auth session exclusively when Supabase is configured
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setIsLoading(false);
      return;
    }
    let mounted = true;

    // Clear stale localStorage credentials so database session is always authoritative
    try {
      localStorage.removeItem('mscit_current_student');
      localStorage.removeItem('studysync_is_admin');
    } catch {}

    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const authUser = data?.session?.user;
      if (authUser) {
        const restored = mapAuthUserToProfile(authUser);
        setUser(restored);
        if (restored.role === 'cr_admin') {
          setIsAdminOverride(true);
        }
        setShowAuthModal(false);
      } else {
        setUser(null);
        setIsAdminOverride(false);
        setShowAuthModal(true);
      }
      setIsLoading(false);
    }).catch(() => {
      if (mounted) setIsLoading(false);
    });

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        const profile = mapAuthUserToProfile(session.user);
        setUser(profile);
        if (profile.role === 'cr_admin') {
          setIsAdminOverride(true);
        }
        setShowAuthModal(false);
      } else {
        setUser(null);
        setIsAdminOverride(false);
        setShowAuthModal(true);
      }
    });

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const isAdmin = user?.role === 'cr_admin' || isAdminOverride;

  const unlockAdmin = async (password: string): Promise<{ success: boolean; message?: string }> => {
    const cleanPass = (password || '').trim();
    if (!cleanPass) {
      return { success: false, message: 'Admin password is required.' };
    }

    if (isSupabaseConfigured()) {
      const adminRes = await supabaseService.loginWithSupabase('admin', cleanPass);
      if (adminRes.success && adminRes.user) {
        setUser(adminRes.user);
        setIsAdminOverride(true);
        return { success: true };
      }
      return { success: false, message: adminRes.error || 'Invalid admin credentials.' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'admin', password: cleanPass })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          localStorage.setItem('studysync_is_admin', 'true');
          setIsAdminOverride(true);
          return { success: true };
        }
      }
      const errData = await res.json().catch(() => null);
      if (errData?.error) {
        return { success: false, message: errData.error };
      }
    } catch {
      return { success: false, message: 'Database unreachable.' };
    }

    return { success: false, message: 'Invalid admin credentials.' };
  };

  const lockAdmin = () => {
    localStorage.removeItem('studysync_is_admin');
    setIsAdminOverride(false);
  };

  const loginStudent = async (studentIdOrName: string, passwordInput: string): Promise<{ success: boolean; error?: string }> => {
    const cleanInput = studentIdOrName.trim();
    if (!cleanInput || !passwordInput) {
      return { success: false, error: 'Student ID / Name and password are required.' };
    }

    // 1. Prioritize Cloud Supabase Database — strictly no local storage fallback when Supabase is configured
    if (isSupabaseConfigured()) {
      const isCloudLive = await supabaseService.verifyConnection();
      if (!isCloudLive) {
        return { success: false, error: 'Cannot reach Supabase database. Please check your internet or Supabase connection settings.' };
      }

      const cloudRes = await supabaseService.loginWithSupabase(cleanInput, passwordInput);
      if (cloudRes.success && cloudRes.user) {
        setUser(cloudRes.user);
        if (cloudRes.user.role === 'cr_admin') {
          setIsAdminOverride(true);
        }
        setShowAuthModal(false);
        return { success: true };
      }
      return { success: false, error: cloudRes.error || 'Invalid Student ID / Name or password.' };
    }

    // 2. Central API fallback (disk-backed database.json)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanInput, password: passwordInput })
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setUser(data.user);
        localStorage.setItem('mscit_current_student', JSON.stringify(data.user));
        if (data.user.role === 'cr_admin') {
          localStorage.setItem('studysync_is_admin', 'true');
        }
        setShowAuthModal(false);
        return { success: true };
      }
      if (data.error) {
        return { success: false, error: data.error };
      }
    } catch {
      return { success: false, error: 'Database server unreachable. Please check connection.' };
    }

    return { success: false, error: 'Invalid login credentials. Please check your Student ID / Name and password.' };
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

    // 1. Register exclusively in Supabase Database when configured
    if (isSupabaseConfigured()) {
      const isCloudLive = await supabaseService.verifyConnection();
      if (!isCloudLive) {
        return { success: false, error: 'Cannot reach Supabase database. Please check your internet or Supabase connection settings.' };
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
    }

    // 2. Central API registration fallback
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: input.studentId.trim(),
          fullName: input.fullName.trim(),
          registrationCode: input.registrationCode.trim(),
          password: input.password
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setUser(data.user);
        localStorage.setItem('mscit_current_student', JSON.stringify(data.user));
        setShowAuthModal(false);
        return { success: true };
      }
      return { success: false, error: data.error || 'Registration failed.' };
    } catch {
      return { success: false, error: 'Could not connect to database for registration.' };
    }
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

    if (isSupabaseConfigured()) {
      const isCloudLive = await supabaseService.verifyConnection();
      if (!isCloudLive) {
        return { success: false, error: 'Cannot reach Supabase database. Please check your internet connection.' };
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
    }

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: cleanInput,
          registrationCode: input.registrationCode.trim(),
          newPassword: input.newPassword
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, error: data.error || 'Password reset failed.' };
    } catch {
      return { success: false, error: 'Could not connect to database for password reset.' };
    }
  };

  const updateProfile = (data: Partial<StudentProfile>) => {
    if (!user) return;
    const updated = { ...user, ...data };
    setUser(updated);
    localStorage.setItem('mscit_current_student', JSON.stringify(updated));
  };

  const logout = async () => {
    localStorage.removeItem('mscit_current_student');
    localStorage.removeItem('studysync_is_admin');
    setIsAdminOverride(false);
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
