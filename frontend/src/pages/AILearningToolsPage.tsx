import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Download,
  FileText,
  GitBranch,
  HelpCircle,
  Loader2,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem, LLMStatus } from '../types';
import { useToast } from '../contexts/ToastContext';
import { InlineFileUpload } from '../components/InlineFileUpload';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { LLMConfigBanner } from '../components/LLMConfigBanner';

interface MindMapNode {
  label: string;
  children?: MindMapNode[];
}

interface Artifact {
  id: number;
  document_id?: number | null;
  tool_type: string;
  topic: string;
  title: string;
  language: string;
  content_text: string;
  content_json?: MindMapNode | null;
  created_at: string;
}

const TOOLS = [
  { id: 'mind_map', endpoint: '/ai-tools/mind-map', label: 'Mind Map', icon: GitBranch },
  { id: 'important_questions', endpoint: '/ai-tools/important-questions', label: 'Important Qs', icon: HelpCircle },
  { id: 'revision', endpoint: '/ai-tools/revision-assistant', label: 'Revision Assistant', icon: Zap },
  { id: 'chapter_summary', endpoint: '/ai-tools/chapter-summary', label: 'Chapter / PDF Summary', icon: FileText },
  { id: 'chapter_notes', endpoint: '/ai-tools/chapter-notes', label: 'Chapter-wise Notes', icon: BookMarked },
];

function MindMapTree({ node, depth = 0 }: { node: MindMapNode; depth?: number }) {
  const colors = [
    'border-indigo-500/40 bg-indigo-500/15 text-indigo-200',
    'border-emerald-500/35 bg-emerald-500/10 text-emerald-200',
    'border-violet-500/30 bg-violet-500/10 text-violet-200',
    'border-white/15 bg-white/5 text-zinc-200',
  ];
  const style = colors[Math.min(depth, colors.length - 1)];

  return (
    <div className={depth === 0 ? 'space-y-3' : 'pl-5 border-l border-white/15 mt-2 space-y-2'}>
      <div className={`inline-block rounded-xl border px-3 py-1.5 text-sm font-medium ${style}`}>
        {node.label}
      </div>
      {node.children && node.children.length > 0 && (
        <div className="space-y-1.5">
          {node.children.map((child, idx) => (
            <MindMapTree key={`${child.label}-${idx}`} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function AILearningToolsPage() {
  const { showToast } = useToast();
  const [activeTool, setActiveTool] = useState(TOOLS[0]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [selected, setSelected] = useState<Artifact | null>(null);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);

  const [topic, setTopic] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [language, setLanguage] = useState('English');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [count, setCount] = useState(6);
  const [generating, setGenerating] = useState(false);

  const loadData = async (toolId: string) => {
    const [docs, items, status] = await Promise.all([
      api.get<DocumentItem[]>('/documents'),
      api.get<Artifact[]>(`/ai-tools/artifacts?tool_type=${toolId}`),
      api.get<LLMStatus>('/chat/status'),
    ]);
    setDocuments(docs);
    setArtifacts(items);
    setSelected(items[0] || null);
    setLlmStatus(status);
  };

  useEffect(() => {
    loadData(activeTool.id).catch(() => {});
  }, [activeTool.id]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const created = await api.post<Artifact>(activeTool.endpoint, {
        topic: topic.trim(),
        document_id: documentId ? Number(documentId) : null,
        language,
        difficulty,
        count,
      });
      setArtifacts((prev) => [created, ...prev]);
      setSelected(created);
      setTopic('');
      showToast(`${activeTool.label} generated & saved!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: number) => {
    await api.delete(`/ai-tools/artifacts/${id}`);
    const next = artifacts.filter((a) => a.id !== id);
    setArtifacts(next);
    if (selected?.id === id) setSelected(next[0] || null);
    showToast('Item deleted.', 'info');
  };

  const handleExportPdf = async (art: Artifact) => {
    try {
      await api.downloadBlob(`/ai-tools/artifacts/${art.id}/export-pdf`, `${art.topic}.pdf`);
      showToast('PDF downloaded!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'PDF export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Learning Tools & Document Intelligence</h1>
        <p className="text-sm opacity-70">
          Generate Mind Maps, Important Exam Questions, Revision Guides, PDF/Chapter Summaries, and Chapter-wise Notes with PDF export.
        </p>
      </div>

      <LLMConfigBanner status={llmStatus} />

      {/* Tool Tabs */}
      <div className="flex flex-wrap gap-2">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const active = activeTool.id === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(t)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-zinc-900/60 border-white/10 opacity-80 hover:opacity-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium opacity-70 mb-1">Topic / Chapter</label>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={`e.g., Laplace Transform, Cell Division, OS Scheduling`}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Language</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm">
            <option value="English">English</option>
            <option value="Hindi">Hindi</option>
            <option value="Gujarati">Gujarati</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Level</label>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm">
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
        {activeTool.id === 'important_questions' ? (
          <div>
            <label className="block text-xs font-medium opacity-70 mb-1">Questions</label>
            <input type="number" min={2} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm" />
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium opacity-70 mb-1">Source Doc</label>
            <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} className="w-full rounded-xl bg-zinc-950 border border-white/10 px-2.5 py-2 text-xs">
              <option value="">None (General)</option>
              {documents.map((d) => (
                <option key={d.id} value={String(d.id)}>{d.original_filename}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex gap-2">
          <InlineFileUpload
            compact
            label="Upload"
            onUploaded={(doc) => {
              setDocuments((prev) => [doc, ...prev]);
              setDocumentId(String(doc.id));
            }}
          />
          <button
            type="submit"
            disabled={generating}
            className="flex-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-1.5"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Generate
          </button>
        </div>
      </form>

      {/* Output Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4 space-y-2 max-h-[540px] overflow-y-auto">
          <p className="text-xs font-semibold uppercase opacity-60 px-1">Saved {activeTool.label} ({artifacts.length})</p>
          {artifacts.length === 0 ? (
            <p className="text-xs opacity-60 py-8 text-center">No saved outputs yet.</p>
          ) : (
            artifacts.map((a) => (
              <div
                key={a.id}
                onClick={() => setSelected(a)}
                className={`p-3 rounded-xl border text-sm cursor-pointer flex items-center justify-between gap-2 ${
                  selected?.id === a.id
                    ? 'bg-indigo-500/15 border-indigo-500/35 text-indigo-200'
                    : 'bg-zinc-950/60 border-white/5 hover:border-white/15'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{a.title}</p>
                  <p className="text-xs opacity-60">{a.language}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(a.id);
                  }}
                  className="text-rose-400 hover:text-rose-300 p-1"
                  aria-label="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4 max-h-[540px] overflow-y-auto">
          {!selected ? (
            <div className="py-20 text-center opacity-60 text-sm">
              Generate or select an item to view it here.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <h2 className="text-base font-semibold">{selected.title}</h2>
                  <p className="text-xs opacity-60">Topic: {selected.topic} • Language: {selected.language}</p>
                </div>
                <button
                  onClick={() => handleExportPdf(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/35 text-emerald-200 text-xs font-medium hover:bg-emerald-600/30"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export PDF
                </button>
              </div>
              {selected.tool_type === 'mind_map' && selected.content_json ? (
                <MindMapTree node={selected.content_json} />
              ) : (
                <MarkdownRenderer content={selected.content_text} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
