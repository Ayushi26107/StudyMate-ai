import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { ChatMessage, ChatSession, DocumentItem, LLMStatus } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { loadAIPreferences } from '../utils/aiPrefs';

const MODES = [
  'Simple Explanation',
  'Detailed Explanation',
  'Exam Preparation',
  'Step-by-Step Learning',
  'Programming Tutor',
];

const THINKING_LEVELS = [
  { id: 'minimal', label: 'Instant' },
  { id: 'low', label: 'Fast' },
  { id: 'medium', label: 'Balanced' },
  { id: 'high', label: 'Deep Reasoning' },
];

export function AITutorPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const isLight = theme === 'light';

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('Detailed Explanation');
  const [thinkingLevel, setThinkingLevel] = useState('minimal');
  const [language, setLanguage] = useState(user?.preferred_language || 'English');
  const [difficulty, setDifficulty] = useState(user?.difficulty_level || 'Intermediate');
  const [webSearch, setWebSearch] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [listening, setListening] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingSentRef = useRef(false);

  const loadHistory = async () => {
    const [hist, status, docs] = await Promise.all([
      api.get<ChatSession[]>('/chat/history?session_type=tutor'),
      api.get<LLMStatus>('/chat/status'),
      api.get<DocumentItem[]>('/documents'),
    ]);
    setSessions(hist);
    setLlmStatus(status);
    setDocuments(docs);
    return hist;
  };

  useEffect(() => {
    loadHistory()
      .then((hist) => {
        const pendingPrompt = sessionStorage.getItem('studymate_pending_prompt');
        if (pendingPrompt && !pendingSentRef.current) {
          pendingSentRef.current = true;
          sessionStorage.removeItem('studymate_pending_prompt');
          setActiveSessionId(null);
          setMessages([]);
          void sendMessage(pendingPrompt);
        } else if (hist.length > 0 && activeSessionId === null) {
          setActiveSessionId(hist[0].id);
          setMessages(hist[0].messages || []);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: sending ? 'auto' : 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  const filteredSessions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sessions, searchTerm]);

  const selectSession = (s: ChatSession) => {
    if (sending) abortRef.current?.abort();
    setActiveSessionId(s.id);
    setMessages(s.messages || []);
  };

  const startNewChat = () => {
    if (sending) abortRef.current?.abort();
    setActiveSessionId(null);
    setMessages([]);
  };

  const startRename = (s: ChatSession, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(s.id);
    setEditingTitle(s.title);
  };

  const commitRename = async (id: number) => {
    const clean = editingTitle.trim();
    if (!clean) {
      setEditingId(null);
      return;
    }
    try {
      const updated = await api.patch<ChatSession>(`/chat/sessions/${id}`, { title: clean });
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: updated.title } : s)));
      showToast('Conversation renamed.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Rename failed.', 'error');
    } finally {
      setEditingId(null);
    }
  };

  const deleteSession = async (id: number) => {
    try {
      await api.delete(`/chat/sessions/${id}`);
      const updated = sessions.filter((s) => s.id !== id);
      setSessions(updated);
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
      }
      showToast('Chat session deleted.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete session', 'error');
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setSending(false);
    setStreamingId(null);
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice dictation is not supported in this browser.', 'error');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === 'Hindi' ? 'hi-IN' : language === 'Gujarati' ? 'gu-IN' : 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const lastIdx = ev.results.length - 1;
      const transcript = ev.results[lastIdx]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      showToast('Could not capture voice input.', 'error');
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleExportChat = async (format: 'pdf' | 'docx' | 'md') => {
    if (messages.length === 0) return;
    const activeTitle =
      sessions.find((s) => s.id === activeSessionId)?.title || 'StudyMate AI Conversation';
    const markdown = messages
      .map((m) => `### ${m.role === 'user' ? 'Student' : 'StudyMate AI'}\n\n${m.content}`)
      .join('\n\n---\n\n');
    try {
      if (format === 'md') {
        const blob = new Blob([`# ${activeTitle}\n\n${markdown}`], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${activeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48)}.md`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const endpoint = format === 'pdf' ? '/studio/export-pdf' : '/studio/export-docx';
        await api.postDownloadBlob(
          endpoint,
          { title: activeTitle, content: markdown },
          `${activeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48)}.${format}`
        );
      }
      showToast(`Exported conversation as ${format.toUpperCase()}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const sendMessage = async (rawText: string, options: { replaceLast?: boolean } = {}) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);

    const tempUserId = Date.now();
    const tempAssistantId = tempUserId + 1;
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      session_id: activeSessionId || 0,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    const optimisticAssistant: ChatMessage = {
      id: tempAssistantId,
      session_id: activeSessionId || 0,
      role: 'assistant',
      content: '',
      thinking_level: thinkingLevel,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => {
      const base = options.replaceLast ? prev.slice(0, Math.max(0, prev.length - 2)) : prev;
      return [...base, optimisticUser, optimisticAssistant];
    });
    setStreamingId(tempAssistantId);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let resolvedSessionId = activeSessionId;
      await api.streamChat(
        {
          message: text,
          session_id: activeSessionId,
          document_id: selectedDocId ? Number(selectedDocId) : null,
          use_documents: Boolean(selectedDocId),
          mode,
          language,
          difficulty,
          web_search: webSearch,
          model: loadAIPreferences().model,
          thinking_level: thinkingLevel,
          replace_last: Boolean(options.replaceLast),
        },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            if (controller.signal.aborted) return;
            resolvedSessionId = meta.session_id;
            setActiveSessionId(meta.session_id);
          },
          onDelta: (chunk) => {
            if (controller.signal.aborted) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          onDone: (data) => {
            if (controller.signal.aborted) return;
            const finalMsg = data.assistant_message as ChatMessage;
            resolvedSessionId = data.session_id;
            setActiveSessionId(data.session_id);
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? finalMsg : m))
            );
          },
        }
      );

      if (!controller.signal.aborted && resolvedSessionId) {
        const hist = await api.get<ChatSession[]>('/chat/history?session_type=tutor');
        setSessions(hist);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        if (abortRef.current === controller) {
          setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId || m.content.trim().length > 0));
        }
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId));
        setInput(text);
        showToast(err?.message || 'Failed to get AI response', 'error');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSending(false);
        setStreamingId(null);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleRegenerate = () => {
    if (sending) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser) {
      const lastIsAssistant = messages[messages.length - 1]?.role === 'assistant';
      void sendMessage(lastUser.content, { replaceLast: lastIsAssistant });
    }
  };

  const lastAssistantIdx = messages.reduce(
    (acc, m, idx) => (m.role === 'assistant' ? idx : acc),
    -1
  );

  const inputBg = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-zinc-950 border-white/10 text-zinc-100';

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] min-h-[540px] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight">AI Tutor</h1>
            <span className="text-xs font-mono opacity-55">
              {loadAIPreferences().model || llmStatus?.model || 'gemini-3.5-flash-lite'}
            </span>
          </div>
          <p className="text-xs opacity-65">
            Conversational tutoring, coding help, live Web Research, voice input, and English, Hindi, or Gujarati explanations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleExportChat('pdf')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-700' : 'border-white/10 hover:bg-white/10 text-zinc-300'
                }`}
                title="Export chat as PDF"
              >
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
              <button
                type="button"
                onClick={() => void handleExportChat('docx')}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-700' : 'border-white/10 hover:bg-white/10 text-zinc-300'
                }`}
                title="Export chat as Word DOCX"
              >
                DOCX
              </button>
              <button
                type="button"
                onClick={() => void handleExportChat('md')}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-700' : 'border-white/10 hover:bg-white/10 text-zinc-300'
                }`}
                title="Export chat as Markdown"
              >
                MD
              </button>
            </div>
          )}
          <button
            onClick={startNewChat}
            className="glow-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> New Chat
          </button>
        </div>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
        {/* Searchable + Renameable History Sidebar */}
        <div className="glass-card rounded-2xl p-3 flex flex-col gap-2 min-h-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search conversations..."
              className={`w-full rounded-xl border pl-8 pr-3 py-1.5 text-xs focus:outline-none ${inputBg}`}
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 min-h-0 pr-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-50 px-2 pt-1">
              Conversations ({filteredSessions.length})
            </p>
            {filteredSessions.length === 0 ? (
              <p className="text-xs opacity-55 px-2 py-4">
                {searchTerm ? 'No matching chats.' : 'No past conversations yet.'}
              </p>
            ) : (
              filteredSessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => editingId !== s.id && selectSession(s)}
                  className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl cursor-pointer text-xs transition-colors ${
                    activeSessionId === s.id
                      ? 'accent-active'
                      : isLight
                        ? 'hover:bg-slate-100 text-slate-700'
                        : 'hover:bg-white/5 opacity-80'
                  }`}
                >
                  {editingId === s.id ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(s.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className={`flex-1 min-w-0 rounded border px-1.5 py-0.5 text-xs ${inputBg}`}
                      />
                      <button
                        type="button"
                        onClick={() => void commitRename(s.id)}
                        className="text-emerald-400 hover:text-emerald-300"
                        aria-label="Save title"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="opacity-60 hover:opacity-100"
                        aria-label="Cancel rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 truncate min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => startRename(s, e)}
                          className="p-0.5 hover:opacity-100 opacity-75"
                          aria-label="Rename session"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteSession(s.id);
                          }}
                          className="p-0.5 text-rose-400 hover:text-rose-300"
                          aria-label="Delete session"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-3 glass-card rounded-2xl flex flex-col overflow-hidden min-h-0">
          {/* Controls — clean single-line strip */}
          <div className={`px-3 py-2 border-b flex items-center gap-2 overflow-x-auto shrink-0 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              aria-label="Explanation mode"
              className={`rounded-lg border px-2.5 py-1.5 text-xs shrink-0 ${inputBg}`}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setWebSearch((w) => !w)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shrink-0 transition-all ${
                webSearch
                  ? 'accent-active shadow-sm'
                  : isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100'
                    : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-zinc-100'
              }`}
              title="Toggle live Google Search grounding with web citations"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web Research</span>
            </button>

            <select
              value={thinkingLevel}
              onChange={(e) => setThinkingLevel(e.target.value)}
              aria-label="Thinking depth"
              className={`rounded-lg border px-2.5 py-1.5 text-xs shrink-0 ${inputBg}`}
            >
              {THINKING_LEVELS.map((t) => (
                <option key={t.id} value={t.id}>
                  Thinking: {t.label}
                </option>
              ))}
            </select>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Language"
              className={`rounded-lg border px-2.5 py-1.5 text-xs shrink-0 ${inputBg}`}
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Gujarati">Gujarati (ગુજરાતી)</option>
            </select>

            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              aria-label="Difficulty"
              className={`rounded-lg border px-2.5 py-1.5 text-xs shrink-0 ${inputBg}`}
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              aria-label="Attached document"
              className={`rounded-lg border px-2.5 py-1.5 text-xs max-w-[140px] shrink-0 ${inputBg}`}
            >
              <option value="">No File</option>
              {documents.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.original_filename}
                </option>
              ))}
            </select>

            <div className="ml-auto shrink-0">
              <InlineFileUpload
                compact
                label="Attach"
                onUploaded={(doc) => {
                  setDocuments((prev) => [doc, ...prev]);
                  setSelectedDocId(String(doc.id));
                }}
              />
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-5">
                <div className="w-14 h-14 rounded-2xl accent-icon-bg flex items-center justify-center text-white">
                  <Brain className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-lg font-bold">How can I help you learn today?</p>
                  <p className="text-xs opacity-65 mt-1 max-w-md">
                    Ask anything across subjects, toggle <strong>Web Research</strong> for cited live answers, attach files, or switch between English, Hindi, and Gujarati.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                  {[
                    'Explain Laplace Transform with a worked example',
                    'Compare TCP vs UDP in a table with real-world uses',
                    'Walk me through Binary Search step-by-step in Python',
                    'Quiz me with 3 conceptual questions on DBMS 3NF',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendMessage(chip)}
                      className={`text-left text-xs px-3.5 py-2.5 rounded-xl border transition-all ${
                        isLight
                          ? 'border-slate-200 bg-slate-50 hover:bg-indigo-50/70'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => {
                const isStreamingThis = m.id === streamingId;
                const isLastAssistant = idx === lastAssistantIdx && !sending;
                return (
                  <div
                    key={m.id}
                    className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {m.role === 'assistant' && (
                      <div className="w-7 h-7 rounded-lg accent-icon-bg flex items-center justify-center text-white shrink-0 mt-1">
                        <Brain className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div className={`max-w-[85%] space-y-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          m.role === 'user'
                            ? 'glow-btn whitespace-pre-wrap'
                            : isLight
                              ? 'bg-slate-50 border border-slate-200 text-slate-900'
                              : 'bg-zinc-900/90 border border-white/10 text-zinc-100'
                        }`}
                      >
                        {m.role === 'user' ? (
                          m.content
                        ) : m.content ? (
                          <>
                            <MarkdownRenderer content={m.content} />
                            {isStreamingThis && (
                              <span className="inline-block w-2 h-4 animate-pulse align-middle ml-0.5 rounded-sm" style={{ backgroundColor: 'var(--accent-from)' }} />
                            )}
                          </>
                        ) : (
                          <div className="flex items-center gap-2 text-xs opacity-70 py-1">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent-text)' }} />
                            <span>{webSearch ? 'Searching the web & reasoning...' : 'Thinking deeply...'}</span>
                          </div>
                        )}
                      </div>

                      {/* Grounded Web Research Citations */}
                      {m.role === 'assistant' && m.web_sources && m.web_sources.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {m.web_sources.map((src, i) => (
                            <a
                              key={`${src.url}-${i}`}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                                isLight
                                  ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                                  : 'border-sky-400/25 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                              }`}
                            >
                              <Globe className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[180px]">{src.title || src.url.replace(/^https?:\/\//, '')}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                            </a>
                          ))}
                        </div>
                      )}

                      {m.role === 'assistant' && !isStreamingThis && m.content && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(m.content);
                              showToast('Answer copied!', 'info');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] opacity-60 hover:opacity-100 px-1.5 py-0.5 rounded-md transition-opacity"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                          {isLastAssistant && (
                            <button
                              type="button"
                              onClick={handleRegenerate}
                              className="inline-flex items-center gap-1 text-[11px] opacity-60 hover:opacity-100 px-1.5 py-0.5 rounded-md transition-opacity"
                            >
                              <RotateCcw className="w-3 h-3" /> Regenerate
                            </button>
                          )}
                        </div>
                      )}

                      {isLastAssistant && m.follow_ups && m.follow_ups.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {m.follow_ups.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => void sendMessage(q)}
                              className="accent-badge text-left text-xs px-3 py-1.5 rounded-xl transition-opacity hover:opacity-90"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className={`p-3 border-t flex gap-2 items-end ${isLight ? 'border-slate-200' : 'border-white/10'}`}
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={listening ? 'Listening... click to stop' : 'Speak your question'}
              className={`p-2.5 rounded-lg border transition-colors shrink-0 ${
                listening
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-400'
                  : isLight
                    ? 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    : 'border-white/10 bg-zinc-950 text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                listening
                  ? 'Listening to your voice...'
                  : webSearch
                    ? 'Ask a live web research question... (Enter to send)'
                    : 'Ask anything... (Enter to send, Shift+Enter for new line)'
              }
              className={`flex-1 resize-none rounded-lg border px-4 py-2.5 text-sm focus:outline-none max-h-36 ${inputBg}`}
            />
            {sending ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium flex items-center gap-2 shrink-0 whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" /> Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="glow-btn px-4 py-2.5 rounded-lg disabled:opacity-50 text-sm font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
