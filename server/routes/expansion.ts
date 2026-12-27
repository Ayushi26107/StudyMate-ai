import { Router, type Response } from 'express';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import { extractJsonFromLLM, generateChatCompletion, handleLLMError } from '../llm.ts';
import { buildPdfBuffer, sendPdf } from '../pdf.ts';
import { retrieveRelevantChunks } from '../rag.ts';
import { nextId, nowISO, store, todayDateStr } from '../store.ts';

const router = Router();

function sendError(res: Response, status: number, detail: string) {
  res.status(status).json({ detail });
}

function getDocContext(userId: number, documentId: number | null | undefined, topic: string): string {
  if (!documentId) return '';
  const chunks = store.documentChunks.filter((c) => c.user_id === userId && c.document_id === documentId);
  if (chunks.length === 0) return '';
  const hits = retrieveRelevantChunks(topic, chunks, 6, 0.01);
  const picked = hits.length > 0 ? hits : chunks.slice(0, 6).map((c) => ({
    document_id: c.document_id,
    document_name: c.document_name,
    page_number: c.page_number,
    content: c.content,
    snippet: c.content.slice(0, 220),
    score: 0.1,
  }));
  return picked.map((r) => `[${r.document_name}, Page ${r.page_number}]\n${r.content}`).join('\n\n---\n\n');
}

function daysLeftFrom(dateStr: string): number {
  const today = new Date(`${todayDateStr()}T00:00:00Z`).getTime();
  const target = new Date(`${dateStr}T00:00:00Z`).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - today) / 86400000));
}

// ==================== AI LEARNING TOOLS ====================

async function handleTextTool(
  req: AuthedRequest,
  res: Response,
  toolType: string,
  titlePrefix: string,
  instruction: string
) {
  const user = req.user!;
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return sendError(res, 400, 'Topic is required.');
  const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
  const language = String(req.body?.language || 'English');
  const difficulty = String(req.body?.difficulty || 'Intermediate');
  const context = getDocContext(user.id, documentId, topic);

  try {
    const contentText = await generateChatCompletion(
      [
        {
          role: 'system',
          content: `You are StudyMate AI. ${instruction} Write completely original, freshly paraphrased content in your own words with original examples (never recite textbook passages verbatim). Language: ${language}. Difficulty: ${difficulty}. Student level: ${user.education_level || 'Undergraduate'}. Use clear Markdown with headings, tables where helpful, and LaTeX math when relevant.${context ? `\n\nSource excerpts:\n${context}` : ''}`,
        },
        { role: 'user', content: `Topic: ${topic}` },
      ],
      { thinkingLevel: 'minimal' }
    );

    const artifact = {
      id: nextId('aiToolArtifacts'),
      user_id: user.id,
      document_id: documentId,
      tool_type: toolType,
      topic,
      title: `${titlePrefix}: ${topic}`,
      language,
      content_text: contentText,
      content_json: null,
      created_at: nowISO(),
    };
    store.aiToolArtifacts.push(artifact);
    res.status(201).json(artifact);
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
}

router.post('/ai-tools/mind-map', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return sendError(res, 400, 'Topic is required.');
  const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
  const language = String(req.body?.language || 'English');
  const difficulty = String(req.body?.difficulty || 'Intermediate');
  const context = getDocContext(user.id, documentId, topic);

  try {
    const raw = await generateChatCompletion(
      [
        {
          role: 'system',
          content: `You are StudyMate AI. Create a hierarchical mind map (depth 2-3, 4-5 rich main branches with concise, clear sub-nodes). Language: ${language}. Difficulty: ${difficulty}.${context ? `\n\nSource excerpts:\n${context}` : ''}`,
        },
        { role: 'user', content: `Generate a mind map for: ${topic}` },
      ],
      {
        thinkingLevel: 'medium',
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              children: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    children: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: { label: { type: 'string' } },
                        required: ['label'],
                      },
                    },
                  },
                  required: ['label'],
                },
              },
            },
            required: ['label', 'children'],
          },
        },
      }
    );

    const tree = extractJsonFromLLM<Record<string, unknown>>(raw);
    const artifact = {
      id: nextId('aiToolArtifacts'),
      user_id: user.id,
      document_id: documentId,
      tool_type: 'mind_map',
      topic,
      title: `Mind Map: ${topic}`,
      language,
      content_text: JSON.stringify(tree, null, 2),
      content_json: tree,
      created_at: nowISO(),
    };
    store.aiToolArtifacts.push(artifact);
    res.status(201).json(artifact);
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

