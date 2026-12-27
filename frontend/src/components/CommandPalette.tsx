import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Clock,
  Columns2,
  FileText,
  FolderKanban,
  FolderOpen,
  GitBranch,
  HelpCircle,
  Layers,
  LayoutDashboard,
  ListChecks,
  Loader2,
  MessageSquare,
  Moon,
  Search,
  Send,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { ACCENT_OPTIONS, useTheme } from '../contexts/ThemeContext';

interface SearchResultItem {
  id: number;
  title: string;
  meta: string;
  path: string;
  type: 'document' | 'chat' | 'note' | 'quiz' | 'flashcard';
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const NAV_COMMANDS = [
  { label: 'Dashboard', hint: 'Overview, streak, and quick upload', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Study Studio', hint: 'Split-screen PDF & image analysis', path: '/studio', icon: Columns2 },
  { label: 'AI Tutor', hint: 'Chat, coding help & Web Research', path: '/tutor', icon: MessageSquare },
  { label: 'Chat With PDF', hint: 'Cited document Q&A', path: '/pdf-chat', icon: FileText },
  { label: 'AI Notes', hint: 'Detailed, short & Question Bank notes', path: '/notes', icon: BookOpen },
  { label: 'AI Learning Tools', hint: 'Mind maps, formulas & exam briefs', path: '/ai-tools', icon: GitBranch },
  { label: 'Document Library', hint: 'Manage uploaded PDFs, DOCX & images', path: '/documents', icon: FolderOpen },
  { label: 'Quiz Generator', hint: 'Adaptive MCQs & instant scoring', path: '/quiz', icon: HelpCircle },
  { label: 'Mistake Revision', hint: 'Review missed quiz questions', path: '/quiz/mistakes', icon: ListChecks },
  { label: 'Flashcards', hint: 'SM-2 spaced repetition deck', path: '/flashcards', icon: Layers },
  { label: 'Study Planner', hint: 'Generate smart exam schedules', path: '/planner', icon: Calendar },
  { label: 'Study Hub', hint: 'Focus timer & daily study goals', path: '/study-hub', icon: Clock },
  { label: 'ML Analytics', hint: 'Performance trends & weak topics', path: '/analytics', icon: BarChart3 },
  { label: 'Bookmarks & History', hint: 'Saved items and activity', path: '/workspace', icon: FolderKanban },
  { label: 'Settings', hint: 'Theme, accent color & model', path: '/settings', icon: Settings },
];

const TYPE_ICONS = {
  document: FileText,
  chat: MessageSquare,
  note: BookOpen,
  quiz: HelpCircle,
  flashcard: Layers,
};

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { theme, toggleTheme, accent, setAccent } = useTheme();
  const isLight = theme === 'light';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get<{ results: SearchResultItem[] }>(
          `/search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(res.results || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, trimmed ? 160 : 40);
    return () => clearTimeout(timer);
  }, [query, open]);

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_COMMANDS.slice(0, 7);
    return NAV_COMMANDS.filter(
      (n) => n.label.toLowerCase().includes(q) || n.hint.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  const askAI = () => {
    const clean = query.trim();
    if (!clean) return;
    sessionStorage.setItem('studymate_pending_prompt', clean);
    navigate('/tutor');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette and global search"
        className={`relative z-10 w-full max-w-2xl rounded-2xl border overflow-hidden shadow-2xl animate-fade-in ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#10121b] border-white/12 text-zinc-100'
        }`}
      >
        <div
          className={`flex items-center gap-3 px-4 py-3.5 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <Search className="w-4 h-4 opacity-55 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim() && filteredNav.length === 0 && results.length === 0) {
                askAI();
              }
            }}
            placeholder="Search documents, notes, chats, quizzes — or ask AI..."
            className="flex-1 bg-transparent text-sm focus:outline-none placeholder:opacity-50"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin opacity-55 shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className={`p-1 rounded-lg transition-colors ${
              isLight ? 'hover:bg-slate-100' : 'hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto p-3 space-y-4">
          {query.trim().length > 0 && (
            <button
              type="button"
              onClick={askAI}
              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl accent-surface text-left transition-opacity hover:opacity-95"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Send className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">Ask AI Tutor: &ldquo;{query.trim()}&rdquo;</p>
                  <p className="text-xs opacity-65">Open a new conversation with streaming reasoning</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 opacity-70" />
            </button>
          )}

          {results.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-xs font-medium opacity-55">
                Your Library &amp; History
              </p>
              <div className="space-y-0.5">
                {results.map((item) => {
                  const Icon = TYPE_ICONS[item.type] || FileText;
                  return (
                    <button
                      key={`${item.type}-${item.id}`}
                      type="button"
                      onClick={() => go(item.path)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                        isLight ? 'hover:bg-slate-100' : 'hover:bg-white/6'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0 opacity-70" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{item.title}</p>
                          <p className="text-xs opacity-55 truncate">{item.meta}</p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-40" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredNav.length > 0 && (
            <div>
              <p className="px-2.5 pb-1.5 text-xs font-medium opacity-55">
                Quick Jump
              </p>
              <div className="space-y-0.5">
                {filteredNav.map((nav) => (
                  <button
                    key={nav.path}
                    type="button"
                    onClick={() => go(nav.path)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                      isLight ? 'hover:bg-slate-100' : 'hover:bg-white/6'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <nav.icon className="w-4 h-4 shrink-0 opacity-70" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{nav.label}</p>
                        <p className="text-xs opacity-55 truncate">{nav.hint}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-40" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t text-xs ${
            isLight ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-white/10 bg-white/[0.02] text-zinc-400'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 hover:opacity-100 opacity-80 transition-opacity"
            >
              {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{isLight ? 'Dark mode' : 'Light mode'}</span>
            </button>
            <span aria-hidden="true">·</span>
            <div className="flex items-center gap-1.5">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  aria-label={`${opt.label} accent`}
                  title={opt.label}
                  className={`w-3.5 h-3.5 rounded-full transition-transform hover:scale-125 ${
                    accent === opt.id ? 'ring-2 ring-offset-1 ring-current scale-110' : 'opacity-70'
                  }`}
                  style={{ background: opt.swatch }}
                />
              ))}
            </div>
          </div>
          <span className="font-mono text-[11px] opacity-60">ESC to close</span>
        </div>
      </div>
    </div>
  );
}
