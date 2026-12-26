import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../contexts/ToastContext';

interface AssignmentItem {
  id: number;
  title: string;
  subject: string;
  description: string;
  due_date: string;
  priority: string;
  status: string;
}

interface ExamItem {
  id: number;
  exam_name: string;
  subject: string;
  exam_date: string;
  target_score: number;
  days_left: number;
}

interface DailyGoalData {
  goal_date: string;
  target_minutes: number;
  completed_minutes: number;
  target_quizzes: number;
  completed_quizzes: number;
  target_flashcards: number;
  completed_flashcards: number;
}

interface CalendarDay {
  date: string;
  label: string;
  items: { type: string; id: number; title: string; subject: string; status: string; priority: string }[];
}

interface StreakData {
  current_streak_days: number;
  longest_streak_days: number;
  total_active_days: number;
  studied_today: boolean;
}

export function StudyHubPage() {
  const { showToast } = useToast();

  // Pomodoro timer state
  const [pomMinutes, setPomMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [pomSubject, setPomSubject] = useState('General');
  const [pomTopic, setPomTopic] = useState('');

  // Data state
  const [goal, setGoal] = useState<DailyGoalData | null>(null);
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([]);

  // Forms
  const [aTitle, setATitle] = useState('');
  const [aSubject, setASubject] = useState('');
  const [aDue, setADue] = useState('');
  const [aPriority, setAPriority] = useState('Medium');

  const [eName, setEName] = useState('');
  const [eSubject, setESubject] = useState('');
  const [eDate, setEDate] = useState('');
  const [eTarget, setETarget] = useState(85);

  const loadAll = async () => {
    const [g, s, a, e, c] = await Promise.all([
      api.get<DailyGoalData>('/study/goals/today'),
      api.get<StreakData>('/study/streak'),
      api.get<AssignmentItem[]>('/study/assignments'),
      api.get<ExamItem[]>('/study/exams'),
      api.get<{ days: CalendarDay[] }>('/study/calendar'),
    ]);
    setGoal(g);
    setStreak(s);
    setAssignments(a);
    setExams(e);
    setCalendarDays(c.days);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          logPomodoroSession(pomMinutes);
          return pomMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, pomMinutes]);

  const logPomodoroSession = async (minutes: number) => {
    try {
      await api.post('/study/sessions', {
        subject: pomSubject || 'General',
        topic: pomTopic,
        duration_minutes: Math.max(1, minutes),
        session_type: 'pomodoro',
        completed: true,
      });
      showToast(`Logged ${minutes} min focus session!`, 'success');
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Failed to log session.', 'error');
    }
  };

  const handleSaveGoal = async (patch: Partial<DailyGoalData>) => {
    if (!goal) return;
    const updated = await api.put<DailyGoalData>('/study/goals/today', {
      target_minutes: patch.target_minutes ?? goal.target_minutes,
      target_quizzes: patch.target_quizzes ?? goal.target_quizzes,
      target_flashcards: patch.target_flashcards ?? goal.target_flashcards,
    });
    setGoal(updated);
    showToast('Daily goals updated!', 'success');
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aTitle.trim() || !aDue) return;
    const created = await api.post<AssignmentItem>('/study/assignments', {
      title: aTitle,
      subject: aSubject || 'General',
      due_date: aDue,
      priority: aPriority,
    });
    setAssignments((prev) => [...prev, created].sort((x, y) => x.due_date.localeCompare(y.due_date)));
    setATitle('');
    setASubject('');
    setADue('');
    showToast('Assignment added!', 'success');
    loadAll();
  };

  const toggleAssignment = async (item: AssignmentItem) => {
    const next = item.status === 'completed' ? 'pending' : 'completed';
    const updated = await api.patch<AssignmentItem>(`/study/assignments/${item.id}`, { status: next });
    setAssignments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    loadAll();
  };

  const deleteAssignment = async (id: number) => {
    await api.delete(`/study/assignments/${id}`);
    setAssignments((prev) => prev.filter((a) => a.id !== id));
    loadAll();
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eName.trim() || !eDate) return;
    await api.post('/study/exams', {
      exam_name: eName,
      subject: eSubject || 'General',
      exam_date: eDate,
      target_score: eTarget,
    });
    setEName('');
    setESubject('');
    setEDate('');
    showToast('Exam countdown added!', 'success');
    loadAll();
  };

  const deleteExam = async (id: number) => {
    await api.delete(`/study/exams/${id}`);
    setExams((prev) => prev.filter((e) => e.id !== id));
    loadAll();
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Advanced Study Hub</h1>
        <p className="text-sm opacity-70">
          Pomodoro timer, daily goals, streak tracker, assignments, exam countdowns, and weekly study calendar.
        </p>
      </div>

      {/* Top Row: Streak + Goals + Pomodoro */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pomodoro Timer */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" /> Pomodoro Timer
            </h2>
            <div className="flex gap-1.5">
              {[25, 50].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setRunning(false);
                    setPomMinutes(m);
                    setSecondsLeft(m * 60);
                  }}
                  className={`px-2 py-0.5 rounded-lg text-xs border ${
                    pomMinutes === m ? 'bg-indigo-600 border-indigo-500 text-white' : 'border-white/10 opacity-70'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="text-center py-3">
            <p className="text-5xl font-bold tracking-wider font-mono text-indigo-300">{mm}:{ss}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input value={pomSubject} onChange={(e) => setPomSubject(e.target.value)} placeholder="Subject" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input value={pomTopic} onChange={(e) => setPomTopic(e.target.value)} placeholder="Topic (optional)" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setRunning((r) => !r)}
              className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center justify-center gap-1.5"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              onClick={() => {
                setRunning(false);
                setSecondsLeft(pomMinutes * 60);
              }}
              className="px-3 py-2 rounded-xl border border-white/10 hover:bg-white/5"
              aria-label="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => logPomodoroSession(Math.max(1, Math.round((pomMinutes * 60 - secondsLeft) / 60) || pomMinutes))}
              className="px-3 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-xs font-medium"
            >
              Log Now
            </button>
          </div>
        </div>

        {/* Daily Study Goals */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Target className="w-4 h-4 text-emerald-400" /> Daily Study Goals
          </h2>
          {goal && (
            <div className="space-y-3 text-sm">
              {[
                { label: 'Focus Minutes', done: goal.completed_minutes, target: goal.target_minutes, key: 'target_minutes' as const },
                { label: 'Quizzes Completed', done: goal.completed_quizzes, target: goal.target_quizzes, key: 'target_quizzes' as const },
                { label: 'Flashcards Reviewed', done: goal.completed_flashcards, target: goal.target_flashcards, key: 'target_flashcards' as const },
              ].map((row) => {
                const pct = Math.min(100, Math.round((row.done / Math.max(1, row.target)) * 100));
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="opacity-80">{row.label}</span>
                      <span className="font-semibold">{row.done} / {row.target}</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => handleSaveGoal({ target_minutes: Math.min(720, goal.target_minutes + 15) })}
                  className="text-xs px-2.5 py-1 rounded-lg border border-white/10 hover:bg-white/5"
                >
                  +15m Target
                </button>
                <button
                  onClick={() => handleSaveGoal({ target_quizzes: goal.target_quizzes + 1 })}
                  className="text-xs px-2.5 py-1 rounded-lg border border-white/10 hover:bg-white/5"
                >
                  +1 Quiz
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Study Streak Tracker */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 flex flex-col justify-between">
          <h2 className="font-semibold flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" /> Study Streak
          </h2>
          <div className="text-center py-4">
            <p className="text-5xl font-bold text-amber-400">{streak?.current_streak_days ?? 0}</p>
            <p className="text-xs opacity-70 mt-1">Current Day Streak</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>Best: {streak?.longest_streak_days ?? 0} days</span>
            </div>
            <div className="text-right opacity-80">
              Active Days: {streak?.total_active_days ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* Assignments & Exam Countdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Assignment Tracker */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="font-semibold">Assignment Tracker</h2>
          <form onSubmit={handleAddAssignment} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="Title" className="col-span-2 rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input value={aSubject} onChange={(e) => setASubject(e.target.value)} placeholder="Subject" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input required type="date" value={aDue} onChange={(e) => setADue(e.target.value)} className="rounded-lg bg-zinc-950 border border-white/10 px-2 py-1.5 text-xs" />
            <select value={aPriority} onChange={(e) => setAPriority(e.target.value)} className="rounded-lg bg-zinc-950 border border-white/10 px-2 py-1.5 text-xs">
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
            <button type="submit" className="col-span-2 sm:col-span-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Assignment
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {assignments.length === 0 ? (
              <p className="text-xs opacity-60 text-center py-6">No assignments tracked yet.</p>
            ) : (
              assignments.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-950/60 border border-white/5 text-xs">
                  <button onClick={() => toggleAssignment(a)} className="flex items-center gap-2 text-left min-w-0">
                    {a.status === 'completed' ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Circle className="w-4 h-4 opacity-50 shrink-0" />}
                    <div className="min-w-0">
                      <p className={`font-medium truncate ${a.status === 'completed' ? 'line-through opacity-50' : ''}`}>{a.title}</p>
                      <p className="opacity-60">{a.subject} • Due {a.due_date} • {a.priority}</p>
                    </div>
                  </button>
                  <button onClick={() => deleteAssignment(a.id)} className="text-rose-400 hover:text-rose-300 p-1" aria-label="Delete assignment">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Exam Countdown */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="font-semibold">Exam Countdown</h2>
          <form onSubmit={handleAddExam} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input required value={eName} onChange={(e) => setEName(e.target.value)} placeholder="Exam name" className="col-span-2 rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input value={eSubject} onChange={(e) => setESubject(e.target.value)} placeholder="Subject" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input required type="date" value={eDate} onChange={(e) => setEDate(e.target.value)} className="rounded-lg bg-zinc-950 border border-white/10 px-2 py-1.5 text-xs" />
            <input type="number" min={0} max={100} value={eTarget} onChange={(e) => setETarget(Number(e.target.value))} placeholder="Target %" className="rounded-lg bg-zinc-950 border border-white/10 px-2 py-1.5 text-xs" />
            <button type="submit" className="col-span-2 sm:col-span-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Exam
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {exams.length === 0 ? (
              <p className="text-xs opacity-60 text-center py-6">No upcoming exams added.</p>
            ) : (
              exams.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs">
                  <div>
                    <p className="font-semibold text-sm">{ex.exam_name}</p>
                    <p className="opacity-70">{ex.subject} • {ex.exam_date} • Target {ex.target_score}%</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 font-bold">
                      {ex.days_left >= 0 ? `${ex.days_left}d left` : 'Passed'}
                    </span>
                    <button onClick={() => deleteExam(ex.id)} className="text-rose-400 hover:text-rose-300" aria-label="Delete exam">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Weekly Study Calendar */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
        <h2 className="font-semibold flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-400" /> Weekly Study Calendar (Next 7 Days)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {calendarDays.map((day) => (
            <div key={day.date} className="rounded-xl border border-white/10 bg-zinc-950/60 p-3 space-y-2 min-h-[120px]">
              <p className="text-xs font-semibold text-indigo-300">{day.label}</p>
              {day.items.length === 0 ? (
                <p className="text-[11px] opacity-40">Free day</p>
              ) : (
                day.items.map((it) => (
                  <div
                    key={`${it.type}-${it.id}`}
                    className={`rounded-lg px-2 py-1 text-[11px] border ${
                      it.type === 'exam'
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        : it.type === 'assignment'
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                        : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-200'
                    }`}
                  >
                    <p className="font-medium truncate">{it.title}</p>
                    <p className="opacity-70 capitalize">{it.type}</p>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
