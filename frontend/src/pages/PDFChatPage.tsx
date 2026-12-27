import React, { useEffect, useRef, useState } from 'react';
import { BookMarked, Brain, Copy, FileText, Loader2, Send, Square } from 'lucide-react';
import { api } from '../services/api';
import { ChatMessage, DocumentItem, LLMStatus, SourceCitation } from '../types';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { loadAIPreferences } from '../utils/aiPrefs';

export function PDFChatPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('all');
  const [language, setLanguage] = useState('English');
  const [thinkingLevel, setThinkingLevel] = useState('minimal');
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<DocumentItem[]>('/documents'),
      api.get<LLMStatus>('/chat/status'),
    ]).then(([docs, status]) => {
      setDocuments(docs);
      setLlmStatus(status);
    });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: sending ? 'auto' : 'smooth' });
  }, [messages, sending]);

  const stopStreaming = () => {
    abortRef.current?.abort();
    setSending(false);
    setStreamingId(null);
  };

  const askQuestion = async (rawQuestion: string) => {
    if (!rawQuestion.trim() || sending) return;
    if (documents.length === 0) {
      showToast('Upload at least one PDF, DOCX, or TXT document first.', 'error');
      return;
    }

    const question = rawQuestion.trim();
    setInput('');
    setSending(true);

    const tempUserId = Date.now();
    const tempAssistantId = tempUserId + 1;
    const userMsg: ChatMessage = {
      id: tempUserId,
      session_id: sessionId || 0,
      role: 'user',
      content: question,
      created_at: new Date().toISOString(),
    };
    const assistantMsg: ChatMessage = {
      id: tempAssistantId,
      session_id: sessionId || 0,
      role: 'assistant',
      content: '',
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreamingId(tempAssistantId);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.streamChat(
        {
          message: question,
          session_id: sessionId,
          document_id: selectedDocId === 'all' ? null : Number(selectedDocId),
          use_documents: true,
          mode: 'Detailed Explanation',
          language,
          difficulty: 'Intermediate',
          model: loadAIPreferences().model,
          thinking_level: thinkingLevel,
        },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            setSessionId(meta.session_id);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, sources_json: (meta.sources_json as SourceCitation[] | null) ?? null }
                  : m
              )
            );
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          onDone: (data) => {
            setSessionId(data.session_id);
            const finalMsg = data.assistant_message as ChatMessage;
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? finalMsg : m))
            );
          },
        }
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId || m.content.trim().length > 0));
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId));
        setInput(question);
        showToast(err?.message || 'RAG query failed.', 'error');
      }
    } finally {
      abortRef.current = null;
      setSending(false);
      setStreamingId(null);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(input);
  };

  const lastAssistantIdx = messages.reduce(
    (acc, m, idx) => (m.role === 'assistant' ? idx : acc),
    -1
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Chat With PDF (RAG)</h1>
        <p className="text-sm opacity-70">
          Streaming answers grounded in your uploaded documents with page citations and follow-up prompts.
        </p>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 flex flex-col h-[calc(100vh-15rem)] min-h-[500px] overflow-hidden">
        <div className="p-3 border-b border-white/10 flex flex-wrap items-center gap-3">
          <select
            value={selectedDocId}
            onChange={(e) => {
              setSelectedDocId(e.target.value);
              setSessionId(null);
              setMessages([]);
            }}
            className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs min-w-[220px]"
          >
            <option value="all">All Uploaded Documents ({documents.length})</option>
            {documents.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.original_filename} ({d.page_count} pages)
              </option>
            ))}
          </select>

          <select
            value={thinkingLevel}
            onChange={(e) => setThinkingLevel(e.target.value)}
            aria-label="Thinking depth"
            className="rounded-lg bg-zinc-950 border border-indigo-500/40 px-3 py-1.5 text-xs text-indigo-200"
          >
            <option value="minimal">Thinking: Instant</option>
            <option value="low">Thinking: Fast</option>
            <option value="medium">Thinking: Balanced</option>
            <option value="high">Thinking: Deep Reasoning</option>
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-lg bg-zinc-950 border border-white/10 px-3 py-1.5 text-xs"
          >
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Gujarati">Gujarati</option>
          </select>

          <InlineFileUpload
            compact
            label="Upload Study File"
            onUploaded={(doc) => {
              setDocuments((prev) => [doc, ...prev]);
              setSelectedDocId(String(doc.id));
              setSessionId(null);
              setMessages([]);
            }}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <p className="font-semibold text-base">Ask anything about your study materials</p>
                <p className="text-xs opacity-65 mt-1 max-w-md">
                  {documents.length === 0
                    ? 'Click "Upload Study File" above to upload a PDF, DOCX, TXT, MD, or CSV file first.'
                    : 'StudyMate AI retrieves the most relevant chunks and cites exact document names & page numbers.'}
                </p>
              </div>
              {documents.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                  {[
                    'Summarize the entire document',
                    'List all key formulas and definitions',
                    'What are the most important exam questions?',
                    'Explain the main concepts simply',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => askQuestion(chip)}
                      className="text-left text-xs px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-indigo-500/15 hover:border-indigo-500/35 transition-all"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((m, idx) => {
              const isStreamingThis = m.id === streamingId;
              const isLastAssistant = idx === lastAssistantIdx && !sending;
              return (
                <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.role === 'assistant' && (
                    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shrink-0 mt-1">
                      <Brain className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="max-w-[85%] space-y-2">
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white whitespace-pre-wrap shadow-md shadow-indigo-500/20'
                          : 'bg-zinc-900/90 border border-white/10 text-zinc-100'
                      }`}
                    >
                      {m.role === 'user' ? (
                        m.content
                      ) : m.content ? (
                        <>
                          <MarkdownRenderer content={m.content} />
                          {isStreamingThis && (
                            <span className="inline-block w-2 h-4 bg-indigo-400 animate-pulse align-middle ml-0.5 rounded-sm" />
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2 text-xs opacity-70 py-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                          <span>Searching document chunks & synthesizing answer...</span>
                        </div>
                      )}
                    </div>
                    {m.role === 'assistant' && !isStreamingThis && m.content && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(m.content);
                          showToast('Answer copied!', 'info');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] opacity-55 hover:opacity-100 px-1.5 py-0.5 rounded-md transition-opacity"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    )}
                    {isLastAssistant && m.follow_ups && m.follow_ups.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {m.follow_ups.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => askQuestion(q)}
                            className="text-left text-xs px-3 py-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200 transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.sources_json && m.sources_json.length > 0 && (
                      <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3 space-y-1.5">
                        <p className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
                          <BookMarked className="w-3.5 h-3.5" /> Source Citations
                        </p>
                        {m.sources_json.map((src, sIdx) => (
                          <div key={sIdx} className="text-xs opacity-80 border-t border-white/5 pt-1.5">
                            <span className="font-medium text-indigo-300">
                              {src.document_name} — Page {src.page_number}
                            </span>{' '}
                            <span className="opacity-60">(relevance {Math.round(src.score * 100)}%)</span>
                            <p className="opacity-70 mt-0.5 line-clamp-2">{src.snippet}</p>
                          </div>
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

        <form onSubmit={handleSend} className="p-3 border-t border-white/10 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question grounded in your uploaded documents..."
            className="flex-1 rounded-xl bg-zinc-950 border border-white/10 px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
          />
          {sending ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium flex items-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2"
            >
              <Send className="w-4 h-4" /> Ask
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