router.post('/ai-tools/important-questions', requireAuth, (req: AuthedRequest, res) => {
  const count = Math.max(2, Math.min(20, Number(req.body?.count || 6)));
  handleTextTool(
    req,
    res,
    'important_questions',
    'Important Questions',
    `Generate ${count} high-yield exam questions with concise model answers and marking tips.`
  );
});

router.post('/ai-tools/revision-assistant', requireAuth, (req: AuthedRequest, res) => {
  handleTextTool(
    req,
    res,
    'revision',
    'Revision Guide',
    'Create a rapid revision cheat-sheet with core concepts, formulas, common mistakes, and memory hooks.'
  );
});

router.post('/ai-tools/chapter-summary', requireAuth, (req: AuthedRequest, res) => {
  handleTextTool(
    req,
    res,
    'chapter_summary',
    'Chapter Summary',
    'Produce a structured executive summary highlighting main themes, key definitions, and takeaways.'
  );
});

router.post('/ai-tools/chapter-notes', requireAuth, (req: AuthedRequest, res) => {
  handleTextTool(
    req,
    res,
    'chapter_notes',
    'Chapter Notes',
    'Write detailed chapter-wise academic notes organized into sections, examples, and summary bullets.'
  );
});

router.get('/ai-tools/artifacts', requireAuth, (req: AuthedRequest, res) => {
  const toolType = req.query.tool_type ? String(req.query.tool_type) : null;
  res.json(
    store.aiToolArtifacts
      .filter((a) => a.user_id === req.user!.id && (!toolType || a.tool_type === toolType))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

router.delete('/ai-tools/artifacts/:artifactId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.artifactId);
  const idx = store.aiToolArtifacts.findIndex((a) => a.id === id && a.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Artifact not found.');
  store.aiToolArtifacts.splice(idx, 1);
  res.json({ message: 'Artifact deleted.' });
});

router.get('/ai-tools/notes/:noteId/export-pdf', requireAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.noteId);
  const note = store.notes.find((n) => n.id === id && n.user_id === req.user!.id);
  if (!note) return sendError(res, 404, 'Note not found.');
  const pdf = await buildPdfBuffer(note.title, `${note.note_type} • ${note.language}`, note.content.split('\n'));
  sendPdf(res, `${note.topic}.pdf`, pdf);
});

router.get('/ai-tools/artifacts/:artifactId/export-pdf', requireAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.artifactId);
  const art = store.aiToolArtifacts.find((a) => a.id === id && a.user_id === req.user!.id);
  if (!art) return sendError(res, 404, 'Artifact not found.');
  const pdf = await buildPdfBuffer(art.title, `Topic: ${art.topic} • ${art.language}`, art.content_text.split('\n'));
  sendPdf(res, `${art.topic}.pdf`, pdf);
});

// ==================== STUDY HUB ====================

router.post('/study/sessions', requireAuth, (req: AuthedRequest, res) => {
  const session = {
    id: nextId('studySessions'),
    user_id: req.user!.id,
    subject: String(req.body?.subject || 'General'),
    topic: String(req.body?.topic || ''),
    duration_minutes: Math.max(1, Number(req.body?.duration_minutes || 25)),
    session_type: String(req.body?.session_type || 'pomodoro'),
    completed: req.body?.completed !== false,
    session_date: todayDateStr(),
    created_at: nowISO(),
  };
  store.studySessions.push(session);
  res.status(201).json(session);
});

