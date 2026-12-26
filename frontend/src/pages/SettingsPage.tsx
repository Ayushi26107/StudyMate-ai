import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, Moon, Server, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import { LLMStatus } from '../types';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<LLMStatus>('/chat/status').then(setLlmStatus).catch(() => {});
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Password update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm opacity-70">Customize appearance, security, and inspect AI backend status.</p>
      </div>

      {/* Theme */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-3">
        <h2 className="font-semibold text-base">Appearance</h2>
        <div className="flex gap-3">
          <button
            onClick={() => setTheme('dark')}
            className={`flex-1 p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
              theme === 'dark' ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300' : 'border-white/10'
            }`}
          >
            <Moon className="w-4 h-4" /> Dark Theme (Default)
          </button>
          <button
            onClick={() => setTheme('light')}
            className={`flex-1 p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
              theme === 'light' ? 'border-indigo-500 bg-indigo-500/15 text-indigo-500' : 'border-white/10'
            }`}
          >
            <Sun className="w-4 h-4" /> Light Theme
          </button>
        </div>
      </div>

      {/* LLM Status */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-2">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <Server className="w-4 h-4 text-indigo-400" /> AI Provider Status
        </h2>
        {llmStatus ? (
          <div className="text-sm space-y-1 opacity-85">
            <p>Provider: <span className="font-mono">{llmStatus.provider}</span></p>
            <p>Model: <span className="font-mono">{llmStatus.model}</span></p>
            <p>
              Status:{' '}
              <span className={llmStatus.configured ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {llmStatus.configured ? 'Configured & Ready' : 'API Key Required in backend .env'}
              </span>
            </p>
          </div>
        ) : (
          <p className="text-sm opacity-60">Checking backend status...</p>
        )}
      </div>

      {/* Change Password */}
      <form onSubmit={handlePasswordChange} className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-4">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-400" /> Change Password
        </h2>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">New Password (min 8 chars)</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Update Password
        </button>
      </form>
    </div>
  );
}
