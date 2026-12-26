import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { DocumentItem, StudyTask } from '../types';
import { useToast } from '../contexts/ToastContext';
import { InlineFileUpload } from '../components/InlineFileUpload';

export function StudyPlannerPage() {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [documentId, setDocumentId] = useState('');
  const [loading, setLoading] = useState(true);

  // Smart plan generator state
  const [subjectName, setSubjectName] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [examDate, setExamDate] = useState('');
  const [dailyMinutes, setDailyMinutes] = useState(90);
  const [difficulty, setDifficulty] = useState('Medium');

  const fetchTasks = async () => {
    try {
      const [data, docs] = await Promise.all([
        api.get<StudyTask[]>('/planner/tasks'),
        api.get<DocumentItem[]>('/documents'),
      ]);
      setTasks(data);
      setDocuments(docs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const topics = topicsInput.split(',').map((t) => t.trim()).filter(Boolean);
    if (!subjectName.trim() || (topics.length === 0 && !documentId) || !examDate) {
      showToast('Enter subject, exam date, and either topics or an uploaded syllabus file.', 'error');
      return;
    }
    try {
      const created = await api.post<StudyTask[]>('/planner/generate', {
        subject_name: subjectName,
        topics,
        document_id: documentId ? Number(documentId) : null,
        exam_date: examDate,
        daily_minutes: dailyMinutes,
        difficulty,
      });
      setTasks((prev) => [...prev, ...created].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)));
      setSubjectName('');
      setTopicsInput('');
      showToast(`Generated ${created.length} prioritized study tasks!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate study plan.', 'error');
    }
  };

  const toggleTask = async (task: StudyTask) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    const updated = await api.patch<StudyTask>(`/planner/tasks/${task.id}`, { status: nextStatus });
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const deleteTask = async (id: number) => {
    await api.delete(`/planner/tasks/${id}`);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    showToast('Task removed.', 'info');
  };

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const progress = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Smart Study Planner</h1>
          <p className="text-sm opacity-70">
            Deadline-aware study schedules prioritizing your weak quiz topics first.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-zinc-900/60 px-4 py-2 text-sm">
          Progress: <span className="font-bold text-indigo-400">{progress}%</span> ({completedCount}/{tasks.length})
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Smart Plan Form */}
      <form
        onSubmit={handleGeneratePlan}
        className="rounded-2xl border border-white/10 bg-zinc-900/50 p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Subject</label>
          <input
            type="text"
            required
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            placeholder="e.g., Data Structures"
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium opacity-70 mb-1">Topics (comma-separated, or upload syllabus)</label>
          <input
            type="text"
            value={topicsInput}
            onChange={(e) => setTopicsInput(e.target.value)}
            placeholder="Trees, Graphs, Dynamic Programming, Hashing"
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium opacity-70 mb-1">Exam Date</label>
          <input
            type="date"
            required
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-sm"
          />
        </div>
        <div className="lg:col-span-5 flex flex-wrap items-center gap-2 pt-1">
          <select
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            className="rounded-xl bg-zinc-950 border border-white/10 px-3 py-2 text-xs min-w-[200px]"
          >
            <option value="">Optional Syllabus / Notes File</option>
            {documents.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.original_filename}
              </option>
            ))}
          </select>
          <InlineFileUpload
            compact
            label="Upload Syllabus / File"
            onUploaded={(doc) => {
              setDocuments((prev) => [doc, ...prev]);
              setDocumentId(String(doc.id));
            }}
          />
        </div>
        <div className="flex gap-2">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-xl bg-zinc-950 border border-white/10 px-2.5 py-2 text-xs"
          >
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <button
            type="submit"
            className="flex-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" /> Plan
          </button>
        </div>
      </form>

      {/* Task List */}
      {loading ? (
        <div className="py-12 text-center opacity-60 text-sm">Loading schedule...</div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
          <Calendar className="w-10 h-10 mx-auto text-indigo-400 mb-3" />
          <p className="font-semibold">No study tasks scheduled</p>
          <p className="text-sm opacity-65 mt-1">Generate a personalized study plan above to get started.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {tasks.map((t) => (
            <div
              key={t.id}
              className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                t.status === 'completed'
                  ? 'border-emerald-500/20 bg-emerald-500/5 opacity-75'
                  : 'border-white/10 bg-zinc-900/50'
              }`}
            >
              <div className="flex items-center gap-3">
                <button
                  onClick={() => toggleTask(t)}
                  className="text-indigo-400 hover:text-indigo-300"
                  aria-label="Toggle task completion"
                >
                  {t.status === 'completed' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </button>
                <div>
                  <p className={`font-medium text-sm ${t.status === 'completed' ? 'line-through' : ''}`}>
                    {t.topic}
                  </p>
                  <p className="text-xs opacity-60">
                    {t.subject_name} • Scheduled: {t.scheduled_date} • {t.estimated_minutes} mins
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    t.priority === 'High'
                      ? 'bg-rose-500/20 text-rose-300'
                      : t.priority === 'Medium'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {t.priority}
                </span>
                <button
                  onClick={() => deleteTask(t.id)}
                  className="p-1.5 text-rose-400 hover:text-rose-300"
                  aria-label="Delete task"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
