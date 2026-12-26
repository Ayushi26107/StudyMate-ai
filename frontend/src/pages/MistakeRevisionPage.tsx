import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Search } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../contexts/ToastContext';

interface MistakeItem {
  attempt_id: number;
  question_index: number;
  topic: string;
  question_text: string;
  user_answer: string;
  correct_answer: string;
  explanation: string;
  date: string;
  reviewed: boolean;
}

export function MistakeRevisionPage() {
  const { showToast } = useToast();
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [unreviewed, setUnreviewed] = useState(0);
  const [filterTopic, setFilterTopic] = useState('');

  const loadMistakes = async (topic = '') => {
    const q = topic.trim() ? `?topic=${encodeURIComponent(topic.trim())}` : '';
    const res = await api.get<{ total_mistakes: number; unreviewed_count: number; mistakes: MistakeItem[] }>(
      `/study/quiz-mistakes${q}`
    );
    setMistakes(res.mistakes);
    setUnreviewed(res.unreviewed_count);
  };

  useEffect(() => {
    loadMistakes().catch(() => {});
  }, []);

  const markReviewed = async (m: MistakeItem) => {
    await api.post('/study/quiz-mistakes/review', {
      attempt_id: m.attempt_id,
      question_index: m.question_index,
      topic: m.topic,
    });
    setMistakes((prev) =>
      prev.map((x) =>
        x.attempt_id === m.attempt_id && x.question_index === m.question_index
          ? { ...x, reviewed: true }
          : x
      )
    );
    setUnreviewed((u) => Math.max(0, u - 1));
    showToast('Marked as reviewed!', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Incorrect-Answer Revision</h1>
          <p className="text-sm opacity-70">
            Review every missed question from your past quizzes and strengthen weak concepts.
          </p>
        </div>
        <div className="px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-semibold">
          Unreviewed: {unreviewed}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadMistakes(filterTopic);
        }}
        className="flex gap-2 max-w-md"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 opacity-50" />
          <input
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            placeholder="Filter by topic..."
            className="w-full rounded-xl bg-zinc-950 border border-white/10 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">
          Filter
        </button>
      </form>

      {mistakes.length === 0 ? (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-8 text-center text-sm text-emerald-200">
          No incorrect answers found! Keep up the great work.
        </div>
      ) : (
        <div className="space-y-3">
          {mistakes.map((m) => (
            <div
              key={`${m.attempt_id}-${m.question_index}`}
              className={`rounded-2xl border p-4 space-y-2 ${
                m.reviewed
                  ? 'border-white/10 bg-zinc-900/40 opacity-75'
                  : 'border-rose-500/25 bg-rose-500/5'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-300">{m.topic} • {m.date}</span>
                  <p className="text-sm font-semibold mt-0.5">{m.question_text || 'Quiz Question'}</p>
                </div>
                {m.reviewed ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Reviewed
                  </span>
                ) : (
                  <button
                    onClick={() => markReviewed(m)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/35 text-emerald-200 text-xs font-medium hover:bg-emerald-600/30"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Reviewed
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2">
                  <span className="opacity-70">Your Answer:</span> <span className="font-medium">{m.user_answer || '(blank)'}</span>
                </div>
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-2">
                  <span className="opacity-70">Correct Answer:</span> <span className="font-medium">{m.correct_answer}</span>
                </div>
              </div>
              {m.explanation && (
                <p className="text-xs opacity-80 flex items-start gap-1.5 pt-1">
                  <AlertCircle className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                  <span>{m.explanation}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
