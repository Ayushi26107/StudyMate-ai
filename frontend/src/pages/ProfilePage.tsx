import React, { useState } from 'react';
import { Loader2, Save, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import { User } from '../types';

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [language, setLanguage] = useState(user?.preferred_language || 'English');
  const [difficulty, setDifficulty] = useState(user?.difficulty_level || 'Intermediate');
  const [educationLevel, setEducationLevel] = useState(user?.education_level || 'Undergraduate');
  const [studyGoal, setStudyGoal] = useState(user?.study_goal || '');
  const [dailyMinutes, setDailyMinutes] = useState(user?.daily_study_minutes || 120);
  const [saving, setSaving] = useState(false);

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
    } catch (err: any) {
      showToast(err?.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Student Profile</h1>
        <p className="text-sm opacity-70">Manage your academic preferences and study goals.</p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-4">
        <div className="flex items-center gap-3 pb-4 border-b border-white/10">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <UserIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="font-semibold">{user?.full_name}</p>
            <p className="text-xs opacity-65">{user?.email}</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Full Name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium opacity-70 mb-1">Preferred Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Gujarati">Gujarati</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium opacity-70 mb-1">Default Explanation Level</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Academic Level (Std 1st to PhD)</label>
          <select
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
          >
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
          <label className="block text-xs font-medium opacity-70 mb-1">Academic Level (Std 1st to PhD)</label>
          <select
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2.5 text-sm"
          >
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
          <label className="block text-xs font-medium opacity-70 mb-1">Study Goal</label>
          <input
            type="text"
            value={studyGoal}
            onChange={(e) => setStudyGoal(e.target.value)}
            placeholder="e.g., Prepare for Final Year Semester Exams"
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Daily Study Target (Minutes)</label>
          <input
            type="number"
            min={15}
            max={720}
            value={dailyMinutes}
            onChange={(e) => setDailyMinutes(Number(e.target.value))}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Profile
        </button>
      </form>
    </div>
  );
}
