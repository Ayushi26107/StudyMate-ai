import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, HelpCircle, History, Loader2, Play } from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem, LLMStatus, Quiz, QuizAttempt } from '../types';
import { useToast } from '../contexts/ToastContext';
import { LLMConfigBanner } from '../components/LLMConfigBanner';
import { InlineFileUpload } from '../components/InlineFileUpload';

const QUESTION_TYPES = [
  { id: 'mcq', label: 'Multiple Choice' },
  { id: 'true_false', label: 'True / False' },
  { id: 'fill_blank', label: 'Fill in the Blanks' },
  { id: 'short_answer', label: 'Short Answer' },
  { id: 'conceptual', label: 'Conceptual' },
];

export function QuizGeneratorPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [history, setHistory] = useState<QuizAttempt[]>([]);
  const [llmStatus, setLlmStatus] = useState<LLMStatus | null>(null);

  const [topic, setTopic] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [sourceOnly, setSourceOnly] = useState(false);
  const [difficulty, setDifficulty] = useState('Medium');
  const [count, setCount] = useState(5);
  const [timeLimit, setTimeLimit] = useState(15);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['mcq', 'true_false', 'short_answer']);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<DocumentItem[]>('/documents'),
      api.get<QuizAttempt[]>('/quiz/history'),
      api.get<LLMStatus>('/chat/status'),
    ]).then(([docs, hist, status]) => {
      setDocuments(docs);
      setHistory(hist);
      setLlmStatus(status);
    });
  }, []);

  const toggleType = (id: string) => {
    setSelectedTypes((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((t) => t !== id) : prev) : [...prev, id]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    if (sourceOnly && !documentId) {
      showToast('Select a document for source-only quiz mode.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const quiz = await api.post<Quiz>('/quiz/generate', {
        topic,
        document_id: documentId ? Number(documentId) : null,
        source_only: sourceOnly,
        difficulty,
        question_count: count,
        question_types: selectedTypes,
        time_limit_minutes: timeLimit,
        language: 'English',
      });
      showToast('Quiz generated! Starting now...', 'success');
      navigate(`/quiz/attempt/${quiz.id}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate quiz.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Quiz Generator</h1>
        <p className="text-sm opacity-70">
          Create adaptive quizzes from any topic or strictly grounded in your uploaded documents.
        </p>
      </div>

      <LLMConfigBanner status={llmStatus} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-2 rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-5"
        >
          <div>
            <label className="block text-xs font-medium opacity-70 mb-1.5">Quiz Topic</label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Operating Systems Deadlocks, Machine Learning Overfitting"
              className="w-full rounded-xl bg-zinc-950 border border-white/10 px-4 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium opacity-70 mb-1.5">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium opacity-70 mb-1.5">Questions (1-20)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium opacity-70 mb-1.5">Timer (Minutes)</label>
              <input
                type="number"
                min={1}
                max={180}
                value={timeLimit}
                onChange={(e) => setTimeLimit(Number(e.target.value))}
                className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium opacity-70 mb-2">Question Types</label>
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((qt) => {
                const active = selectedTypes.includes(qt.id);
                return (
                  <button
                    type="button"
                    key={qt.id}
                    onClick={() => toggleType(qt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                        : 'border-white/10 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {qt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium opacity-70 mb-1.5">Source Document (Optional)</label>
              <div className="flex gap-2">
                <select
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  className="flex-1 rounded-xl bg-zinc-950 border border-white/10 px-3 py-2.5 text-sm"
                >
                  <option value="">General Knowledge + Documents</option>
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
            <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={sourceOnly}
                onChange={(e) => setSourceOnly(e.target.checked)}
                className="rounded border-white/20"
              />
              <span>Strict Source-Only Mode (only from selected PDF)</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm flex items-center justify-center gap-2"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {generating ? 'Generating Quiz...' : 'Generate & Start Quiz'}
          </button>
        </form>

        {/* History */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-400" /> Recent Quiz Attempts
          </h2>
          {history.length === 0 ? (
            <div className="py-10 text-center opacity-60 text-sm">
              <HelpCircle className="w-8 h-8 mx-auto mb-2" />
              No quiz attempts yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[400px] overflow-y-auto">
              {history.map((h) => (
                <button
                  key={h.id}
                  onClick={() => navigate(`/quiz/results/${h.id}`)}
                  className="w-full text-left p-3 rounded-xl border border-white/10 hover:border-indigo-500/30 bg-white/5 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm truncate">{h.topic}</span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                        h.score >= 75
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : h.score >= 50
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {h.score}%
                    </span>
                  </div>
                  <div className="text-xs opacity-60 mt-1 flex items-center gap-3">
                    <span>{h.correct_count}/{h.total_questions} correct</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {h.time_taken_seconds}s
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