router.get('/study/sessions', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.studySessions
      .filter((s) => s.user_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

function getTodayGoalData(userId: number) {
  const today = todayDateStr();
  let goal = store.dailyGoals.find((g) => g.user_id === userId && g.goal_date === today);
  if (!goal) {
    const user = store.users.find((u) => u.id === userId);
    goal = {
      id: nextId('dailyGoals'),
      user_id: userId,
      goal_date: today,
      target_minutes: user?.daily_study_minutes || 120,
      target_quizzes: 2,
      target_flashcards: 10,
    };
    store.dailyGoals.push(goal);
  }

  const completedMinutes = store.studySessions
    .filter((s) => s.user_id === userId && s.session_date === today)
    .reduce((sum, s) => sum + s.duration_minutes, 0);
  const completedQuizzes = store.quizAttempts.filter(
    (a) => a.user_id === userId && a.created_at.slice(0, 10) === today
  ).length;
  const completedFlashcards = store.flashcards.filter(
    (f) => f.user_id === userId && f.last_reviewed_at?.slice(0, 10) === today
  ).length;

  return {
    goal_date: today,
    target_minutes: goal.target_minutes,
    completed_minutes: completedMinutes,
    target_quizzes: goal.target_quizzes,
    completed_quizzes: completedQuizzes,
    target_flashcards: goal.target_flashcards,
    completed_flashcards: completedFlashcards,
  };
}

router.get('/study/goals/today', requireAuth, (req: AuthedRequest, res) => {
  res.json(getTodayGoalData(req.user!.id));
});

router.put('/study/goals/today', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const today = todayDateStr();
  let goal = store.dailyGoals.find((g) => g.user_id === userId && g.goal_date === today);
  if (!goal) {
    goal = {
      id: nextId('dailyGoals'),
      user_id: userId,
      goal_date: today,
      target_minutes: 120,
      target_quizzes: 2,
      target_flashcards: 10,
    };
    store.dailyGoals.push(goal);
  }
  if (typeof req.body?.target_minutes === 'number') goal.target_minutes = Math.max(10, req.body.target_minutes);
  if (typeof req.body?.target_quizzes === 'number') goal.target_quizzes = Math.max(1, req.body.target_quizzes);
  if (typeof req.body?.target_flashcards === 'number') goal.target_flashcards = Math.max(1, req.body.target_flashcards);
  res.json(getTodayGoalData(userId));
});

router.get('/study/assignments', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.assignments
      .filter((a) => a.user_id === req.user!.id)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
  );
});

router.post('/study/assignments', requireAuth, (req: AuthedRequest, res) => {
  const item = {
    id: nextId('assignments'),
    user_id: req.user!.id,
    title: String(req.body?.title || '').trim(),
    subject: String(req.body?.subject || 'General'),
    description: String(req.body?.description || ''),
    due_date: String(req.body?.due_date || todayDateStr()),
    priority: String(req.body?.priority || 'Medium'),
    status: 'pending' as const,
    created_at: nowISO(),
  };
  if (!item.title) return sendError(res, 400, 'Assignment title is required.');
  store.assignments.push(item);
  res.status(201).json(item);
});

router.patch('/study/assignments/:assignmentId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.assignmentId);
  const item = store.assignments.find((a) => a.id === id && a.user_id === req.user!.id);
  if (!item) return sendError(res, 404, 'Assignment not found.');
  if (req.body?.status === 'completed' || req.body?.status === 'pending') {
    item.status = req.body.status;
  }
  res.json(item);
});

router.delete('/study/assignments/:assignmentId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.assignmentId);
  const idx = store.assignments.findIndex((a) => a.id === id && a.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Assignment not found.');
  store.assignments.splice(idx, 1);
  res.json({ message: 'Assignment deleted.' });
});

router.get('/study/exams', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.exams
      .filter((e) => e.user_id === req.user!.id)
      .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
      .map((e) => ({ ...e, days_left: daysLeftFrom(e.exam_date) }))
  );
});

router.post('/study/exams', requireAuth, (req: AuthedRequest, res) => {
  const examName = String(req.body?.exam_name || '').trim();
  if (!examName) return sendError(res, 400, 'Exam name is required.');
  const exam = {
    id: nextId('exams'),
    user_id: req.user!.id,
    exam_name: examName,
    subject: String(req.body?.subject || 'General'),
    exam_date: String(req.body?.exam_date || todayDateStr()),
    target_score: Math.max(0, Math.min(100, Number(req.body?.target_score || 85))),
    created_at: nowISO(),
  };
  store.exams.push(exam);
  res.status(201).json({ ...exam, days_left: daysLeftFrom(exam.exam_date) });
});

router.delete('/study/exams/:examId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.examId);
  const idx = store.exams.findIndex((e) => e.id === id && e.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Exam not found.');
  store.exams.splice(idx, 1);
  res.json({ message: 'Exam deleted.' });
});

