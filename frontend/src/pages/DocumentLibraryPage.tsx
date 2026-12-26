import React, { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem } from '../types';
import { useToast } from '../contexts/ToastContext';

export function DocumentLibraryPage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const fetchDocs = async () => {
    try {
      const list = await api.get<DocumentItem[]>('/documents');
      setDocuments(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const doc = await api.post<DocumentItem>('/documents/upload', formData);
      setDocuments((prev) => [doc, ...prev]);
      showToast(`Uploaded "${doc.original_filename}" (${doc.chunk_count} chunks indexed).`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      await api.delete(`/documents/${id}`);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      showToast(`Deleted "${name}".`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Delete failed.', 'error');
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Document Library</h1>
          <p className="text-sm opacity-70">
            Upload PDF, DOCX, TXT, MD, or CSV files for RAG search, notes, quizzes, flashcards, AI tutor, and study planner.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? 'Processing & Indexing...' : 'Upload Document'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center opacity-60 text-sm">Loading documents...</div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
          <FileText className="w-10 h-10 mx-auto text-indigo-400 mb-3" />
          <h3 className="font-semibold">No documents uploaded yet</h3>
          <p className="text-sm opacity-65 mt-1">
            Upload a lecture PDF, Word document (.docx), or text file (.txt) up to 20 MB.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-sm truncate" title={doc.original_filename}>
                    {doc.original_filename}
                  </h3>
                  <p className="text-xs opacity-60 mt-1 uppercase">
                    {doc.file_type} • {formatBytes(doc.file_size)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs border-t border-white/10 pt-3">
                <span className="opacity-75">
                  {doc.page_count} pages • {doc.chunk_count} chunks
                </span>
                <button
                  onClick={() => handleDelete(doc.id, doc.original_filename)}
                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
