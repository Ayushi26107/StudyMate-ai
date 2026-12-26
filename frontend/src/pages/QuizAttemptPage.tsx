import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle, Clock, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { Quiz, QuizAttempt } from '../types';
import { useToast } from '../contexts/ToastContext';

export function QuizAttemptPage() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get<Quiz>(`/quiz/${quizId}`)
      .then(setQuiz)
      .catch(() => {
        showToast('Quiz not found.', 'error');
        navigate('/quiz');
      });
  }, [quizId]);

  useEffect(() => {
    const timer = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = async () => {
    if (!quiz || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        quiz_id: quiz.id,
        time_taken_seconds: secondsElapsed,
        answers: quiz.questions.map((q) => ({
          question_id: q.id,
          user_answer: answers[q.id] || '',
        })),
      };
      const attempt = await api.post<QuizAttempt>('/quiz/submit', payload);
      showToast(`Quiz submitted! Score: ${attempt.score}%`, 'success');
      navigate(`/quiz/results/${attempt.id}`);
    } catch (err: any) {
      showToast(err?.message || 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!quiz) {
    return <div className="py-16 text-center opacity-70">Loading quiz...</div>;
  }

  const remaining = Math.max(0, quiz.time_limit_minutes * 60 - secondsElapsed);
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-900/60 p-5 sticky top-20 z-20 backdrop-blur-md">
        <div>
          <h1 className="text-xl font-bold">{quiz.title}</h1>
          <p className="text-xs opacity-70">{quiz.questions.length} Questions • {quiz.difficulty}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-sm font-mono px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-300">
            <Clock className="w-4 h-4" />
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
            Submit Quiz
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {quiz.questions.map((q, idx) => (
          <div key={q.id} className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 space-y-4">
            <div className="flex items-center justify-between text-xs opacity-60">
              <span>Question {idx + 1} of {quiz.questions.length}</span>
              <span className="uppercase">{q.question_type.replace('_', ' ')}</span>
            </div>
            <p className="font-medium text-base leading-relaxed">{q.question_text}</p>

            {q.options_json && q.options_json.length > 0 ? (
              <div className="space-y-2">
                {q.options_json.map((opt) => (
                  <label
                    key={opt}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors text-sm ${
                      answers[q.id] === opt
                        ? 'bg-indigo-600/20 border-indigo-500 text-white'
                        : 'border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q_${q.id}`}
                      checked={answers[q.id] === opt}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                rows={3}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Type your answer here..."
                className="w-full rounded-xl bg-zinc-950 border border-white/10 p-3 text-sm focus:outline-none focus:border-indigo-500"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
