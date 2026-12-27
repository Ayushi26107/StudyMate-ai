import React, { useEffect, useState } from 'react';
import { Check, KeyRound, Loader2, Moon, Palette, Server, Sparkles, Sun, Zap } from 'lucide-react';
import { ACCENT_OPTIONS, useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import { LLMStatus } from '../types';
import {
  AIPreferences,
  loadAIPreferences,
  saveAIPreferences,
  StudioThinkingLevel,
} from '../utils/aiPrefs';

export function SettingsPage() {
  const { theme, setTheme, accent, setAccent } = useTheme();
  const { showToast } = useToast();

  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [aiPrefs, setAiPrefs] = useState<AIPreferences>(() => loadAIPreferences());
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<LLMStatus>('/chat/status').then(setLlmStatus).catch(() => {});
  }, []);

  const updateAiPrefs = (patch: Partial<AIPreferences>) => {
    setAiPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAIPreferences(next);
      return next;
    });
  };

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
        <p className="text-sm opacity-70">Customize appearance, AI reasoning speed, and account security.</p>
      </div>

      {/* Theme & Accent Color */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-4">
        <h2 className="font-semibold text-base">Appearance</h2>
        <div className="flex gap-3">
          <button
            onClick={() => setTheme('dark')}
            className={`flex-1 p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
              theme === 'dark' ? 'accent-active' : 'border-white/10'
            }`}
          >
            <Moon className="w-4 h-4" /> Dark Theme
          </button>
          <button
            onClick={() => setTheme('light')}
            className={`flex-1 p-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 ${
              theme === 'light' ? 'accent-active' : 'border-white/10'
            }`}
          >
            <Sun className="w-4 h-4" /> Light Theme
          </button>
        </div>

        <div className="pt-2 space-y-2">
          <p className="text-xs font-medium opacity-75 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5" /> Accent Color Theme
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAccent(opt.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all ${
                  accent === opt.id ? 'accent-active shadow-sm' : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <span className="w-4 h-4 rounded-full shrink-0" style={{ background: opt.swatch }} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* AI Model & Thinking Preferences */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-4">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <Server className="w-4 h-4 text-indigo-400" /> AI Model &amp; Thinking Mode
        </h2>
        {llmStatus ? (
          <div className="text-xs space-y-1 opacity-80 pb-2 border-b border-white/10">
            <p>
              Status:{' '}
              <span className={llmStatus.configured ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {llmStatus.configured ? 'Connected & Ready' : 'API Key Not Connected (Settings > Secrets)'}
              </span>
            </p>
            <p className="opacity-70">
              Your Gemini API key is managed securely in the <strong>Settings &gt; Secrets</strong> panel.
            </p>
          </div>
        ) : (
          <p className="text-sm opacity-60">Checking backend status...</p>
        )}

        <div className="space-y-2">
          {(llmStatus?.available_models && llmStatus.available_models.length > 0
            ? llmStatus.available_models
            : [
                {
                  id: 'gemini-3.5-flash-lite',
                  label: 'Flash Lite (Fast)',
                  description: 'Near-instant responses for quick notes, chat, and active recall.',
                },
                {
                  id: 'gemini-helium',
                  label: 'Helium (Deep Reasoning)',
                  description: 'Balanced frontier intelligence for dense PDFs, diagrams, and STEM proofs.',
                },
              ]
          ).map((m) => {
            const active = aiPrefs.model === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateAiPrefs({ model: m.id })}
                className={`w-full text-left p-3 rounded-xl border transition-all ${
                  active ? 'border-indigo-500 bg-indigo-500/15' : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {m.id === 'gemini-helium' ? (
                      <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    {m.label}
                  </span>
                  {active && <Check className="w-4 h-4 text-indigo-400" />}
                </div>
                <p className="text-xs opacity-70 mt-0.5">{m.description}</p>
              </button>
            );
          })}
        </div>

        <div className="pt-2 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Thinking Mode</p>
              <p className="text-xs opacity-65">Perform deeper internal reasoning before replying.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiPrefs.thinkingEnabled}
              onClick={() => updateAiPrefs({ thinkingEnabled: !aiPrefs.thinkingEnabled })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                aiPrefs.thinkingEnabled ? 'bg-indigo-600' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  aiPrefs.thinkingEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {aiPrefs.thinkingEnabled && (
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as StudioThinkingLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => updateAiPrefs({ thinkingLevel: lvl })}
                  className={`py-1.5 rounded-lg border text-xs font-medium capitalize ${
                    aiPrefs.thinkingLevel === lvl
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                      : 'border-white/10'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          )}
        </div>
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
