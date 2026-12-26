import React, { useEffect, useState } from 'react';
import { Loader2, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { ChatMessage, ChatSession, DocumentItem, LLMStatus } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

const MODES = [
  'Simple Explanation',
  'Detailed Explanation',
  'Exam Preparation',
  'Step-by-Step Learning',
  'Programming Tutor',
];

export function AITutorPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('Simple Explanation');
  const [language, setLanguage] = useState(user?.preferred_language || 'English');
  const [difficulty, setDifficulty] = useState(user?.difficulty_level || 'Intermediate');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);

  const loadHistory = async () => {
    const [hist, status, docs] = await Promise.all([
      api.get<ChatSession[]>('/chat/history?session_type=tutor'),
      api.get<LLMStatus>('/chat/status'),
      api.get<DocumentItem[]>('/documents'),
    ]);
    setSessions(hist);
    setLlmStatus(status);
    setDocuments(docs);
    if (hist.length > 0 && activeSessionId === null) {
      setActiveSessionId(hist[0].id);
      setMessages(hist[0].messages || []);
    }
  };

  useEffect(() => {
    loadHistory().catch(() => {});
  }, []);

  const selectSession = (s: ChatSession) => {
    setActiveSessionId(s.id);
    setMessages(s.messages || []);
  };

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);

    const optimisticUser: ChatMessage = {
      id: Date.now(),
      session_id: activeSessionId || 0,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.post<{ session_id: number; assistant_message: ChatMessage }>('/chat', {
        message: text,
        session_id: activeSessionId,
        document_id: selectedDocId ? Number(selectedDocId) : null,
        use_documents: Boolean(selectedDocId),
        mode,
        language,
        difficulty,
      });
      setActiveSessionId(res.session_id);
      setMessages((prev) => [...prev, res.assistant_message]);
      const hist = await api.get<ChatSession[]>('/chat/history?session_type=tutor');
      setSessions(hist);
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(text);
      showToast(err?.message || 'Failed to get AI response', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Intelligent AI Tutor</h1>
          <p className="text-sm opacity-70">Ask academic questions in English, Hindi, or Gujarati.</p>
        </div>
        <button
          onClick={startNewChat}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> New Chat
        </button>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 h-[calc(100vh-15rem)] min-h-[500px]">
        {/* History Sidebar */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-3 overflow-y-auto space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-50 px-2 py-1">
            Conversation History
          </p>
          {sessions.length === 0 ? (
            <p className="text-xs opacity-60 px-2 py-4">No past conversations yet.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => selectSession(s)}
                className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer text-sm transition-colors ${
                  activeSessionId === s.id
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/25'
                    : 'hover:bg-white/5 opacity-80'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{s.title}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSession(s.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-rose-400 hover:text-rose-300"
                  aria-label="Delete session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-3 rounded-2xl border border-white/10 bg-zinc-900/50 flex flex-col overflow-hidden">
          {/* Controls */}
          <div className="p-3 border-b border-white/10 flex flex-wrap gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs"
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  Mode: {m}
                </option>
              ))}
            </select>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs"
            >
              <option value="English">Language: English</option>
              <option value="Hindi">Language: Hindi</option>
              <option value="Gujarati">Language: Gujarati</option>
            </select>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs"
            >
              <option value="Beginner">Level: Beginner</option>
              <option value="Intermediate">Level: Intermediate</option>
              <option value="Advanced">Level: Advanced</option>
            </select>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs max-w-[180px]"
            >
              <option value="">No Attached File</option>
              {documents.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  File: {d.original_filename}
                </option>
              ))}
            </select>
            <InlineFileUpload
              compact
              label="Attach File"
              onUploaded={(doc) => {
                setDocuments((prev) => [doc, ...prev]);
                setSelectedDocId(String(doc.id));
              }}
            />
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center opacity-60 px-6">
                <MessageSquare className="w-10 h-10 mb-3 text-indigo-400" />
                <p className="font-medium">Start a study conversation</p>
                <p className="text-xs mt-1 max-w-md">
                  Ask about algorithms, calculus, physics, DBMS, or paste code for a step-by-step walkthrough.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-indigo-600 text-white whitespace-pre-wrap'
                        : 'bg-zinc-800/80 border border-white/10 text-zinc-100'
                    }`}
                  >
                    {m.role === 'user' ? m.content : <MarkdownRenderer content={m.content} />}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-2 text-xs opacity-70">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                <span>StudyMate AI is thinking...</span>
              </div>
            )}
          </div>

          {/* Input */}
          <form onSubmit={handleSend} className="p-3 border-t border-white/10 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask any academic question..."
              className="flex-1 rounded-xl bg-zinc-950 border border-white/10 px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