router.get('/study/calendar', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const days: Array<{
    date: string;
    label: string;
    items: Array<{ type: string; id: number; title: string; subject: string; status: string; priority: string }>;
  }> = [];

  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const items: (typeof days)[number]['items'] = [];

    for (const t of store.studyTasks.filter((x) => x.user_id === userId && x.scheduled_date === dateStr)) {
      items.push({ type: 'task', id: t.id, title: t.topic, subject: t.subject_name, status: t.status, priority: t.priority });
    }
    for (const a of store.assignments.filter((x) => x.user_id === userId && x.due_date === dateStr)) {
      items.push({ type: 'assignment', id: a.id, title: a.title, subject: a.subject, status: a.status, priority: a.priority });
    }
    for (const e of store.exams.filter((x) => x.user_id === userId && x.exam_date === dateStr)) {
      items.push({ type: 'exam', id: e.id, title: e.exam_name, subject: e.subject, status: 'upcoming', priority: 'High' });
    }
    days.push({ date: dateStr, label, items });
  }
  res.json({ days });
});

router.get('/study/streak', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const activeDates = new Set<string>();
  for (const s of store.studySessions) if (s.user_id === userId) activeDates.add(s.session_date);
  for (const a of store.quizAttempts) if (a.user_id === userId) activeDates.add(a.created_at.slice(0, 10));
  for (const n of store.notes) if (n.user_id === userId) activeDates.add(n.created_at.slice(0, 10));

  const today = todayDateStr();
  const studiedToday = activeDates.has(today);
  let current = 0;
  let cursor = new Date(`${today}T00:00:00Z`);
  if (!studiedToday) cursor = new Date(cursor.getTime() - 86400000);
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    current += 1;
    cursor = new Date(cursor.getTime() - 86400000);
  }

  const sorted = Array.from(activeDates).sort();
  let longest = current;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const diff = (new Date(`${sorted[i]}T00:00:00Z`).getTime() - new Date(`${sorted[i - 1]}T00:00:00Z`).getTime()) / 86400000;
      run = diff === 1 ? run + 1 : 1;
    }
    if (run > longest) longest = run;
  }

  res.json({
    current_streak_days: current,
    longest_streak_days: longest,
    total_active_days: activeDates.size,
    studied_today: studiedToday,
  });
});

router.get('/study/quiz-mistakes', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const filterTopic = String(req.query.topic || '').trim().toLowerCase();
  const mistakes: Array<{
    attempt_id: number;
    question_index: number;
    topic: string;
    question_text: string;
    user_answer: string;
    correct_answer: string;
    explanation: string;
    date: string;
    reviewed: boolean;
  }> = [];

  for (const a of store.quizAttempts.filter((x) => x.user_id === userId)) {
    a.answers_json.forEach((ans, idx) => {
      if (ans.is_correct) return;
      if (filterTopic && !ans.topic.toLowerCase().includes(filterTopic)) return;
      mistakes.push({
        attempt_id: a.id,
        question_index: idx,
        topic: ans.topic,
        question_text: ans.question_text,
        user_answer: ans.user_answer,
        correct_answer: ans.correct_answer,
        explanation: ans.explanation,
        date: a.created_at.slice(0, 10),
        reviewed: store.mistakeReviews.has(`${userId}:${a.id}:${idx}`),
      });
    });
  }

  res.json({
    total_mistakes: mistakes.length,
    unreviewed_count: mistakes.filter((m) => !m.reviewed).length,
    mistakes,
  });
});

router.post('/study/quiz-mistakes/review', requireAuth, (req: AuthedRequest, res) => {
  const attemptId = Number(req.body?.attempt_id);
  const qIdx = Number(req.body?.question_index);
  store.mistakeReviews.add(`${req.user!.id}:${attemptId}:${qIdx}`);
  res.json({ status: 'ok' });
});

// ==================== PRODUCTIVITY ====================

