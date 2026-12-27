import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Brain, Loader2, Lock, Mail, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

export function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === 'light';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState('English');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [educationLevel, setEducationLevel] = useState('Undergraduate');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!acceptedPrivacy) {
      setError('Please acknowledge the Privacy Policy to create your account.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: fullName,
        email,
        password,
        preferred_language: language,
        difficulty_level: difficulty,
        education_level: educationLevel,
      });
      showToast('Account created! Welcome to StudyMate AI.', 'success');
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors focus:outline-none focus:border-[var(--accent-mid)] ${
    isLight
      ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
      : 'bg-[#090a10] border-white/10 text-zinc-100 placeholder:text-zinc-500'
  }`;

  const labelClass = `block text-xs font-medium mb-1.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`;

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
            <h1 className="font-display text-2xl font-bold tracking-tight">Create account</h1>
            <p className={`text-sm mt-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
              Your chats, documents, and notes stay strictly private to your profile.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={labelClass}>Full name</label>
              <div className="relative">
                <User className="w-4 h-4 opacity-45 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 opacity-45 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@university.edu"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Password (minimum 8 characters)</label>
              <div className="relative">
                <Lock className="w-4 h-4 opacity-45 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Language</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className={inputClass}>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Gujarati">Gujarati</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Explanation level</label>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={inputClass}>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>Academic level (Std 1st to PhD)</label>
              <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className={inputClass}>
                <option value="Std 1-5 (Primary)">Std 1-5 (Primary)</option>
                <option value="Std 6-8 (Middle)">Std 6-8 (Middle)</option>
                <option value="Std 9-10 (Secondary)">Std 9-10 (Secondary)</option>
                <option value="Std 11-12 (Higher Secondary)">Std 11-12 (Higher Secondary)</option>
                <option value="Undergraduate">Undergraduate</option>
                <option value="Postgraduate">Postgraduate</option>
                <option value="PhD / Research">PhD / Research</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptedPrivacy}
                onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                I have read the{' '}
                <Link to="/privacy" className="font-semibold hover:underline" style={{ color: 'var(--accent-text)' }}>
                  Privacy Policy
                </Link>{' '}
                explaining what minimal profile data is stored and my right to delete it anytime.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl glow-btn disabled:opacity-50 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between text-xs">
            <span className={isLight ? 'text-slate-600' : 'text-zinc-400'}>
              Already registered?{' '}
              <Link to="/login" className="font-semibold hover:underline" style={{ color: 'var(--accent-text)' }}>
                Sign in
              </Link>
            </span>
            <Link
              to="/privacy"
              className={`inline-flex items-center gap-1 hover:underline ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Data privacy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
