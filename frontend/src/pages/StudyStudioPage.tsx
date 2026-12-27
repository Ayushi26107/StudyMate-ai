import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileImage,
  FileSpreadsheet,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquare,
  Moon,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  UploadCloud,
  X,
  XCircle,
  Zap,
  ZoomIn,
  ZoomOut,
  Calculator,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import {
  ChatMessage,
  DocumentItem,
  LLMStatus,
  SourceCitation,
  StudioQuizPack,
} from '../types';
import {
  AIPreferences,
  getEffectiveThinkingLevel,
  loadAIPreferences,
  saveAIPreferences,
  StudioThinkingLevel,
} from '../utils/aiPrefs';

type WorkspaceTab = 'deep_notes' | 'feynman' | 'quiz_flashcards' | 'solver' | 'chat';

const ACCEPTED_TYPES = '.pdf,.doc,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp';
const IMAGE_TYPES = new Set(['png', 'jpg', 'jpeg', 'webp']);

const STUDIO_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  placeholder: string;
}> = [
  {
    id: 'deep_notes',
    label: 'Deep Notes',
    shortLabel: 'Notes',
    icon: BookOpen,
    description: 'Master study guide with headings, bold terms, analogies, comparison tables & visual breakdown.',
    placeholder: 'Optional focus topic or chapter (leave blank to synthesize all selected files)...',
  },
  {
    id: 'feynman',
    label: 'Feynman Explain',
    shortLabel: 'Feynman',
    icon: Lightbulb,
    description: 'Simple everyday intuition first, then exact exam-ready technical definitions and formulas.',
    placeholder: 'Optional concept to simplify (leave blank to explain core ideas from your files)...',
  },
  {
    id: 'quiz_flashcards',
    label: 'Quiz & Flashcards',
    shortLabel: 'Quiz',
    icon: Layers,
    description: 'Clickable active-recall flip cards and exam-grade MCQs with instant score tracking.',
    placeholder: 'Optional focus area for questions (leave blank to test all selected files)...',
  },
  {
    id: 'solver',
    label: 'Step-by-Step Solver',
    shortLabel: 'Solver',
    icon: Calculator,
    description: 'Complete derivations for math, code & logic problems with exam trap warnings.',
    placeholder: 'Paste a problem, equation, or ask to solve problems from the attached PDF/image...',
  },
  {
    id: 'chat',
    label: 'Grounded Chat',
    shortLabel: 'Chat',
    icon: MessageSquare,
    description: 'Multi-document Q&A with page citations and clearly labeled "Beyond your notes" insights.',
    placeholder: 'Ask a follow-up question across your selected study materials...',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadMarkdown(title: string, content: string) {
  const safeName = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'studymate_notes'}.md`;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface TextModeOutput {
  content: string;
  followUps: string[];
  sources: SourceCitation[];
  model?: string;
}

export function StudyStudioPage() {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const isLight = theme === 'light';

  // Backend & AI prefs
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [prefs, setPrefs] = useState<AIPreferences>(() => loadAIPreferences());
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Mobile pane toggle
  const [mobilePane, setMobilePane] = useState<'viewer' | 'workspace'>('workspace');

  // Documents & selection
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [activeDocId, setActiveDocId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live preview state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState(1);

  // Right workspace tabs & outputs
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('deep_notes');
  const [promptInputs, setPromptInputs] = useState<Record<'deep_notes' | 'feynman' | 'quiz_flashcards' | 'solver', string>>({
    deep_notes: '',
    feynman: '',
    quiz_flashcards: '',
    solver: '',
  });
  const [textOutputs, setTextOutputs] = useState<Record<'deep_notes' | 'feynman' | 'solver', TextModeOutput | null>>({
    deep_notes: null,
    feynman: null,
    solver: null,
  });
  const [quizPack, setQuizPack] = useState<StudioQuizPack | null>(null);
  const [streamingMode, setStreamingMode] = useState<string | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  // Flashcards interactive state
  const [cardIndex, setCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // MCQ interactive state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});

  // Grounded chat state
  const [chatSessionId, setChatSessionId] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatStreamingText, setChatStreamingText] = useState('');
  const [chatPendingSources, setChatPendingSources] = useState<SourceCitation[] | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) || null,
    [documents, activeDocId]
  );

  const updatePrefs = (next: Partial<AIPreferences>) => {
    setPrefs((prev) => {
      const merged = { ...prev, ...next };
      saveAIPreferences(merged);
      return merged;
    });
  };

  const loadDocuments = useCallback(async () => {
    try {
      const docs = await api.get<DocumentItem[]>('/documents');
      setDocuments(docs);
      if (docs.length > 0) {
        setActiveDocId((prev) => (prev && docs.some((d) => d.id === prev) ? prev : docs[0].id));
        setSelectedDocIds((prev) => {
          const valid = prev.filter((id) => docs.some((d) => d.id === id));
          return valid.length > 0 ? valid : [docs[0].id];
        });
      } else {
        setActiveDocId(null);
        setSelectedDocIds([]);
      }
    } catch {
      // handled silently on initial mount
    }
  }, []);

  useEffect(() => {
    api.get<LLMStatus>('/chat/status').then(setLlmStatus).catch(() => {});
    loadDocuments();
  }, [loadDocuments]);

  // Fetch authenticated live preview for active doc
  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;

    const loadPreview = async () => {
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return null;
      });
      setPreviewText('');
      setPreviewError(null);
      setImageZoom(1);

      if (!activeDoc) return;
      setPreviewLoading(true);
      try {
        const isImg = IMAGE_TYPES.has(activeDoc.file_type.toLowerCase());
        const isPdf = activeDoc.file_type.toLowerCase() === 'pdf';
        if (isImg || isPdf) {
          const blob = await api.fetchBlob(`/documents/${activeDoc.id}/raw`);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          revokedUrl = url;
          setPreviewUrl(url);
        } else {
          const detail = await api.get<{ chunks?: Array<{ page_number: number; content: string }> }>(
            `/documents/${activeDoc.id}`
          );
          if (cancelled) return;
          const joined = (detail.chunks || [])
            .map((c) => `— Page ${c.page_number} —\n${c.content}`)
            .join('\n\n');
          setPreviewText(joined || 'No text preview available.');
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : 'Preview could not be loaded.');
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };

    loadPreview();
    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [activeDoc]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, chatStreamingText, activeTab]);

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    const newlyUploaded: DocumentItem[] = [];
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const doc = await api.post<DocumentItem>('/documents/upload', fd);
        newlyUploaded.push(doc);
      }
      if (newlyUploaded.length > 0) {
        setDocuments((prev) => [...newlyUploaded.reverse(), ...prev]);
        setSelectedDocIds((prev) => Array.from(new Set([...prev, ...newlyUploaded.map((d) => d.id)])));
        setActiveDocId(newlyUploaded[0].id);
        showToast(
          newlyUploaded.length === 1
            ? `Added "${newlyUploaded[0].original_filename}"`
            : `Added ${newlyUploaded.length} study files`,
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDoc = async (docId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.delete(`/documents/${docId}`);
      const nextDocs = documents.filter((d) => d.id !== docId);
      setDocuments(nextDocs);
      setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
      if (activeDocId === docId) {
        setActiveDocId(nextDocs[0]?.id ?? null);
      }
      showToast('File removed from studio.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete file.', 'error');
    }
  };

  const toggleSelectDoc = (docId: number) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleStopStream = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setStreamingMode(null);
  };

  const runTextMode = async (mode: 'deep_notes' | 'feynman' | 'solver', customPrompt?: string) => {
    const prompt = (customPrompt ?? promptInputs[mode]).trim();
    if (selectedDocIds.length === 0 && !prompt) {
      showToast('Select at least one file or enter a topic/problem first.', 'info');
      return;
    }

    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    setActiveTab(mode);
    setMobilePane('workspace');
    setStreamingMode(mode);
    setTextOutputs((prev) => ({
      ...prev,
      [mode]: { content: '', followUps: [], sources: [], model: prefs.model },
    }));

    try {
      let accumulated = '';
      await api.streamStudio(
        {
          mode,
          document_ids: selectedDocIds,
          prompt,
          model: prefs.model,
          thinking_level: getEffectiveThinkingLevel(prefs),
        },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            setTextOutputs((prev) => ({
              ...prev,
              [mode]: {
                content: accumulated,
                followUps: [],
                sources: (meta.sources_json as SourceCitation[]) || [],
                model: prefs.model,
              },
            }));
          },
          onDelta: (chunk) => {
            accumulated += chunk;
            setTextOutputs((prev) => ({
              ...prev,
              [mode]: {
                content: accumulated,
                followUps: prev[mode]?.followUps || [],
                sources: prev[mode]?.sources || [],
                model: prev[mode]?.model || prefs.model,
              },
            }));
          },
          onDone: (data) => {
            setTextOutputs((prev) => ({
              ...prev,
              [mode]: {
                content: data.content || accumulated,
                followUps: data.follow_ups || [],
                sources: (data.sources_json as SourceCitation[]) || prev[mode]?.sources || [],
                model: data.model || prefs.model,
              },
            }));
          },
        }
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast(err instanceof Error ? err.message : 'Generation failed.', 'error');
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
        setStreamingMode(null);
      }
    }
  };

  const runQuizFlashcardsMode = async (customPrompt?: string) => {
    const prompt = (customPrompt ?? promptInputs.quiz_flashcards).trim();
    if (selectedDocIds.length === 0 && !prompt) {
      showToast('Select at least one file or enter a focus topic first.', 'info');
      return;
    }

    setActiveTab('quiz_flashcards');
    setMobilePane('workspace');
    setQuizLoading(true);
    try {
      const pack = await api.post<StudioQuizPack>('/studio/generate', {
        mode: 'quiz_flashcards',
        document_ids: selectedDocIds,
        prompt,
        model: prefs.model,
        thinking_level: getEffectiveThinkingLevel(prefs),
        flashcard_count: 6,
        mcq_count: 5,
      });
      setQuizPack(pack);
      setCardIndex(0);
      setIsCardFlipped(false);
      setSelectedAnswers({});
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate interactive pack.', 'error');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleExportPdf = async (mode: 'deep_notes' | 'feynman' | 'solver') => {
    const out = textOutputs[mode];
    if (!out?.content) return;
    const modeLabel = mode === 'deep_notes' ? 'Deep Notes' : mode === 'feynman' ? 'Feynman Explanation' : 'Step-by-Step Solution';
    const docTitle = activeDoc ? activeDoc.original_filename.replace(/\.[^.]+$/, '') : 'Study Guide';
    const fullTitle = `${docTitle} — ${modeLabel}`;

    setExportingPdf(true);
    try {
      await api.postDownloadBlob(
        '/studio/export-pdf',
        {
          title: fullTitle,
          subtitle: `Generated by Studymate-AI • ${new Date().toLocaleDateString()}`,
          content: out.content,
        },
        `${fullTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60)}.pdf`
      );
      showToast('PDF downloaded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportFormat = async (mode: 'deep_notes' | 'feynman' | 'solver', format: 'docx' | 'txt') => {
    const out = textOutputs[mode];
    if (!out?.content) return;
    const modeLabel = mode === 'deep_notes' ? 'Deep Notes' : mode === 'feynman' ? 'Feynman Explanation' : 'Step-by-Step Solution';
    const docTitle = activeDoc ? activeDoc.original_filename.replace(/\.[^.]+$/, '') : 'Study Guide';
    const fullTitle = `${docTitle} — ${modeLabel}`;

    try {
      await api.postDownloadBlob(
        format === 'docx' ? '/studio/export-docx' : '/studio/export-txt',
        {
          title: fullTitle,
          subtitle: `Generated by StudyMate AI • ${new Date().toLocaleDateString()}`,
          content: out.content,
        },
        `${fullTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60)}.${format}`
      );
      showToast(`${format.toUpperCase()} downloaded!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `${format.toUpperCase()} export failed.`, 'error');
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleFollowUpClick = (followUp: string) => {
    setActiveTab('chat');
    void sendChatMessage(followUp);
  };

  const sendChatMessage = async (rawText?: string) => {
    const text = (rawText ?? chatInput).trim();
    if (!text || chatStreaming) return;
    if (!rawText) setChatInput('');

    const optimisticUser: ChatMessage = {
      id: Date.now(),
      session_id: chatSessionId || 0,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, optimisticUser]);
    setChatStreaming(true);
    setChatStreamingText('');
    setChatPendingSources(null);

    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      await api.streamChat(
        {
          session_id: chatSessionId,
          message: text,
          use_documents: selectedDocIds.length > 0,
          document_ids: selectedDocIds,
          mode: 'Deep Notes',
          model: prefs.model,
          thinking_level: getEffectiveThinkingLevel(prefs),
        },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            setChatSessionId(meta.session_id);
            setChatPendingSources((meta.sources_json as SourceCitation[]) || null);
          },
          onDelta: (chunk) => setChatStreamingText((prev) => prev + chunk),
          onDone: (data) => {
            setChatSessionId(data.session_id);
            const msg = data.assistant_message as ChatMessage;
            setChatMessages((prev) => [...prev, msg]);
            setChatStreamingText('');
            setChatPendingSources(null);
          },
        }
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast(err instanceof Error ? err.message : 'Chat request failed.', 'error');
      }
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
        setChatStreaming(false);
        setChatStreamingText('');
      }
    }
  };

  const mcqScore = useMemo(() => {
    if (!quizPack) return { answered: 0, correct: 0, total: 0 };
    const total = quizPack.mcqs.length;
    let answered = 0;
    let correct = 0;
    quizPack.mcqs.forEach((q, idx) => {
      const picked = selectedAnswers[idx];
      if (picked !== undefined) {
        answered += 1;
        if (picked.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()) {
          correct += 1;
        }
      }
    });
    return { answered, correct, total };
  }, [quizPack, selectedAnswers]);

  const surfaceClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-zinc-900/60 border-white/10 text-zinc-100';
  const subtleClass = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-600'
    : 'bg-zinc-950/60 border-white/10 text-zinc-400';

  const currentTabMeta = STUDIO_TABS.find((t) => t.id === activeTab) || STUDIO_TABS[0];
  const currentCard = quizPack?.flashcards[cardIndex];

  return (
    <div className="space-y-4">
      <LLMConfigBanner status={llmStatus} />

      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
              <span className="inline-flex w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white items-center justify-center shadow-md shadow-indigo-500/25">
                <Brain className="w-4 h-4" />
              </span>
              Studymate-AI Studio
            </h1>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                prefs.model === 'gemini-helium'
                  ? isLight
                    ? 'bg-violet-50 border-violet-200 text-violet-700'
                    : 'bg-violet-500/15 border-violet-400/30 text-violet-200'
                  : isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
              }`}
            >
              {prefs.model === 'gemini-helium' ? <Sparkles className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
              {prefs.model === 'gemini-helium' ? 'Helium Reasoning' : 'Flash Lite'}
              {prefs.thinkingEnabled ? ` • Thinking (${prefs.thinkingLevel})` : ''}
            </span>
          </div>
          <p className={`text-xs sm:text-sm mt-0.5 ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
            Split-screen multimodal workspace for PDFs, handwritten notes, diagrams, and cross-document mastery.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile pane toggle */}
          <div className={`flex lg:hidden rounded-xl border p-0.5 ${subtleClass}`}>
            <button
              type="button"
              onClick={() => setMobilePane('viewer')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                mobilePane === 'viewer'
                  ? 'bg-indigo-600 text-white'
                  : 'opacity-70'
              }`}
            >
              Sources ({documents.length})
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('workspace')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                mobilePane === 'workspace'
                  ? 'bg-indigo-600 text-white'
                  : 'opacity-70'
              }`}
            >
              AI Studio
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
              isLight
                ? 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Model & Thinking</span>
          </button>
        </div>
      </div>

      {/* Main Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE: Multi-File Upload + Live Document/Image Viewer */}
        <section
          className={`lg:col-span-5 rounded-2xl border overflow-hidden flex flex-col lg:sticky lg:top-20 lg:h-[calc(100vh-11.5rem)] min-h-[540px] ${surfaceClass} ${
            mobilePane === 'viewer' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) void handleUploadFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`m-3 mb-2 rounded-xl border-2 border-dashed p-3.5 text-center cursor-pointer transition-all ${
              dragging
                ? 'border-indigo-500 bg-indigo-500/10'
                : isLight
                  ? 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40'
                  : 'border-white/15 bg-white/[0.02] hover:border-indigo-400/50 hover:bg-indigo-500/5'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_TYPES}
              className="hidden"
              onChange={(e) => e.target.files && handleUploadFiles(e.target.files)}
            />
            <div className="flex items-center justify-center gap-2.5">
              {uploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
              ) : (
                <UploadCloud className="w-5 h-5 text-indigo-400" />
              )}
              <div className="text-left">
                <p className="text-xs font-semibold">
                  {uploading ? 'Uploading study materials...' : 'Drop PDF, DOCX, TXT, or Handwritten Note Images'}
                </p>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                  PDFs & images go directly to Gemini Multimodal Vision
                </p>
              </div>
            </div>
          </div>

          {/* Multi-file Selector Strip */}
          {documents.length > 0 && (
            <div className={`px-3 pb-2 border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className={`text-[11px] font-semibold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                  Sources ({selectedDocIds.length}/{documents.length} active)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDocIds(selectedDocIds.length === documents.length ? [] : documents.map((d) => d.id))
                  }
                  className="text-[11px] font-medium text-indigo-400 hover:underline"
                >
                  {selectedDocIds.length === documents.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                {documents.map((doc) => {
                  const isSelected = selectedDocIds.includes(doc.id);
                  const isActive = activeDocId === doc.id;
                  const isImg = IMAGE_TYPES.has(doc.file_type.toLowerCase());
                  const isPdf = doc.file_type.toLowerCase() === 'pdf';
                  const Icon = isImg ? FileImage : doc.file_type === 'csv' ? FileSpreadsheet : FileText;

                  return (
                    <div
                      key={doc.id}
                      onClick={() => setActiveDocId(doc.id)}
                      className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        isActive
                          ? isLight
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                            : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-100'
                          : isLight
                            ? 'border-transparent hover:bg-slate-100'
                            : 'border-transparent hover:bg-white/5'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectDoc(doc.id)}
                        className="rounded border-zinc-500 text-indigo-600 focus:ring-indigo-500 shrink-0"
                        title="Include in AI cross-document synthesis"
                      />
                      <Icon className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                      <span className="truncate flex-1 font-medium">{doc.original_filename}</span>
                      {(isPdf || isImg) && (
                        <span
                          className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                            isLight ? 'bg-violet-100 text-violet-700' : 'bg-violet-500/20 text-violet-300'
                          }`}
                        >
                          {isImg ? 'Vision' : 'PDF'}
                        </span>
                      )}
                      <span className={`text-[10px] hidden sm:inline ${isLight ? 'text-slate-400' : 'text-zinc-500'}`}>
                        {formatBytes(doc.file_size)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteDoc(doc.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-rose-400 transition-opacity"
                        aria-label={`Delete ${doc.original_filename}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Document Preview Area */}
          <div className={`flex-1 flex flex-col min-h-0 ${isLight ? 'bg-slate-100/80' : 'bg-[#090910]'}`}>
            {activeDoc && (
              <div className={`flex items-center justify-between px-3 py-1.5 border-b text-xs ${isLight ? 'bg-white border-slate-200' : 'bg-zinc-900/80 border-white/10'}`}>
                <span className="inline-flex items-center gap-1.5 truncate font-medium">
                  <Eye className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">{activeDoc.original_filename}</span>
                </span>
                {IMAGE_TYPES.has(activeDoc.file_type.toLowerCase()) && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      className="p-1 rounded hover:bg-white/10"
                      aria-label="Zoom out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] w-10 text-center font-mono">{Math.round(imageZoom * 100)}%</span>
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1 rounded hover:bg-white/10"
                      aria-label="Zoom in"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 overflow-auto relative flex items-center justify-center">
              {!activeDoc ? (
                <div className="p-8 text-center max-w-xs space-y-2">
                  <FileText className="w-10 h-10 mx-auto opacity-30" />
                  <p className="text-sm font-medium opacity-75">No file selected yet</p>
                  <p className="text-xs opacity-50">
                    Upload textbooks, lecture slides, PDFs, DOCX, or photos of handwritten notes to preview and study side-by-side.
                  </p>
                </div>
              ) : previewLoading ? (
                <div className="flex items-center gap-2 text-xs opacity-70">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                  Loading preview...
                </div>
              ) : previewError ? (
                <div className="p-6 text-center text-xs text-rose-400">{previewError}</div>
              ) : activeDoc.file_type.toLowerCase() === 'pdf' && previewUrl ? (
                <iframe
                  src={`${previewUrl}#toolbar=1&view=FitH`}
                  title={activeDoc.original_filename}
                  className="w-full h-full min-h-[420px] border-0 bg-white"
                />
              ) : IMAGE_TYPES.has(activeDoc.file_type.toLowerCase()) && previewUrl ? (
                <div className="w-full h-full overflow-auto flex items-center justify-center p-4">
                  <img
                    src={previewUrl}
                    alt={activeDoc.original_filename}
                    style={{ transform: `scale(${imageZoom})`, transformOrigin: 'center center' }}
                    className="max-w-full rounded-lg shadow-lg transition-transform duration-150"
                  />
                </div>
              ) : (
                <pre
                  className={`w-full h-full p-4 text-xs leading-relaxed whitespace-pre-wrap font-mono overflow-auto ${
                    isLight ? 'text-slate-700' : 'text-zinc-300'
                  }`}
                >
                  {previewText}
                </pre>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: 4 One-Click Study Modes + Grounded Chat */}
        <section
          className={`lg:col-span-7 rounded-2xl border flex flex-col lg:h-[calc(100vh-11.5rem)] min-h-[540px] overflow-hidden ${surfaceClass} ${
            mobilePane === 'workspace' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Mode Tabs Bar */}
          <div className={`px-3 pt-3 pb-2 border-b flex flex-wrap gap-1.5 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-white/10 bg-white/[0.02]'}`}>
            {STUDIO_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20'
                      : isLight
                        ? 'text-slate-600 hover:bg-slate-200/70'
                        : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Active Tab Body */}
          {activeTab === 'chat' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {chatMessages.length === 0 && !chatStreaming && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    <div className="max-w-md space-y-1">
                      <h2 className="text-base font-bold">Cross-Document Grounded Chat</h2>
                      <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                        Ask follow-ups across {selectedDocIds.length || 'your'} selected file{selectedDocIds.length === 1 ? '' : 's'}. Answers cite pages and clearly highlight <span className="font-semibold text-amber-400">Beyond your notes:</span> expansions.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                      {[
                        'Summarize the main thesis and key equations across my files',
                        'Explain any diagrams, charts, or handwritten notes here',
                        'What are the most likely exam trap questions from this material?',
                      ].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void sendChatMessage(q)}
                          className={`px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                            isLight
                              ? 'border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300'
                              : 'border-white/10 bg-white/[0.03] hover:bg-indigo-500/10 hover:border-indigo-400/40'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${
                        msg.role === 'user'
                          ? 'bg-indigo-600 text-white'
                          : isLight
                            ? 'bg-slate-50 border border-slate-200'
                            : 'bg-zinc-950/80 border border-white/10'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <div className="space-y-3">
                          <MarkdownRenderer content={msg.content} />
                          {msg.sources_json && msg.sources_json.length > 0 && (
                            <div className={`pt-2 border-t flex flex-wrap gap-1.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                              {msg.sources_json.slice(0, 4).map((src, i) => (
                                <span
                                  key={`${src.document_id}-${src.page_number}-${i}`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${
                                    isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/15 text-indigo-200'
                                  }`}
                                >
                                  <FileText className="w-2.5 h-2.5" />
                                  {src.document_name} · p.{src.page_number}
                                </span>
                              ))}
                            </div>
                          )}
                          {msg.follow_ups && msg.follow_ups.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {msg.follow_ups.map((f, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => void sendChatMessage(f)}
                                  className={`text-left text-[11px] px-2.5 py-1 rounded-lg border transition-colors ${
                                    isLight
                                      ? 'border-indigo-200 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100'
                                      : 'border-indigo-400/25 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
                                  }`}
                                >
                                  ↳ {f}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {chatStreaming && (
                  <div className="flex justify-start">
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm border ${
                        isLight ? 'bg-slate-50 border-slate-200' : 'bg-zinc-950/80 border-white/10'
                      }`}
                    >
                      {chatStreamingText ? (
                        <MarkdownRenderer content={chatStreamingText} />
                      ) : (
                        <span className="inline-flex items-center gap-2 text-xs opacity-70">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                          Analyzing selected sources...
                        </span>
                      )}
                      {chatPendingSources && chatPendingSources.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1">
                          {chatPendingSources.slice(0, 3).map((src, i) => (
                            <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                              {src.document_name} · p.{src.page_number}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className={`p-3 border-t ${isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-zinc-950/50'}`}>
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendChatMessage();
                      }
                    }}
                    placeholder={currentTabMeta.placeholder}
                    className={`flex-1 resize-none rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-zinc-900 border-white/15 text-zinc-100'
                    }`}
                  />
                  {chatStreaming ? (
                    <button
                      type="button"
                      onClick={() => chatAbortRef.current?.abort()}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5" /> Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void sendChatMessage()}
                      disabled={!chatInput.trim()}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : activeTab === 'quiz_flashcards' ? (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Generator Bar */}
              <div className={`p-3 border-b space-y-2 ${isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-zinc-950/30'}`}>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>{currentTabMeta.description}</p>
                <div className="flex gap-2">
                  <input
                    value={promptInputs.quiz_flashcards}
                    onChange={(e) => setPromptInputs((p) => ({ ...p, quiz_flashcards: e.target.value }))}
                    placeholder={currentTabMeta.placeholder}
                    onKeyDown={(e) => e.key === 'Enter' && void runQuizFlashcardsMode()}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                      isLight ? 'bg-slate-50 border-slate-300' : 'bg-zinc-900 border-white/15'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={quizLoading}
                    onClick={() => void runQuizFlashcardsMode()}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {quizLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {quizPack ? 'Regenerate Pack' : 'Generate Pack'}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                {quizLoading ? (
                  <div className="py-16 text-center space-y-3">
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-400 mx-auto" />
                    <p className="text-sm font-medium">Building structured flashcards & exam MCQs...</p>
                  </div>
                ) : !quizPack ? (
                  <div className="py-16 text-center max-w-sm mx-auto space-y-2">
                    <Layers className="w-10 h-10 mx-auto opacity-30" />
                    <p className="text-sm font-semibold">Ready for Active Recall</p>
                    <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                      Click <strong>Generate Pack</strong> to turn your selected PDFs, images, or topic into clickable flip-cards and an interactive MCQ quiz with instant scoring.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Interactive Flip Cards */}
                    {quizPack.flashcards.length > 0 && currentCard && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold flex items-center gap-1.5">
                            <Layers className="w-4 h-4 text-indigo-400" />
                            Active Recall Flashcards
                          </h3>
                          <span className={`text-xs font-mono ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                            {cardIndex + 1} / {quizPack.flashcards.length}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsCardFlipped((f) => !f)}
                          className={`w-full min-h-[170px] rounded-2xl border p-6 text-left flex flex-col justify-between transition-all cursor-pointer shadow-sm ${
                            isCardFlipped
                              ? isLight
                                ? 'border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-950'
                                : 'border-emerald-400/40 bg-gradient-to-br from-emerald-950/60 to-teal-950/40 text-emerald-50'
                              : isLight
                                ? 'border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 text-slate-900'
                                : 'border-indigo-400/35 bg-gradient-to-br from-indigo-950/60 to-violet-950/40 text-zinc-50'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full text-[10px] font-semibold uppercase tracking-wider opacity-70">
                            <span>{isCardFlipped ? 'Back • Answer' : 'Front • Question (Click to flip)'}</span>
                            {currentCard.page_ref && <span>{currentCard.page_ref}</span>}
                          </div>
                          <div className="py-4 text-sm sm:text-base font-medium leading-relaxed">
                            <MarkdownRenderer content={isCardFlipped ? currentCard.back : currentCard.front} />
                          </div>
                          <div className="text-[11px] opacity-60 flex items-center gap-1">
                            <RotateCcw className="w-3 h-3" />
                            {isCardFlipped ? 'Click to see question' : 'Click to reveal answer'}
                          </div>
                        </button>

                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            disabled={cardIndex === 0}
                            onClick={() => {
                              setCardIndex((i) => Math.max(0, i - 1));
                              setIsCardFlipped(false);
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 ${
                              isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                            }`}
                          >
                            <ChevronLeft className="w-3.5 h-3.5" /> Prev
                          </button>
                          <button
                            type="button"
                            disabled={cardIndex >= quizPack.flashcards.length - 1}
                            onClick={() => {
                              setCardIndex((i) => Math.min(quizPack.flashcards.length - 1, i + 1));
                              setIsCardFlipped(false);
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 ${
                              isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                            }`}
                          >
                            Next <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Interactive MCQs with Live Score Tracking */}
                    {quizPack.mcqs.length > 0 && (
                      <div className="space-y-3 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            Exam-Grade MCQs
                          </h3>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-200'
                              }`}
                            >
                              Score: {mcqScore.correct}/{mcqScore.total}
                              {mcqScore.answered > 0 && mcqScore.answered < mcqScore.total
                                ? ` (${mcqScore.answered} answered)`
                                : ''}
                            </span>
                            {mcqScore.answered > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedAnswers({})}
                                className="text-xs text-indigo-400 hover:underline inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" /> Reset
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-4">
                          {quizPack.mcqs.map((q, qIdx) => {
                            const picked = selectedAnswers[qIdx];
                            const isAnswered = picked !== undefined;
                            const isCorrect =
                              isAnswered && picked.trim().toLowerCase() === q.correct_answer.trim().toLowerCase();

                            return (
                              <div
                                key={qIdx}
                                className={`rounded-xl border p-4 space-y-3 ${
                                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-zinc-950/70 border-white/10'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-semibold">
                                    <span className="text-indigo-400 mr-1.5">Q{qIdx + 1}.</span>
                                    {q.question}
                                  </p>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {q.difficulty && (
                                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                        isLight ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-zinc-300'
                                      }`}>
                                        {q.difficulty}
                                      </span>
                                    )}
                                    {q.page_ref && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                                        {q.page_ref}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 gap-2">
                                  {q.options.map((opt, oIdx) => {
                                    const isPicked = picked === opt;
                                    const isOptCorrect =
                                      opt.trim().toLowerCase() === q.correct_answer.trim().toLowerCase();

                                    let style = isLight
                                      ? 'border-slate-200 bg-white hover:border-indigo-400'
                                      : 'border-white/10 bg-zinc-900 hover:border-indigo-400/50';
                                    if (isAnswered) {
                                      if (isOptCorrect) {
                                        style = isLight
                                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                          : 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100';
                                      } else if (isPicked && !isOptCorrect) {
                                        style = isLight
                                          ? 'border-rose-400 bg-rose-50 text-rose-900'
                                          : 'border-rose-400/60 bg-rose-500/15 text-rose-100';
                                      } else {
                                        style = 'opacity-55 border-white/5';
                                      }
                                    }

                                    return (
                                      <button
                                        key={oIdx}
                                        type="button"
                                        disabled={isAnswered}
                                        onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: opt }))}
                                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${style}`}
                                      >
                                        <span>{opt}</span>
                                        {isAnswered && isOptCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                                        {isAnswered && isPicked && !isOptCorrect && <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>

                                {isAnswered && (
                                  <div
                                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                                      isCorrect
                                        ? isLight
                                          ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                                          : 'bg-emerald-500/10 text-emerald-200 border border-emerald-400/20'
                                        : isLight
                                          ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                          : 'bg-amber-500/10 text-amber-100 border border-amber-400/20'
                                    }`}
                                  >
                                    <strong className="mr-1">{isCorrect ? 'Correct!' : 'Explanation:'}</strong>
                                    {q.explanation}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            // DEEP NOTES, FEYNMAN EXPLAIN, OR STEP-BY-STEP SOLVER
            (() => {
              const modeKey = activeTab;
              const output = textOutputs[modeKey];
              const isBusy = streamingMode === modeKey;

              return (
                <div className="flex-1 flex flex-col min-h-0">
                  <div className={`p-3 border-b space-y-2 ${isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-zinc-950/30'}`}>
                    <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>{currentTabMeta.description}</p>
                    <div className="flex gap-2">
                      {modeKey === 'solver' ? (
                        <textarea
                          rows={2}
                          value={promptInputs.solver}
                          onChange={(e) => setPromptInputs((p) => ({ ...p, solver: e.target.value }))}
                          placeholder={currentTabMeta.placeholder}
                          className={`flex-1 resize-none rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                            isLight ? 'bg-slate-50 border-slate-300' : 'bg-zinc-900 border-white/15'
                          }`}
                        />
                      ) : (
                        <input
                          value={promptInputs[modeKey]}
                          onChange={(e) => setPromptInputs((p) => ({ ...p, [modeKey]: e.target.value }))}
                          onKeyDown={(e) => e.key === 'Enter' && void runTextMode(modeKey)}
                          placeholder={currentTabMeta.placeholder}
                          className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                            isLight ? 'bg-slate-50 border-slate-300' : 'bg-zinc-900 border-white/15'
                          }`}
                        />
                      )}
                      {isBusy ? (
                        <button
                          type="button"
                          onClick={handleStopStream}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-end"
                        >
                          <Square className="w-3.5 h-3.5" /> Stop
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void runTextMode(modeKey)}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-end"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {output ? 'Regenerate' : `Run ${currentTabMeta.shortLabel}`}
                        </button>
                      )}
                    </div>

                    {/* One-click Export Toolbar */}
                    {output?.content && !isBusy && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap gap-1">
                          {output.sources.slice(0, 3).map((src, i) => (
                            <span
                              key={i}
                              className={`text-[10px] px-2 py-0.5 rounded-md font-medium ${
                                isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/15 text-indigo-200'
                              }`}
                            >
                              {src.document_name} · p.{src.page_number}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(modeKey, output.content)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                              isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                            }`}
                          >
                            {copiedKey === modeKey ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            {copiedKey === modeKey ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadMarkdown(
                                `${activeDoc?.original_filename.replace(/\.[^.]+$/, '') || 'Studymate'}_${modeKey}`,
                                output.content
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                              isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <Download className="w-3 h-3" /> MD
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportFormat(modeKey, 'txt')}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                              isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <Download className="w-3 h-3" /> TXT
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportFormat(modeKey, 'docx')}
                            className="px-2.5 py-1 rounded-lg bg-sky-600/15 border border-sky-500/35 text-sky-300 hover:bg-sky-600/25 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> DOCX
                          </button>
                          <button
                            type="button"
                            disabled={exportingPdf}
                            onClick={() => void handleExportPdf(modeKey)}
                            className="accent-badge px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {exportingPdf ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                            PDF
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto p-5">
                    {!output ? (
                      <div className="py-16 text-center max-w-sm mx-auto space-y-2">
                        <currentTabMeta.icon className="w-10 h-10 mx-auto opacity-30" />
                        <p className="text-sm font-semibold">{currentTabMeta.label} Ready</p>
                        <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                          Select files on the left (or enter a topic above) and click <strong>Run {currentTabMeta.shortLabel}</strong> for instant multimodal analysis.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {output.content ? (
                          <MarkdownRenderer content={output.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs opacity-70 py-6">
                            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                            Reading documents & synthesizing...
                          </div>
                        )}
                        {isBusy && (
                          <span className="inline-block w-2 h-4 bg-indigo-400 animate-pulse rounded-sm align-middle" />
                        )}
                        {!isBusy && output.followUps.length > 0 && (
                          <div className={`pt-4 border-t space-y-2 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                            <p className={`text-[11px] font-semibold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                              Recommended Next Steps
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {output.followUps.map((f, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => handleFollowUpClick(f)}
                                  className={`text-xs px-3 py-1.5 rounded-xl border text-left transition-colors ${
                                    isLight
                                      ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                      : 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
                                  }`}
                                >
                                  ↳ {f}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </section>
      </div>

      {/* Model & Thinking Preferences Modal (NO API Key Input UI) */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-6 space-y-5 shadow-2xl ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-zinc-900 border-white/15 text-zinc-100'
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                Studio AI Preferences
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-lg hover:bg-white/10"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Model Switcher */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider opacity-70">Reasoning Engine</label>
              <div className="space-y-2">
                {(llmStatus?.available_models && llmStatus.available_models.length > 0
                  ? llmStatus.available_models
                  : [
                      {
                        id: 'gemini-3.5-flash-lite',
                        label: 'Flash Lite (Fast)',
                        description: 'Near-instant streaming for quick notes, chat, and active recall.',
                      },
                      {
                        id: 'gemini-helium',
                        label: 'Helium (Deep Reasoning)',
                        description: 'Balanced frontier intelligence for dense PDFs, diagrams, and STEM proofs.',
                      },
                    ]
                ).map((m) => {
                  const active = prefs.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePrefs({ model: m.id })}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        active
                          ? 'border-indigo-500 bg-indigo-500/15'
                          : isLight
                            ? 'border-slate-200 hover:bg-slate-50'
                            : 'border-white/10 hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold flex items-center gap-1.5">
                          {m.id === 'gemini-helium' ? (
                            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                          ) : (
                            <Zap className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {m.label}
                        </span>
                        {active && <Check className="w-4 h-4 text-indigo-400" />}
                      </div>
                      <p className="text-[11px] opacity-70 mt-1">{m.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thinking Mode Toggle */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">Thinking Mode</p>
                  <p className="text-[11px] opacity-65">Enable step-by-step internal reasoning before answering.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.thinkingEnabled}
                  onClick={() => updatePrefs({ thinkingEnabled: !prefs.thinkingEnabled })}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                    prefs.thinkingEnabled ? 'bg-indigo-600' : isLight ? 'bg-slate-300' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      prefs.thinkingEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {prefs.thinkingEnabled && (
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as StudioThinkingLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updatePrefs({ thinkingLevel: lvl })}
                      className={`py-1.5 rounded-lg border text-xs font-medium capitalize ${
                        prefs.thinkingLevel === lvl
                          ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                          : isLight
                            ? 'border-slate-200'
                            : 'border-white/10'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Theme Quick Toggle */}
            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-sm font-medium">Appearance</span>
              <button
                type="button"
                onClick={toggleTheme}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                  isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                }`}
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {isLight ? 'Switch to Dark' : 'Switch to Light'}
              </button>
            </div>

            <div
              className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-white/[0.03] border-white/10 text-zinc-400'
              }`}
            >
              Your Gemini API key is connected automatically and managed securely in the{' '}
              <strong>Settings &gt; Secrets</strong> panel.
            </div>

            <button
              type="button"
              onClick={() => setShowSettingsModal(false)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