router.get('/productivity/bookmarks', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.bookmarks
      .filter((b) => b.user_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

router.post('/productivity/bookmarks', requireAuth, (req: AuthedRequest, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return sendError(res, 400, 'Bookmark title is required.');
  const bm = {
    id: nextId('bookmarks'),
    user_id: req.user!.id,
    title,
    item_type: String(req.body?.item_type || 'topic'),
    subject: String(req.body?.subject || 'General'),
    url_or_path: String(req.body?.url_or_path || ''),
    note: String(req.body?.note || ''),
    created_at: nowISO(),
  };
  store.bookmarks.push(bm);
  res.status(201).json(bm);
});

router.delete('/productivity/bookmarks/:bookmarkId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.bookmarkId);
  const idx = store.bookmarks.findIndex((b) => b.id === id && b.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Bookmark not found.');
  store.bookmarks.splice(idx, 1);
  res.json({ message: 'Bookmark deleted.' });
});

router.get('/productivity/history', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const events: Array<{ type: string; title: string; detail: string; topic: string; timestamp: string }> = [];
  const topics = new Set<string>();

  for (const n of store.notes.filter((x) => x.user_id === userId)) {
    events.push({ type: 'note', title: n.title, detail: n.note_type, topic: n.topic, timestamp: n.created_at });
    topics.add(n.topic);
  }
  for (const q of store.quizAttempts.filter((x) => x.user_id === userId)) {
    events.push({ type: 'quiz', title: `Quiz: ${q.topic}`, detail: `Score ${q.score}%`, topic: q.topic, timestamp: q.created_at });
    topics.add(q.topic);
  }
  for (const s of store.studySessions.filter((x) => x.user_id === userId)) {
    events.push({ type: 'session', title: `${s.subject} focus`, detail: `${s.duration_minutes} min`, topic: s.topic || s.subject, timestamp: s.created_at });
    if (s.topic) topics.add(s.topic);
  }
  for (const a of store.aiToolArtifacts.filter((x) => x.user_id === userId)) {
    events.push({ type: 'ai_tool', title: a.title, detail: a.tool_type, topic: a.topic, timestamp: a.created_at });
    topics.add(a.topic);
  }

  events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  res.json({ recent_topics: Array.from(topics).slice(0, 8), history: events.slice(0, 25) });
});

router.get('/productivity/notifications', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const notifications: Array<{
    key: string;
    category: string;
    title: string;
    message: string;
    priority: string;
    is_read: boolean;
  }> = [];

  for (const e of store.exams.filter((x) => x.user_id === userId)) {
    const days = daysLeftFrom(e.exam_date);
    if (days <= 7) {
      const key = `exam:${e.id}`;
      notifications.push({
        key,
        category: 'exam',
        title: `Upcoming Exam: ${e.exam_name}`,
        message: `${e.subject} exam is in ${days} day(s) (${e.exam_date}).`,
        priority: days <= 2 ? 'high' : 'medium',
        is_read: store.readNotifications.has(`${userId}:${key}`),
      });
    }
  }
  for (const a of store.assignments.filter((x) => x.user_id === userId && x.status === 'pending')) {
    const days = daysLeftFrom(a.due_date);
    if (days <= 3) {
      const key = `assignment:${a.id}`;
      notifications.push({
        key,
        category: 'assignment',
        title: `Assignment Due Soon: ${a.title}`,
        message: `${a.subject} — due ${a.due_date}.`,
        priority: 'medium',
        is_read: store.readNotifications.has(`${userId}:${key}`),
      });
    }
  }

  res.json({ notifications });
});

router.post('/productivity/notifications/:notifKey/read', requireAuth, (req: AuthedRequest, res) => {
  store.readNotifications.add(`${req.user!.id}:${req.params.notifKey}`);
  res.json({ status: 'ok' });
});

router.get('/productivity/subjects-overview', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const map = new Map<string, { subject: string; notes: number; quizzes: number; assignments: number; bookmarks: number; study_minutes: number }>();
  const ensure = (subject: string) => {
    const key = subject.trim() || 'General';
    let row = map.get(key);
    if (!row) {
      row = { subject: key, notes: 0, quizzes: 0, assignments: 0, bookmarks: 0, study_minutes: 0 };
      map.set(key, row);
    }
    return row;
  };

  for (const n of store.notes.filter((x) => x.user_id === userId)) ensure(n.topic).notes += 1;
  for (const q of store.quizAttempts.filter((x) => x.user_id === userId)) ensure(q.topic).quizzes += 1;
  for (const a of store.assignments.filter((x) => x.user_id === userId)) ensure(a.subject).assignments += 1;
  for (const b of store.bookmarks.filter((x) => x.user_id === userId)) ensure(b.subject).bookmarks += 1;
  for (const s of store.studySessions.filter((x) => x.user_id === userId)) ensure(s.subject).study_minutes += s.duration_minutes;

  res.json({ subjects: Array.from(map.values()) });
});

