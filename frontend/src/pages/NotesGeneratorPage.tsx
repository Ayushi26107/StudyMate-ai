import React, { useEffect, useState } from 'react';
import { BookOpen, Copy, Download, Loader2, Save, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem, LLMStatus, NoteItem } from '../types';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

const NOTE_TYPES = [
  'Short Notes',
  'Detailed Notes',
  'Chapter Summary',
  'Important Definitions',
  'Key Points',
  'Revision Notes',
  'Formula Sheet',
  'Question Bank',
  'Exam-Oriented Answers',
];

export function NotesGeneratorPage() {
  const { showToast } = useToast();

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedNote, setSelectedNote] = useState<NoteItem | null>(null);
  const [editContent, setEditContent] = useState('');
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);

  const [topic, setTopic] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [noteType, setNoteType] = useState('Detailed Notes');
  const [length, setLength] = useState('Medium');
  const [language, setLanguage] = useState('English');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');

  useEffect(() => {
    Promise.all([
      api.get<NoteItem[]>('/notes'),
      api.get<DocumentItem[]>('/documents'),
      api.get<LLMStatus>('/chat/status'),
    ]).then(([n, d, s]) => {
      setNotes(n);
      setDocuments(d);
      setLlmStatus(s);
      if (n.length > 0) {
        setSelectedNote(n[0]);
        setEditContent(n[0].content);
      }
    });
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const created = await api.post<NoteItem>('/notes/generate', {
        topic,
        document_id: documentId ? Number(documentId) : null,
        note_type: noteType,
        length,
        language,
      });
      setNotes((prev) => [created, ...prev]);
      setSelectedNote(created);
      setEditContent(created.content);
      setTopic('');
      showToast('Study notes generated & saved!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate notes.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedNote) return;
    setSaving(true);
    try {
      const updated = await api.put<NoteItem>(`/notes/${selectedNote.id}`, {
        content: editContent,
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setSelectedNote(updated);
      showToast('Note changes saved.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save note.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(editContent);
    showToast('Copied notes to clipboard.', 'info');
  };

  const handleDownload = () => {
    if (!selectedNote) return;
    const blob = new Blob([editContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedNote.topic.replace(/\s+/g, '_')}_notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: number) => {
    await api.delete(`/notes/${id}`);
    const remaining = notes.filter((n) => n.id !== id);
    setNotes(remaining);
    if (selectedNote?.id === id) {
      setSelectedNote(remaining[0] || null);
      setEditContent(remaining[0]?.content || '');
    }
    showToast('Note deleted.', 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Notes Generator</h1>
        <p className="text-sm opacity-70">Generate, edit, copy, and download structured study notes.</p>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium opacity-70 mb-1">Topic or Chapter</label>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Binary Search Trees, Normalization in DBMS"
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Format</label>
          <select
            value={noteType}
            onChange={(e) => setNoteType(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
          >
            {NOTE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Length & Language</label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={length}
              onChange={(e) => setLength(e.target.value)}
              className="rounded-xl bg-zinc-950 border border-white/10 px-2 py-2 text-xs"
            >
              <option value="Short">Short</option>
              <option value="Medium">Medium</option>
              <option value="Detailed">Detailed</option>
            </select>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-xl bg-zinc-950 border border-white/10 px-2 py-2 text-xs"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Gujarati">Gujarati</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Source Doc (Optional)</label>
          <div className="flex flex-wrap gap-2">
            <select
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              className="flex-1 min-w-[130px] rounded-xl bg-zinc-950 border border-white/10 px-2 py-2 text-xs"
            >
              <option value="">None</option>
              {documents.map((d) => (
                <option key={d.id} value={String(d.id)}>{d.original_filename}</option>
              ))}
            </select>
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
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 shrink-0"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4 space-y-2 max-h-[540px] overflow-y-auto">
          <h2 className="text-xs font-semibold uppercase tracking-wider opacity-60 px-1">Saved Notes ({notes.length})</h2>
          {notes.length === 0 ? (
            <p className="text-sm opacity-60 py-6 text-center">No notes saved yet.</p>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  setSelectedNote(n);
                  setEditContent(n.content);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  selectedNote?.id === n.id
                    ? 'bg-indigo-500/15 border-indigo-500/30'
                    : 'border-white/5 hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium line-clamp-1">{n.title}</p>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(n.id);
                    }}
                    className="text-rose-400 hover:text-rose-300"
                    aria-label="Delete note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs opacity-60 mt-1">{n.note_type} • {n.language}</p>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-2 glass-card rounded-2xl p-5 flex flex-col">
          {selectedNote ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-white/10">
                <h2 className="font-semibold text-base">{selectedNote.title}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-white/10 bg-zinc-950 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('preview')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        viewMode === 'preview' ? 'bg-indigo-600 text-white' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        viewMode === 'edit' ? 'bg-indigo-600 text-white' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      Edit
                    </button>
                  </div>
                  <button onClick={handleCopy} className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs flex items-center gap-1.5">
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                  <button onClick={handleDownload} className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> MD
                  </button>
                  <button
                    onClick={() =>
                      api.postDownloadBlob(
                        '/studio/export-txt',
                        { title: selectedNote.title, content: editContent },
                        `${selectedNote.topic.replace(/\s+/g, '_')}.txt`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> TXT
                  </button>
                  <button
                    onClick={() =>
                      api.postDownloadBlob(
                        '/studio/export-docx',
                        { title: selectedNote.title, content: editContent },
                        `${selectedNote.topic.replace(/\s+/g, '_')}.docx`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-sky-600/20 border border-sky-500/35 text-sky-200 hover:bg-sky-600/30 text-xs flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> DOCX
                  </button>
                  <button
                    onClick={() => api.downloadBlob(`/ai-tools/notes/${selectedNote.id}/export-pdf`, `${selectedNote.topic}.pdf`)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/35 text-emerald-200 hover:bg-emerald-600/30 text-xs flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  {viewMode === 'edit' && (
                    <button
                      onClick={handleSaveEdit}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save'}
                    </button>
                  )}
                </div>
              </div>
              {viewMode === 'preview' ? (
                <div className="flex-1 rounded-xl bg-zinc-950/70 border border-white/10 p-5 overflow-y-auto max-h-[560px]">
                  <MarkdownRenderer content={editContent} />
                </div>
              ) : (
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={18}
                  className="w-full flex-1 rounded-xl bg-zinc-950 border border-white/10 p-4 text-sm font-mono leading-relaxed focus:outline-none focus:border-indigo-500"
                />
              )}
            </>
          ) : (
            <div className="py-20 text-center opacity-60">
              <BookOpen className="w-10 h-10 mx-auto mb-2 text-indigo-400" />
              <p className="text-sm">Select or generate notes to view and edit.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
