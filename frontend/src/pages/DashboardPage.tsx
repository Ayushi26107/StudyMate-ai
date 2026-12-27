import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  Columns2,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquare,
  Sparkles,
  UploadCloud,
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
import { AnalyticsDashboard, ChatSession, DocumentItem, LLMStatus } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { CardSkeleton } from '../components/Skeleton';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { ExpansionDashboardWidgets } from '../components/ExpansionDashboardWidgets';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const ACCENT_HEX: Record<string, string> = {
  indigo: '#6366f1',
  ocean: '#0284c7',
  emerald: '#059669',
  rose: '#e11d48',
  amber: '#d97706',
};

export function DashboardPage() {
  const { user } = useAuth();
  const { theme, accent } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === 'light';
  const chartAccent = ACCENT_HEX[accent] || '#6366f1';

  const [data, setData] = useState<AnalyticsDashboard | null>(null);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [recentDocs, setRecentDocs] = useState<DocumentItem[]>([]);
  const [recentChats, setRecentChats] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<AnalyticsDashboard>('/analytics/dashboard'),
      api.get<LLMStatus>('/chat/status'),
      api.get<DocumentItem[]>('/documents').catch(() => []),
      api.get<ChatSession[]>('/chat/history').catch(() => []),
    ])
      .then(([analyticsRes, statusRes, docsRes, chatsRes]) => {
        setData(analyticsRes);
        setLlmStatus(statusRes);
        setRecentDocs(docsRes.slice(0, 4));
        setRecentChats(chatsRes.slice(0, 4));
      })
      .finally(() => setLoading(false));
  }, []);

  const handleQuickUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const doc = await api.post<DocumentItem>('/documents/upload', fd);
      setRecentDocs((prev) => [doc, ...prev].slice(0, 4));
      showToast(`Uploaded "${doc.original_filename}" — opening Study Studio!`, 'success');
      navigate('/studio');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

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
    { label: 'Uploaded Documents', value: data?.documents_count ?? 0, icon: FileText, to: '/documents' },
    { label: 'Quizzes Completed', value: data?.total_quizzes ?? 0, icon: HelpCircle, to: '/quiz' },
    { label: 'Average Score', value: `${data?.average_score ?? 0}%`, icon: Sparkles, to: '/analytics' },
    {
      label: 'Study Tasks Done',
      value: `${data?.tasks_completed ?? 0}/${data?.tasks_total ?? 0}`,
      icon: CalendarCheck,
      to: '/planner',
    },
  ];

  const quickActions = [
    { label: 'AI Chat & Web Research', desc: 'Conversations, coding & citations', to: '/tutor', icon: MessageSquare },
    { label: 'Study Studio', desc: 'Split-screen PDF & image analysis', to: '/studio', icon: Columns2 },
    { label: 'PDF Summarizer', desc: 'Cited RAG Q&A from your files', to: '/pdf-chat', icon: FileText },
    { label: 'Notes Generator', desc: 'PDF, DOCX & TXT study guides', to: '/notes', icon: BookOpen },
    { label: 'Quiz Generator', desc: 'Adaptive MCQs & instant grading', to: '/quiz', icon: HelpCircle },
    { label: 'Flashcards', desc: 'SM-2 spaced repetition recall', to: '/flashcards', icon: Layers },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="accent-surface relative overflow-hidden rounded-2xl p-6 sm:p-7">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium opacity-75">
              <span>{user?.education_level || 'Undergraduate'}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{user?.preferred_language || 'English'}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {getGreeting()}, <span className="gradient-text">{user?.full_name?.split(' ')[0] || 'Scholar'}</span>
            </h1>
            <p className={`text-sm max-w-xl ${isLight ? 'text-slate-600' : 'opacity-75'}`}>
              Your smart workspace for AI conversations, multimodal document analysis, web research, quizzes, and progress analytics.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/tutor" className="glow-btn px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0">
              <MessageSquare className="w-4 h-4" /> Start AI Chat
            </Link>
            <Link
              to="/studio"
              className={`px-4 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                isLight ? 'bg-white/85 border-slate-300 hover:bg-white' : 'bg-white/5 border-white/15 hover:bg-white/10'
              }`}
            >
              <Columns2 className="w-4 h-4" /> Study Studio
            </Link>
          </div>
        </div>
      </div>

      <LLMConfigBanner status={llmStatus} />

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="glass-card glass-card-hover rounded-2xl p-5 group">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium opacity-70">{s.label}</span>
              <s.icon className="w-4 h-4 opacity-70" style={{ color: 'var(--accent-text)' }} />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-display text-2xl font-bold tabular-nums">{s.value}</span>
              <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: 'var(--accent-text)' }} />
            </div>
          </Link>
        ))}
      </div>

      {/* 6 Quick Access Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {quickActions.map((qa) => (
          <Link
            key={qa.to}
            to={qa.to}
            className="glass-card glass-card-hover rounded-2xl p-4 flex items-start gap-3.5 group"
          >
            <div className="accent-badge p-2.5 rounded-xl shrink-0">
              <qa.icon className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{qa.label}</h3>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <p className="text-xs opacity-70 mt-0.5">{qa.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Drag & Drop Quick Upload + Recent Documents + Recent Conversations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleQuickUpload(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`glass-card rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all min-h-[190px] ${
            dragging ? 'accent-surface scale-[1.01]' : 'hover:border-white/25'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => handleQuickUpload(e.target.files)}
          />
          {uploading ? (
            <Loader2 className="w-8 h-8 animate-spin mb-2" style={{ color: 'var(--accent-text)' }} />
          ) : (
            <UploadCloud className="w-8 h-8 mb-2" style={{ color: 'var(--accent-text)' }} />
          )}
          <p className="text-sm font-semibold">
            {uploading ? 'Uploading document...' : 'Drop Study Material Here'}
          </p>
          <p className="text-xs opacity-65 mt-1 max-w-[210px]">
            PDF, DOC, DOCX, TXT, CSV, or handwritten note images
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent Documents</h2>
            <Link to="/documents" className="text-xs hover:underline" style={{ color: 'var(--accent-text)' }}>
              View all
            </Link>
          </div>
          {recentDocs.length === 0 ? (
            <p className="text-xs opacity-60 py-8 text-center">No files uploaded yet.</p>
          ) : (
            <div className="space-y-2 flex-1">
              {recentDocs.map((doc) => (
                <Link
                  key={doc.id}
                  to="/studio"
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
                    isLight ? 'border-slate-200 hover:bg-slate-50' : 'border-white/5 hover:bg-white/5'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate font-medium">
                    <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} />
                    <span className="truncate">{doc.original_filename}</span>
                  </span>
                  <span className="uppercase text-[10px] opacity-60 shrink-0">{doc.file_type}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent Conversations</h2>
            <Link to="/tutor" className="text-xs hover:underline" style={{ color: 'var(--accent-text)' }}>
              Open Chat
            </Link>
          </div>
          {recentChats.length === 0 ? (
            <p className="text-xs opacity-60 py-8 text-center">Start a chat with AI Tutor to see history here.</p>
          ) : (
            <div className="space-y-2 flex-1">
              {recentChats.map((c) => (
                <Link
                  key={c.id}
                  to={c.session_type === 'rag' ? '/pdf-chat' : '/tutor'}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
                    isLight ? 'border-slate-200 hover:bg-slate-50' : 'border-white/5 hover:bg-white/5'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate font-medium">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} />
                    <span className="truncate">{c.title}</span>
                  </span>
                  <span className="text-[10px] opacity-55 shrink-0">{c.messages.length} msgs</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Performance Chart + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5">
          <h2 className="text-base font-semibold mb-4">Quiz Score Trend</h2>
          {data && data.score_trend.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.score_trend}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartAccent} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={chartAccent} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)'} />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? '#ffffff' : '#12141f',
                      borderColor: isLight ? '#e2e8f0' : 'rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke={chartAccent}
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

        <div className="glass-card rounded-2xl p-5 flex flex-col">
          <h2 className="text-base font-semibold mb-3">Personalized Recommendations</h2>
          <ul className="space-y-3 text-sm flex-1">
            {(data?.recommendations || []).map((rec, i) => (
              <li
                key={i}
                className={`rounded-xl border p-3 leading-relaxed ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/5'
                }`}
              >
                {rec}
              </li>
            ))}
          </ul>
          <Link
            to="/analytics"
            className="mt-4 text-xs font-medium flex items-center gap-1 hover:underline"
            style={{ color: 'var(--accent-text)' }}
          >
            View full ML analytics <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <ExpansionDashboardWidgets />
    </div>
  );
}
