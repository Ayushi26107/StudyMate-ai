import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Clock, Lightbulb, Target } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';

interface WidgetsData {
  total_study_minutes: number;
  today_study_minutes: number;
  target_study_minutes: number;
  today_quizzes: number;
  target_quizzes: number;
  completed_tasks: number;
  total_tasks: number;
  avg_quiz_score: number;
  weekly_activity: { date: string; day: string; minutes: number; quizzes: number }[];
  upcoming_exams: { id: number; exam_name: string; subject: string; exam_date: string; days_left: number }[];
  revision_recommendations: string[];
}

export function ExpansionDashboardWidgets() {
  const [data, setData] = useState<WidgetsData | null>(null);

  useEffect(() => {
    api.get<WidgetsData>('/productivity/dashboard-widgets').then(setData).catch(() => {});
  }, []);

  if (!data) return null;

  const goalPct = Math.min(100, Math.round((data.today_study_minutes / Math.max(1, data.target_study_minutes)) * 100));

  return (
    <div className="space-y-6 pt-2">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link to="/study-hub" className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4 hover:border-indigo-500/30 transition-colors">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>Total Focus Time</span>
            <Clock className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-bold mt-2">{data.total_study_minutes} min</p>
          <p className="text-xs opacity-60 mt-0.5">Today: {data.today_study_minutes} / {data.target_study_minutes} min</p>
        </Link>

        <Link to="/study-hub" className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4 hover:border-emerald-500/30 transition-colors space-y-2">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>Daily Study Goal</span>
            <Target className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold">{goalPct}%</p>
          <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div className="h-full bg-emerald-500" style={{ width: `${goalPct}%` }} />
          </div>
        </Link>

        <Link to="/study-hub" className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4 hover:border-amber-500/30 transition-colors">
          <div className="flex items-center justify-between text-xs opacity-70">
            <span>Upcoming Exams</span>
            <CalendarClock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold mt-2">{data.upcoming_exams.length}</p>
          <p className="text-xs opacity-60 mt-0.5 truncate">
            {data.upcoming_exams[0]
              ? `${data.upcoming_exams[0].exam_name} in ${data.upcoming_exams[0].days_left}d`
              : 'No exams scheduled'}
          </p>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5">
          <h3 className="text-sm font-semibold mb-3">Weekly Learning Activity (Minutes)</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_activity}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="day" stroke="#71717a" fontSize={12} />
                <YAxis stroke="#71717a" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#18181b', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '10px' }} />
                <Bar dataKey="minutes" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-400" /> Revision Recommendations
          </h3>
          <ul className="space-y-2 text-xs">
            {data.revision_recommendations.map((rec, i) => (
              <li key={i} className="rounded-xl bg-zinc-950/60 border border-white/5 p-3 opacity-85">
                {rec}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link to="/quiz/mistakes" className="text-xs px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200">
              Review Mistakes
            </Link>
            <Link to="/ai-tools" className="text-xs px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-200">
              Open AI Learning Tools
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
