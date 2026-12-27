import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../contexts/ToastContext';
import { DocumentItem } from '../types';

interface InlineFileUploadProps {
  onUploaded: (doc: DocumentItem) => void;
  label?: string;
  compact?: boolean;
}

export function InlineFileUpload({
  onUploaded,
  label = 'Upload File (PDF, DOCX, TXT, Images)',
  compact = false,
}: InlineFileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const { showToast } = useToast();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    setUploading(true);
    try {
      const doc = await api.post<DocumentItem>('/documents/upload', formData);
      showToast(
        doc.is_multimodal
          ? `Uploaded "${doc.original_filename}" (ready for multimodal vision & PDF reading).`
          : `Uploaded "${doc.original_filename}" (${doc.chunk_count} chunks indexed).`,
        'success'
      );
      onUploaded(doc);
    } catch (err: any) {
      showToast(err?.message || 'File upload failed.', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <label
      className={
        compact
          ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 text-xs font-medium cursor-pointer transition-colors shrink-0'
          : 'flex items-center justify-center gap-2 w-full px-3.5 py-2.5 rounded-xl border border-dashed border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200 text-xs font-medium cursor-pointer transition-colors'
      }
    >
      {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
      <span>{uploading ? 'Uploading...' : label}</span>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
        disabled={uploading}
        onChange={handleFileChange}
        className="hidden"
      />
    </label>
  );
}
