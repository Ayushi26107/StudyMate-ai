import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { QuizAttempt } from '../types';

export function QuizResultsPage() {
  const { attemptId } = useParams();
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);

  useEffect(() => {
    api.get<QuizAttempt>(`/quiz/attempts/${attemptId}`).then(setAttempt);
  }, [attemptId]);

  if (!attempt) {
    return <div className="py-16 text-center opacity-70">Loading quiz results...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link to="/quiz" className="inline-flex items-center gap-1.5 text-sm text-indigo-400 hover:text-indigo-300">
        <ArrowLeft className="w-4 h-4" /> Back to Quiz Generator
      </Link>

      <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{attempt.topic} — Results</h1>
          <p className="text-sm opacity-70 mt-1">
            {attempt.correct_count} of {attempt.total_questions} correct • Time taken: {attempt.time_taken_seconds}s
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-indigo-400">{attempt.score}%</div>
          <div className="text-xs opacity-60">Accuracy</div>
        </div>
      </div>

      <div className="space-y-4">
        {attempt.answers_json.map((ans, idx) => (
          <div
            key={ans.question_id}
            className={`rounded-2xl border p-5 space-y-2.5 ${
              ans.is_correct
                ? 'border-emerald-500/25 bg-emerald-500/5'
                : 'border-rose-500/25 bg-rose-500/5'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium text-sm">
                Q{idx + 1}. {ans.question_text}
              </p>
              {ans.is_correct ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
              )}
            </div>
            <div className="text-xs space-y-1">
              <p>
                <span className="opacity-60">Your Answer:</span>{' '}
                <span className="font-medium">{ans.user_answer || '(No answer)'}</span>
              </p>
              {!ans.is_correct && (
                <p>
                  <span className="opacity-60">Correct Answer:</span>{' '}
                  <span className="font-medium text-emerald-300">{ans.correct_answer}</span>
                </p>
              )}
              <p className="opacity-80 pt-1 border-t border-white/10">
                <span className="font-semibold">Explanation:</span> {ans.explanation}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
