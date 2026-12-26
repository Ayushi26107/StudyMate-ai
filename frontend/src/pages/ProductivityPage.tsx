import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  Check,
  FolderKanban,
  History,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../contexts/ToastContext';

interface BookmarkItem {
  id: number;
  title: string;
  item_type: string;
  subject: string;
  url_or_path: string;
  note: string;
}

interface NotificationItem {
  key: string;
  category: string;
  title: string;
  message: string;
  priority: string;
  is_read: boolean;
}

interface HistoryEvent {
  type: string;
  title: string;
  detail: string;
  topic: string;
  timestamp: string;
}

interface SubjectRow {
  subject: string;
  notes: number;
  quizzes: number;
  assignments: number;
  bookmarks: number;
  study_minutes: number;
}

interface SearchHit {
  type: string;
  id: number;
  title: string;
  subtitle: string;
  path: string;
}

export function ProductivityPage() {
  const { showToast } = useToast();
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [recentTopics, setRecentTopics] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);

  const [bTitle, setBTitle] = useState('');
  const [bSubject, setBSubject] = useState('');
  const [bUrl, setBUrl] = useState('');

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);

  const loadAll = async () => {
    const [b, n, h, s] = await Promise.all([
      api.get<BookmarkItem[]>('/productivity/bookmarks'),
      api.get<{ notifications: NotificationItem[] }>('/productivity/notifications'),
      api.get<{ recent_topics: string[]; history: HistoryEvent[] }>('/productivity/history'),
      api.get<{ subjects: SubjectRow[] }>('/productivity/subjects-overview'),
    ]);
    setBookmarks(b);
    setNotifications(n.notifications);
    setRecentTopics(h.recent_topics);
    setHistory(h.history);
    setSubjects(s.subjects);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleAddBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim()) return;
    const created = await api.post<BookmarkItem>('/productivity/bookmarks', {
      title: bTitle,
      subject: bSubject || 'General',
      url_or_path: bUrl,
      item_type: bUrl.startsWith('http') ? 'link' : 'topic',
    });
    setBookmarks((prev) => [created, ...prev]);
    setBTitle('');
    setBSubject('');
    setBUrl('');
    showToast('Bookmark saved!', 'success');
    loadAll();
  };

  const handleDeleteBookmark = async (id: number) => {
    await api.delete(`/productivity/bookmarks/${id}`);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    loadAll();
  };

  const markRead = async (key: string) => {
    await api.post(`/productivity/notifications/${encodeURIComponent(key)}/read`);
    setNotifications((prev) => prev.map((n) => (n.key === key ? { ...n, is_read: true } : n)));
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await api.get<{ results: SearchHit[] }>(`/productivity/search?q=${encodeURIComponent(query.trim())}`);
    setSearchResults(res.results);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Productivity & Study Workspace</h1>
        <p className="text-sm opacity-70">
          Search saved materials, manage bookmarks, organize by subject, track notifications, and view learning history.
        </p>
      </div>

      {/* Unified Search */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 opacity-50" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes, documents, flashcards, AI tools, and bookmarks..."
              className="w-full rounded-xl bg-zinc-950 border border-white/10 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">
            Search
          </button>
        </form>
        {searchResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            {searchResults.map((hit, idx) => (
              <Link
                key={`${hit.type}-${hit.id}-${idx}`}
                to={hit.path}
                className="p-3 rounded-xl border border-white/10 bg-zinc-950/70 hover:border-indigo-500/40 text-xs"
              >
                <p className="font-semibold truncate">{hit.title}</p>
                <p className="opacity-65 capitalize">{hit.type.replace('_', ' ')} • {hit.subtitle}</p>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bookmarks */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-indigo-400" /> Personal Bookmarks
          </h2>
          <form onSubmit={handleAddBookmark} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Title" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input value={bSubject} onChange={(e) => setBSubject(e.target.value)} placeholder="Subject" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <input value={bUrl} onChange={(e) => setBUrl(e.target.value)} placeholder="URL or note link" className="rounded-lg bg-zinc-950 border border-white/10 px-2.5 py-1.5 text-xs" />
            <button type="submit" className="sm:col-span-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Save Bookmark
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {bookmarks.length === 0 ? (
              <p className="text-xs opacity-60 text-center py-6">No bookmarks saved yet.</p>
            ) : (
              bookmarks.map((bm) => (
                <div key={bm.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-950/60 border border-white/5 text-xs">
                  <div className="min-w-0">
                    {bm.url_or_path.startsWith('http') ? (
                      <a href={bm.url_or_path} target="_blank" rel="noreferrer" className="font-medium text-indigo-300 hover:underline truncate block">
                        {bm.title}
                      </a>
                    ) : (
                      <p className="font-medium truncate">{bm.title}</p>
                    )}
                    <p className="opacity-60">{bm.subject} • {bm.item_type}</p>
                  </div>
                  <button onClick={() => handleDeleteBookmark(bm.id)} className="text-rose-400 hover:text-rose-300 p-1" aria-label="Delete bookmark">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Notification Center */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" /> Notification Center
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs opacity-60 text-center py-10">You're all caught up! No urgent reminders.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.key}
                  className={`flex items-start justify-between gap-2 p-3 rounded-xl border text-xs ${
                    n.is_read ? 'opacity-50 border-white/5 bg-zinc-950/40' : 'border-amber-500/25 bg-amber-500/10'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{n.title}</p>
                    <p className="opacity-75 mt-0.5">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <button onClick={() => markRead(n.key)} className="p-1 rounded-lg bg-white/10 hover:bg-white/20" aria-label="Mark read">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Subject-wise Organization */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3">
        <h2 className="font-semibold flex items-center gap-2">
          <FolderKanban className="w-4 h-4 text-emerald-400" /> Subject-wise Organization
        </h2>
        {subjects.length === 0 ? (
          <p className="text-xs opacity-60">Start creating notes, quizzes, or study sessions to organize by subject.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {subjects.map((s) => (
              <div key={s.subject} className="rounded-xl border border-white/10 bg-zinc-950/60 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-sm text-indigo-300 truncate">{s.subject}</p>
                <p className="opacity-75">Notes: {s.notes} • Quizzes: {s.quizzes}</p>
                <p className="opacity-75">Assignments: {s.assignments} • Bookmarks: {s.bookmarks}</p>
                <p className="opacity-75">Focus Time: {s.study_minutes} min</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Studied & Learning History */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
        <h2 className="font-semibold flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-400" /> Recently Studied Topics & Learning History
        </h2>
        {recentTopics.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {recentTopics.map((t) => (
              <span key={t} className="px-2.5 py-1 rounded-full text-xs bg-indigo-500/15 border border-indigo-500/25 text-indigo-200">
                {t}
              </span>
            ))}
          </div>
        )}
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {history.length === 0 ? (
            <p className="text-xs opacity-60 py-6 text-center">No learning history yet.</p>
          ) : (
            history.map((h, i) => (
              <div key={`${h.type}-${i}`} className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950/50 border border-white/5 text-xs">
                <div>
                  <p className="font-medium">{h.title}</p>
                  <p className="opacity-60 capitalize">{h.detail}</p>
                </div>
                <span className="opacity-50">{h.timestamp.slice(0, 10)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
