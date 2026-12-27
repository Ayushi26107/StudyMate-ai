import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { TokenResponse, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    preferred_language: string;
    difficulty_level: string;
    education_level?: string;
  }) => Promise<void>;
  logout: () => void;
  deleteAccount: () => Promise<void>;
  setSession: (accessToken: string, nextUser: User) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const token = localStorage.getItem('studymate_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<User>('/auth/me');
      setUser(me);
    } catch {
      localStorage.removeItem('studymate_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const setSession = (accessToken: string, nextUser: User) => {
    localStorage.setItem('studymate_token', accessToken);
    setUser(nextUser);
  };

  const login = async (email: string, password: string) => {
    const res = await api.post<TokenResponse>('/auth/login', { email, password });
    setSession(res.access_token, res.user);
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    password: string;
    preferred_language: string;
    difficulty_level: string;
    education_level?: string;
  }) => {
    const res = await api.post<TokenResponse>('/auth/register', payload);
    setSession(res.access_token, res.user);
  };

  const logout = () => {
    const token = localStorage.getItem('studymate_token');
    if (token) {
      api.post('/auth/logout', {}).catch(() => {
        // best-effort logout audit log
      });
    }
    localStorage.removeItem('studymate_token');
    setUser(null);
  };

  const deleteAccount = async () => {
    await api.delete('/auth/me');
    localStorage.removeItem('studymate_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, deleteAccount, setSession, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
