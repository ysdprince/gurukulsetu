import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { StudentUser } from '@gurukulsetu/shared';
import { apiFetch, setSessionReplacedHandler } from '../lib/api';

interface AuthContextValue {
  student: StudentUser | null;
  loading: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  refreshStudent: () => Promise<void>;
  setStudent: React.Dispatch<React.SetStateAction<StudentUser | null>>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [student, setStudent] = useState<StudentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const handleSessionReplaced = useCallback((message: string) => {
    setStudent(null);
    setSessionNotice(
      message || 'Your account has been logged in on another device. Please log in again.'
    );
  }, []);

  useEffect(() => {
    setSessionReplacedHandler(handleSessionReplaced);
    return () => setSessionReplacedHandler(null);
  }, [handleSessionReplaced]);

  const refreshStudent = useCallback(async () => {
    try {
      const res = await apiFetch<{ student: StudentUser }>('/api/auth/me');
      setStudent(res.student);
    } catch {
      setStudent(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStudent();
  }, [refreshStudent]);

  // One-device session heartbeat for active sessions
  useEffect(() => {
    if (!student) return;
    const check = () => {
      apiFetch<{ student: StudentUser }>('/api/auth/me').catch(() => {});
    };
    const interval = window.setInterval(check, 15000);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', check);
    };
  }, [student]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setStudent(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        student,
        loading,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        refreshStudent,
        setStudent,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
