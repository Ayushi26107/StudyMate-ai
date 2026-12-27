import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Brain, Info, Loader2, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === 'light';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      showToast('Welcome back to StudyMate AI!', 'success');
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = `w-full rounded-xl border pl-10 pr-4 py-2.5 text-sm transition-colors focus:outline-none focus:border-[var(--accent-mid)] ${
    isLight
      ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
      : 'bg-[#090a10] border-white/10 text-zinc-100 placeholder:text-zinc-500'
  }`;

  return (
    <div className="min-h-screen flex flex-col px-4 py-8">
      <div className="w-full max-w-md mx-auto flex items-center justify-between mb-6">
        <Link to="/" className="flex items-center gap-2 font-display font-bold tracking-tight">
          <div className="w-8 h-8 rounded-lg accent-icon-bg flex items-center justify-center text-white">
            <Brain className="w-4 h-4" />
          </div>
          <span className="text-[15px]">StudyMate AI</span>
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className={`p-2 rounded-lg border transition-colors ${
            isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
          }`}
        >
          {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-md glass-card rounded-2xl p-8 shadow-xl animate-fade-in">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight">Sign in</h1>
            <p className={`text-sm mt-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
              Access your private documents, study studio, and progress.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={`block text-xs font-medium mb-1.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 opacity-45 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@university.edu"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 opacity-45 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl glow-btn disabled:opacity-50 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div
            className={`mt-5 rounded-xl border px-3.5 py-3 flex items-start gap-2.5 text-xs leading-relaxed ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-600'
                : 'border-white/10 bg-white/[0.03] text-zinc-400'
            }`}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5 opacity-70" />
            <span>
              Google Sign-In is unavailable until Firebase Authentication is enabled for this workspace. Use your secure email &amp; password account above.
            </span>
          </div>

          <div className="mt-6 flex items-center justify-between text-xs">
            <span className={isLight ? 'text-slate-600' : 'text-zinc-400'}>
              New here?{' '}
              <Link to="/register" className="font-semibold hover:underline" style={{ color: 'var(--accent-text)' }}>
                Create account
              </Link>
            </span>
            <Link
              to="/privacy"
              className={`inline-flex items-center gap-1 hover:underline ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
