import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

export type UserRole = 'ADMIN' | 'STAFF' | 'PASSENGER' | 'STUDENT_SQL';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  permissions: string[];
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: { fullName: string; email: string; phone?: string; password: string }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  isAdminOrStaff: boolean;
  canAccessSql: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('railconnect_token'));
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem('railconnect_token')));

  useEffect(() => {
    let active = true;
    const stored = localStorage.getItem('railconnect_token');
    if (!stored) {
      setLoading(false);
      return;
    }
    api
      .get<{ success: boolean; user: UserProfile }>('/auth/me')
      .then((res) => {
        if (active) setUser(res.data.user);
      })
      .catch(() => {
        localStorage.removeItem('railconnect_token');
        if (active) {
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ success: boolean; token: string; user: UserProfile }>('/auth/login', {
      email,
      password,
    });
    localStorage.setItem('railconnect_token', res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(
    async (payload: { fullName: string; email: string; phone?: string; password: string }) => {
      const res = await api.post<{ success: boolean; token: string; user: UserProfile }>('/auth/register', payload);
      localStorage.setItem('railconnect_token', res.data.token);
      setToken(res.data.token);
      setUser(res.data.user);
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem('railconnect_token')) {
        await api.post('/auth/logout');
      }
    } catch {
      // Ignore logout network error when clearing client session
    } finally {
      localStorage.removeItem('railconnect_token');
      setToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        isAdminOrStaff: user?.role === 'ADMIN' || user?.role === 'STAFF',
        canAccessSql: user?.role === 'ADMIN' || user?.role === 'STAFF' || user?.role === 'STUDENT_SQL',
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
