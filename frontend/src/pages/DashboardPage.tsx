import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  FileText,
  HelpCircle,
  Layers,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { AnalyticsDashboard, LLMStatus } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { CardSkeleton } from '../components/Skeleton';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { ExpansionDashboardWidgets } from '../components/ExpansionDashboardWidgets';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsDashboard | null>(null);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<AnalyticsDashboard>('/analytics/dashboard'),
      api.get<LLMStatus>('/chat/status'),
    ])
      .then(([analyticsRes, statusRes]) => {
        setData(analyticsRes);
        setLlmStatus(statusRes);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton rows={2} />
          <CardSkeleton rows={2} />
          <CardSkeleton rows={2} />
          <CardSkeleton rows={2} />
        </div>
        <CardSkeleton rows={6} />
      </div>
    );
  }

  const stats = [
    { label: 'Uploaded Documents', value: data?.documents_count ?? 0, icon: FileText, to: '/documents', color: 'text-sky-400 bg-sky-500/15 border-sky-500/25' },
    { label: 'Quizzes Completed', value: data?.total_quizzes ?? 0, icon: HelpCircle, to: '/quiz', color: 'text-violet-400 bg-violet-500/15 border-violet-500/25' },
    { label: 'Average Score', value: `${data?.average_score ?? 0}%`, icon: Sparkles, to: '/analytics', color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25' },
    {
      label: 'Study Tasks Done',
      value: `${data?.tasks_completed ?? 0}/${data?.tasks_total ?? 0}`,
      icon: CalendarCheck,
      to: '/planner',
      color: 'text-amber-400 bg-amber-500/15 border-amber-500/25',
    },
  ];

  const quickActions = [
    { label: 'Ask AI Tutor', desc: 'Step-by-step explanations & code', to: '/tutor', icon: MessageSquare },
    { label: 'Chat With PDF', desc: 'Cited RAG answers from your files', to: '/pdf-chat', icon: FileText },
    { label: 'Generate Notes', desc: 'Structured notes, formulas & PDF', to: '/notes', icon: BookOpen },
    { label: 'Review Flashcards', desc: 'SM-2 spaced repetition recall', to: '/flashcards', icon: Layers },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-indigo-600/20 via-violet-600/10 to-fuchsia-600/10 p-6 sm:p-7">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-indigo-200">
              <Sparkles className="w-3 h-3" /> {user?.education_level || 'Undergraduate'} • AI-Powered Workspace
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Ready to learn, <span className="gradient-text">{user?.full_name?.split(' ')[0] || 'Scholar'}</span>?
            </h1>
            <p className="text-sm opacity-75 max-w-xl">
              Your unified command center for AI tutoring, PDF intelligence, adaptive quizzes, and real-time ML progress tracking.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/tutor" className="glow-btn px-4 py-2.5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> Ask AI Tutor
            </Link>
            <Link to="/ai-tools" className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors">
              <Sparkles className="w-4 h-4 text-indigo-300" /> AI Learning Tools
            </Link>
          </div>
        </div>
      </div>

      <LLMConfigBanner status={llmStatus} />

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            to={s.to}
            className="glass-card glass-card-hover rounded-2xl p-5 group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium opacity-70">{s.label}</span>
              <span className={`w-8 h-8 rounded-xl border flex items-center justify-center ${s.color}`}>
                <s.icon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold">{s.value}</span>
              <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 text-indigo-400 transition-opacity" />
            </div>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickActions.map((qa) => (
          <Link
            key={qa.to}
            to={qa.to}
            className="rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 p-4 hover:border-indigo-500/40 transition-all flex items-start gap-3"
          >
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
              <qa.icon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">{qa.label}</h3>
              <p className="text-xs opacity-70 mt-0.5">{qa.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Performance Chart + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-zinc-900/50 p-5">
          <h2 className="text-base font-semibold mb-4">Quiz Score Trend</h2>
          {data && data.score_trend.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.score_trend}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#scoreGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm opacity-60">
              <HelpCircle className="w-8 h-8 mb-2 opacity-60" />
              <p>No quiz attempts yet. Complete a quiz to see your real score trend.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 flex flex-col">
          <h2 className="text-base font-semibold mb-3">Personalized Recommendations</h2>
          <ul className="space-y-3 text-sm flex-1">
            {(data?.recommendations || []).map((rec, i) => (
              <li key={i} className="rounded-xl bg-white/5 border border-white/5 p-3 leading-relaxed">
                {rec}
              </li>
            ))}
          </ul>
          <Link
            to="/analytics"
            className="mt-4 text-xs font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
          >
            View full ML analytics <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <ExpansionDashboardWidgets />
    </div>
  );
}
