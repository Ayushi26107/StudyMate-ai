import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { StudyReportItem } from '../types';
import { useToast } from '../contexts/ToastContext';

export function StudyReportsPage() {
  const { showToast } = useToast();
  const [reports, setReports] = useState<StudyReportItem[]>([]);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    api.get<StudyReportItem[]>('/reports').then(setReports);
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const rep = await api.post<StudyReportItem>('/reports/generate');
      setReports((prev) => [rep, ...prev]);
      showToast('PDF Study Report generated!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate report.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (id: number) => {
    try {
      await api.downloadBlob(`/reports/${id}/download`, `StudyMate_Report_${id}.pdf`);
    } catch (err: any) {
      showToast(err?.message || 'Download failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Study Reports & PDF Export</h1>
          <p className="text-sm opacity-70">
            Generate comprehensive downloadable PDF reports of your quizzes, weak topics, and study progress.
          </p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {generating ? 'Generating PDF...' : 'Generate New Report'}
        </button>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
          <FileSpreadsheet className="w-10 h-10 mx-auto text-indigo-400 mb-3" />
          <p className="font-semibold">No study reports generated yet</p>
          <p className="text-sm opacity-65 mt-1">
            Click &quot;Generate New Report&quot; to create a PDF summary of your learning analytics.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <h3 className="font-semibold text-base">{rep.title}</h3>
                <p className="text-xs opacity-65 mt-1">
                  Quizzes: {rep.summary_json.total_quizzes} • Avg Score: {rep.summary_json.average_score}% •
                  Tasks Done: {rep.summary_json.tasks_completed}/{rep.summary_json.tasks_total}
                </p>
              </div>
              <button
                onClick={() => handleDownload(rep.id)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
