import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Calendar, Loader2, LogIn, Save, Shield, Trash2, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import { User } from '../types';

function formatDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ProfilePage() {
  const { user, refreshUser, deleteAccount } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === 'light';

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [language, setLanguage] = useState(user?.preferred_language || 'English');
  const [difficulty, setDifficulty] = useState(user?.difficulty_level || 'Intermediate');
  const [educationLevel, setEducationLevel] = useState(user?.education_level || 'Undergraduate');
  const [studyGoal, setStudyGoal] = useState(user?.study_goal || '');
  const [dailyMinutes, setDailyMinutes] = useState(user?.daily_study_minutes || 120);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put<User>('/auth/me', {
        full_name: fullName,
        preferred_language: language,
        difficulty_level: difficulty,
        education_level: educationLevel,
        study_goal: studyGoal,
        daily_study_minutes: dailyMinutes,
      });
      await refreshUser();
      showToast('Profile updated successfully.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteText !== 'DELETE') return;
    setDeleting(true);
    try {
      await deleteAccount();
      showToast('Your account and all personal data have been permanently deleted.', 'success');
      navigate('/');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not delete account.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors focus:outline-none focus:border-[var(--accent-mid)] ${
    isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#090a10] border-white/10 text-zinc-100'
  }`;

  const labelClass = `block text-xs font-medium mb-1.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Profile &amp; Account</h1>
        <p className={`text-sm mt-0.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
          Manage your academic preferences, session details, and data privacy.
        </p>
      </div>

      {/* Real Account Summary */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-inherit">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl accent-icon-bg text-white flex items-center justify-center shrink-0">
              <UserIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-semibold text-base truncate">{user?.full_name}</p>
              <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>{user?.email}</p>
            </div>
          </div>
          <span className="accent-badge px-2.5 py-1 rounded-md text-xs font-semibold capitalize inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            {user?.role === 'admin' ? 'Administrator' : 'Student Account'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>Registered</p>
            <p className="text-sm font-semibold tabular-nums mt-0.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 opacity-60" />
              {formatDate(user?.created_at)}
            </p>
          </div>
          <div>
            <p className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>Last sign-in</p>
            <p className="text-sm font-semibold tabular-nums mt-0.5">{formatDate(user?.last_login_at)}</p>
          </div>
          <div>
            <p className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>Total sign-ins</p>
            <p className="text-sm font-semibold tabular-nums mt-0.5 flex items-center gap-1.5">
              <LogIn className="w-3.5 h-3.5 opacity-60" />
              {user?.login_count ?? 1}
            </p>
          </div>
          <div>
            <p className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>Auth method</p>
            <p className="text-sm font-semibold mt-0.5 capitalize">
              {user?.auth_provider === 'google' ? 'Google OAuth' : 'Email & Password'}
            </p>
          </div>
        </div>
      </div>

      {/* Preferences Form */}
      <form onSubmit={handleSave} className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold">Study preferences</h2>

        <div>
          <label className={labelClass}>Full name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Preferred language</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className={inputClass}>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Gujarati">Gujarati</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Default explanation level</label>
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

        <div>
          <label className={labelClass}>Study goal</label>
          <input
            type="text"
            value={studyGoal}
            onChange={(e) => setStudyGoal(e.target.value)}
            placeholder="e.g., Prepare for Final Year Semester Exams"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Daily study target (minutes)</label>
          <input
            type="number"
            min={15}
            max={720}
            value={dailyMinutes}
            onChange={(e) => setDailyMinutes(Number(e.target.value))}
            className={`${inputClass} tabular-nums`}
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl glow-btn text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save profile
        </button>
      </form>

      {/* Privacy & Self-Service Deletion */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">Privacy &amp; data control</h2>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
              Review how your data is protected or permanently delete your account and all uploaded files.
            </p>
          </div>
          <Link
            to="/privacy"
            className="text-xs font-semibold hover:underline"
            style={{ color: 'var(--accent-text)' }}
          >
            Read Privacy Policy →
          </Link>
        </div>

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="px-4 py-2 rounded-xl border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete my account &amp; all data
          </button>
        ) : (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/8 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-500">Permanent account deletion</p>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-zinc-300'}`}>
                  This permanently erases your profile, chat history, uploaded PDFs/images, notes, flashcards, quizzes, and study planner tasks. Type <strong className="font-mono">DELETE</strong> to confirm.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="Type DELETE"
                className={`rounded-lg border px-3 py-2 text-sm font-mono w-44 focus:outline-none focus:border-rose-500 ${
                  isLight ? 'bg-white border-slate-300' : 'bg-[#090a10] border-white/15'
                }`}
              />
              <button
                type="button"
                disabled={deleteText !== 'DELETE' || deleting}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm permanent delete
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeleteText('');
                }}
                className={`px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                  isLight ? 'hover:bg-slate-200' : 'hover:bg-white/10'
                }`}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