router.get('/productivity/search', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ results: [] });

  const results: Array<{ type: string; id: number; title: string; subtitle: string; path: string }> = [];
  for (const n of store.notes.filter((x) => x.user_id === userId)) {
    if (n.title.toLowerCase().includes(q) || n.topic.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)) {
      results.push({ type: 'note', id: n.id, title: n.title, subtitle: n.topic, path: '/notes' });
    }
  }
  for (const d of store.documents.filter((x) => x.user_id === userId)) {
    if (d.original_filename.toLowerCase().includes(q)) {
      results.push({ type: 'document', id: d.id, title: d.original_filename, subtitle: `${d.page_count} pages`, path: '/documents' });
    }
  }
  for (const f of store.flashcards.filter((x) => x.user_id === userId)) {
    if (f.front.toLowerCase().includes(q) || f.back.toLowerCase().includes(q) || f.topic.toLowerCase().includes(q)) {
      results.push({ type: 'flashcard', id: f.id, title: f.front.slice(0, 60), subtitle: f.topic, path: '/flashcards' });
    }
  }
  for (const a of store.assignments.filter((x) => x.user_id === userId)) {
    if (a.title.toLowerCase().includes(q) || a.subject.toLowerCase().includes(q)) {
      results.push({ type: 'assignment', id: a.id, title: a.title, subtitle: `Due ${a.due_date}`, path: '/study-hub' });
    }
  }
  for (const b of store.bookmarks.filter((x) => x.user_id === userId)) {
    if (b.title.toLowerCase().includes(q) || b.subject.toLowerCase().includes(q)) {
      results.push({ type: 'bookmark', id: b.id, title: b.title, subtitle: b.subject, path: '/workspace' });
    }
  }
  res.json({ results: results.slice(0, 20) });
});

router.get('/productivity/dashboard-widgets', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const sessions = store.studySessions.filter((s) => s.user_id === userId);
  const attempts = store.quizAttempts.filter((a) => a.user_id === userId);
  const tasks = store.studyTasks.filter((t) => t.user_id === userId);
  const todayGoal = getTodayGoalData(userId);

  const totalStudyMinutes = sessions.reduce((s, x) => s + x.duration_minutes, 0);
  const avgQuizScore =
    attempts.length > 0
      ? Number((attempts.reduce((s, a) => s + a.score, 0) / attempts.length).toFixed(1))
      : 0;

  const weeklyActivity: Array<{ date: string; day: string; minutes: number; quizzes: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const day = d.toLocaleDateString('en-US', { weekday: 'short' });
    const minutes = sessions.filter((s) => s.session_date === dateStr).reduce((sum, s) => sum + s.duration_minutes, 0);
    const quizzes = attempts.filter((a) => a.created_at.slice(0, 10) === dateStr).length;
    weeklyActivity.push({ date: dateStr, day, minutes, quizzes });
  }

  const upcomingExams = store.exams
    .filter((e) => e.user_id === userId)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      exam_name: e.exam_name,
      subject: e.subject,
      exam_date: e.exam_date,
      days_left: daysLeftFrom(e.exam_date),
    }));

  const revisionRecommendations: string[] = [];
  const unreviewedMistakes = attempts.reduce(
    (count, a) =>
      count +
      a.answers_json.filter((ans, idx) => !ans.is_correct && !store.mistakeReviews.has(`${userId}:${a.id}:${idx}`)).length,
    0
  );
  if (unreviewedMistakes > 0) {
    revisionRecommendations.push(`You have ${unreviewedMistakes} unreviewed quiz mistake(s) ready in Mistake Revision.`);
  }
  if (upcomingExams.length > 0) {
    revisionRecommendations.push(`Next exam "${upcomingExams[0].exam_name}" is in ${upcomingExams[0].days_left} day(s) — run a quick revision guide.`);
  }
  if (todayGoal.completed_minutes < todayGoal.target_minutes) {
    revisionRecommendations.push(`Log ${todayGoal.target_minutes - todayGoal.completed_minutes} more focus minutes to hit today's study goal.`);
  }
  if (revisionRecommendations.length === 0) {
    revisionRecommendations.push('All caught up! Start a Pomodoro session or generate flashcards for your next topic.');
  }

  res.json({
    total_study_minutes: totalStudyMinutes,
    today_study_minutes: todayGoal.completed_minutes,
    target_study_minutes: todayGoal.target_minutes,
    today_quizzes: todayGoal.completed_quizzes,
    target_quizzes: todayGoal.target_quizzes,
    completed_tasks: tasks.filter((t) => t.status === 'completed').length,
    total_tasks: tasks.length,
    avg_quiz_score: avgQuizScore,
    weekly_activity: weeklyActivity,
    upcoming_exams: upcomingExams,
    revision_recommendations: revisionRecommendations,
  });
});

export default router;
