import { useEffect, useState } from 'react';
import { AlertTriangle, BrainCircuit, CheckCircle2, Info, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { AnalyticsDashboard } from '../types';
import { CardSkeleton } from '../components/Skeleton';

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<AnalyticsDashboard>('/analytics/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={6} />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">ML Learning Analytics</h1>
        <p className="text-sm opacity-70">
          Powered by Scikit-learn{data.model_info ? ` (${data.model_info.classifier_algorithm} + ${data.model_info.regressor_algorithm})` : ''} on your real quiz &amp; study telemetry
          {data.education_level ? ` • Level: ${data.education_level}` : ''}.
        </p>
      </div>

      {/* ML Prediction Banner */}
      <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/10 p-5">
        <div className="flex items-start gap-3">
          <BrainCircuit className="w-6 h-6 text-indigo-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-semibold text-base">ML Progress & Mastery Prediction</h2>
            {data.ml_prediction.available ? (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <span className="text-xs opacity-70">Overall Mastery Status</span>
                    <p className="text-lg font-bold text-indigo-300">
                      {data.ml_prediction.overall_mastery_status}
                      {data.ml_prediction.confidence_pct != null && (
                        <span className="ml-2 text-xs font-medium opacity-75">
                          ({data.ml_prediction.confidence_pct}% conf.)
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs opacity-70">Predicted Next Quiz Score</span>
                    <p className="text-lg font-bold text-emerald-300">
                      {data.ml_prediction.predicted_next_quiz_score}%
                    </p>
                  </div>
                  <div>
                    <span className="text-xs opacity-70">Learning Trend</span>
                    <p className="text-lg font-bold capitalize flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-indigo-400" />
                      {data.ml_prediction.trend_direction} ({data.ml_prediction.trend_slope_per_quiz} pts/quiz)
                    </p>
                  </div>
                </div>
                {(data.ml_prediction.dominant_subject_domain || data.ml_prediction.confidence) && (
                  <p className="text-xs opacity-75">
                    {data.ml_prediction.dominant_subject_domain && `Primary Subject Domain: ${data.ml_prediction.dominant_subject_domain}`}
                    {data.ml_prediction.dominant_subject_domain && data.ml_prediction.confidence && ' • '}
                    {data.ml_prediction.confidence && `Confidence Tier: ${data.ml_prediction.confidence}`}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm opacity-80">{data.ml_prediction.reason}</p>
            )}
          </div>
        </div>
      </div>

      {/* Topic-wise Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5">
          <h2 className="text-base font-semibold mb-4">Topic-Wise Average Score</h2>
          {data.topic_performance.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topic_performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="topic" stroke="#71717a" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '12px',
                    }}
                  />
                  <Bar dataKey="average_score" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm opacity-60 py-16 text-center">No topic quiz data recorded yet.</p>
          )}
        </div>

        {/* Weak & Strong Topics */}
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-4">
          <h2 className="text-base font-semibold">Weakness Identification & Repeated Mistakes</h2>
          {data.weak_topics.length > 0 ? (
            <div className="space-y-2">
              {data.weak_topics.map((wt) => (
                <div
                  key={wt.topic}
                  className="flex items-center justify-between p-3 rounded-xl border border-rose-500/25 bg-rose-500/10 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span className="font-medium">{wt.topic}</span>
                  </div>
                  <span className="text-xs font-semibold text-rose-300">
                    {wt.average_score}% ({wt.mastery_status})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
              <CheckCircle2 className="w-4 h-4" />
              <span>No weak topics flagged yet based on your completed quizzes.</span>
            </div>
          )}

          {data.repeated_mistakes.length > 0 && (
            <div className="pt-2 border-t border-white/10">
              <p className="text-xs font-semibold uppercase opacity-60 mb-2">Mistake Hotspots</p>
              <div className="flex flex-wrap gap-2">
                {data.repeated_mistakes.map((rm) => (
                  <span key={rm.topic} className="text-xs px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                    {rm.topic}: {rm.mistake_count} mistakes
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Model Transparency & Limitations */}
      {data.model_info && (
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Info className="w-4 h-4 text-indigo-400" />
            <span>ML Model Evaluation & Limitations</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 opacity-85">
            <div>Classifier: {data.model_info.classifier_algorithm}</div>
            <div>Test Accuracy: {(data.model_info.classifier_accuracy * 100).toFixed(1)}%</div>
            <div>Macro F1: {data.model_info.classifier_f1_macro}</div>
            <div>Regressor MAE: {data.model_info.regressor_mae} pts</div>
          </div>
          <ul className="list-disc pl-5 space-y-1 opacity-70">
            {data.model_info.limitations.map((lim, i) => (
              <li key={i}>{lim}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
