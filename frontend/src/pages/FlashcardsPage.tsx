import React, { useEffect, useState } from 'react';
import { Check, Layers, Loader2, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem, FlashcardItem, LLMStatus } from '../types';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';

export function FlashcardsPage() {
  const { showToast } = useToast();
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);
  const [flippedIds, setFlippedIds] = useState<Record<number, boolean>>({});

  const [topic, setTopic] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [count, setCount] = useState(6);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<FlashcardItem[]>('/flashcards'),
      api.get<DocumentItem[]>('/documents'),
      api.get<LLMStatus>('/chat/status'),
    ]).then(([c, d, s]) => {
      setCards(c);
      setDocuments(d);
      setLlmStatus(s);
    });
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const created = await api.post<FlashcardItem[]>('/flashcards/generate', {
        topic,
        document_id: documentId ? Number(documentId) : null,
        count,
        language: 'English',
      });
      setCards((prev) => [...created, ...prev]);
      setTopic('');
      showToast(`Generated ${created.length} flashcards!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate flashcards.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleReview = async (card: FlashcardItem, quality: number, markStatus: string) => {
    const updated = await api.post<FlashcardItem>(`/flashcards/${card.id}/review`, {
      quality,
      mark_status: markStatus,
    });
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    showToast(
      `Scheduled next review in ${updated.interval_days} day(s) (${updated.status}).`,
      'info'
    );
  };

  const handleDelete = async (id: number) => {
    await api.delete(`/flashcards/${id}`);
    setCards((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleFlip = (id: number) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Flashcards & Spaced Repetition</h1>
        <p className="text-sm opacity-70">
          Click any card to flip. Mark as Learned or Revision to schedule SM-2 spaced repetition.
        </p>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
      >
        <div className="md:col-span-2">
          <label className="block text-xs font-medium opacity-70 mb-1">Topic</label>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., Computer Networks OSI Model"
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Source Doc (Optional)</label>
          <div className="flex gap-2">
            <select
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              className="flex-1 min-w-[110px] rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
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
          </div>
        </div>
        <div className="flex gap-2">
          <input
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="w-20 rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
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

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
          <Layers className="w-10 h-10 mx-auto text-indigo-400 mb-3" />
          <p className="font-semibold">No flashcards yet</p>
          <p className="text-sm opacity-65 mt-1">Generate flashcards above from any topic or PDF.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {cards.map((card) => {
            const isFlipped = !!flippedIds[card.id];
            return (
              <div key={card.id} className="space-y-2.5">
                <div
                  onClick={() => toggleFlip(card.id)}
                  className="perspective-1000 h-52 cursor-pointer"
                >
                  <div
                    className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${
                      isFlipped ? 'rotate-y-180' : ''
                    }`}
                  >
                    {/* Front */}
                    <div className="absolute inset-0 backface-hidden rounded-2xl border border-white/10 bg-zinc-900/70 p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-xs opacity-60">
                        <span>{card.topic}</span>
                        <span className="uppercase px-2 py-0.5 rounded bg-white/5">{card.status}</span>
                      </div>
                      <p className="font-medium text-sm text-center px-2">{card.front}</p>
                      <p className="text-[11px] opacity-50 text-center">Click to reveal answer</p>
                    </div>

                    {/* Back */}
                    <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-indigo-500/30 bg-indigo-950/40 p-5 flex flex-col justify-between">
                      <div className="text-xs text-indigo-300 font-medium">Answer</div>
                      <p className="text-sm text-center px-2 leading-relaxed">{card.back}</p>
                      <p className="text-[11px] opacity-60 text-center">
                        Next interval: {card.interval_days} day(s)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleReview(card, 1, 'revision')}
                    className="flex-1 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Revision
                  </button>
                  <button
                    onClick={() => handleReview(card, 5, 'learned')}
                    className="flex-1 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Learned
                  </button>
                  <button
                    onClick={() => handleDelete(card.id)}
                    className="p-1.5 rounded-xl text-rose-400 hover:bg-rose-500/10"
                    aria-label="Delete flashcard"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
