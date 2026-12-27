import crypto from 'node:crypto';
import path from 'node:path';
import { Router, type Response } from 'express';
import multer from 'multer';
import {
  hashPassword,
  requireAuth,
  signAccessToken,
  verifyPassword,
  type AuthedRequest,
} from '../auth.ts';
import { buildAnalyticsDashboard } from '../analytics.ts';
import {
  extractJsonFromLLM,
  generateChatCompletion,
  generateChatCompletionFull,
  getLLMStatus,
  handleLLMError,
  parseFollowUps,
  streamChatCompletion,
  type MultimodalAttachment,
  type ThinkingLevel,
} from '../llm.ts';
import { buildPdfBuffer, sendPdf } from '../pdf.ts';
import { chunkPages, extractPagesFromBuffer, retrieveRelevantChunks } from '../rag.ts';
import {
  deleteFileBlobFromDisk,
  logActivity,
  nextId,
  nowISO,
  saveFileBlobToDisk,
  saveStoreNow,
  schedulePersist,
  store,
  todayDateStr,
  toPublicUser,
  type ChatMessageRecord,
  type QuizAnswerResult,
  type QuizQuestionRecord,
} from '../store.ts';

const router = Router();
const maxUploadMb = Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB || 20));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxUploadMb * 1024 * 1024 },
});

const ALLOWED_EXTS = new Set(['.pdf', '.doc', '.docx', '.txt', '.md', '.csv', '.png', '.jpg', '.jpeg', '.webp']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export function collectDocumentContext(
  userId: number,
  documentIds: number[],
  query: string
): {
  contextText: string;
  attachments: MultimodalAttachment[];
  sources: Array<{ document_id: number; document_name: string; page_number: number; snippet: string; score: number }>;
  selectedDocs: Array<{ id: number; name: string; file_type: string; is_multimodal: boolean }>;
} {
  const uniqueIds = Array.from(new Set(documentIds.filter((id) => Number.isFinite(id) && id > 0)));
  const docs = store.documents.filter(
    (d) => d.user_id === userId && (uniqueIds.length === 0 ? false : uniqueIds.includes(d.id))
  );

  const attachments: MultimodalAttachment[] = [];
  const sources: Array<{ document_id: number; document_name: string; page_number: number; snippet: string; score: number }> = [];
  const textSections: string[] = [];
  let totalInlineBytes = 0;
  const MAX_INLINE_BYTES = 14 * 1024 * 1024;

  for (const doc of docs) {
    const blob = store.fileBuffers.get(doc.id);
    const isPdf = doc.file_type === 'pdf';
    const isImg = IMAGE_EXTS.has(`.${doc.file_type}`);

    if (blob && (isPdf || isImg) && attachments.length < 4 && totalInlineBytes + blob.buffer.byteLength <= MAX_INLINE_BYTES) {
      totalInlineBytes += blob.buffer.byteLength;
      attachments.push({
        type: isImg ? 'image' : 'document',
        mimeType: isImg ? blob.mimeType : 'application/pdf',
        dataBase64: blob.buffer.toString('base64'),
        name: doc.original_filename,
      });
      sources.push({
        document_id: doc.id,
        document_name: doc.original_filename,
        page_number: 1,
        snippet: isImg
          ? 'Analyzed natively via multimodal vision (diagrams, charts, handwriting).'
          : `Sent natively to Gemini Multimodal PDF reader (${doc.page_count} page${doc.page_count === 1 ? '' : 's'}).`,
        score: 1.0,
      });
    } else {
      const chunks = store.documentChunks.filter((c) => c.user_id === userId && c.document_id === doc.id);
      if (chunks.length > 0) {
        const hits = retrieveRelevantChunks(query || doc.original_filename, chunks, 5, 0.01);
        const picked = hits.length > 0 ? hits : chunks.slice(0, 5).map((c) => ({
          document_id: c.document_id,
          document_name: c.document_name,
          page_number: c.page_number,
          content: c.content,
          snippet: c.content.slice(0, 220),
          score: 0.2,
        }));
        for (const h of picked) {
          sources.push({
            document_id: h.document_id,
            document_name: h.document_name,
            page_number: h.page_number,
            snippet: h.snippet,
            score: h.score,
          });
          textSections.push(`[${h.document_name}, Page ${h.page_number}]\n${h.content}`);
        }
      }
    }
  }

  return {
    contextText: textSections.join('\n\n---\n\n'),
    attachments,
    sources,
    selectedDocs: docs.map((d) => ({
      id: d.id,
      name: d.original_filename,
      file_type: d.file_type,
      is_multimodal: Boolean(d.is_multimodal),
    })),
  };
}

function getDocContext(userId: number, documentId: number | null | undefined, query: string): string {
  if (!documentId) return '';
  const chunks = store.documentChunks.filter((c) => c.user_id === userId && c.document_id === documentId);
  if (chunks.length === 0) return '';
  const hits = retrieveRelevantChunks(query, chunks, 6, 0.01);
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

function sendError(res: Response, status: number, detail: string) {
  res.status(status).json({ detail });
}

// ==================== AUTH ====================

router.post('/auth/register', async (req, res) => {
  const { full_name, email, password, preferred_language, difficulty_level, education_level } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(full_name || '').trim();
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) return sendError(res, 400, 'Full name must be at least 2 characters.');
  if (!cleanEmail || !cleanEmail.includes('@')) return sendError(res, 400, 'Valid email is required.');
  if (cleanPassword.length < 8) return sendError(res, 400, 'Password must be at least 8 characters long.');
  if (store.users.some((u) => u.email === cleanEmail)) {
    return sendError(res, 400, 'An account with this email already exists.');
  }

  const now = nowISO();
  const user = {
    id: nextId('users'),
    full_name: cleanName,
    email: cleanEmail,
    password_hash: await hashPassword(cleanPassword),
    role: 'user' as const,
    auth_provider: 'local' as const,
    avatar_url: null,
    preferred_language: String(preferred_language || 'English'),
    difficulty_level: String(difficulty_level || 'Intermediate'),
    education_level: String(education_level || 'Undergraduate'),
    study_goal: '',
    daily_study_minutes: 120,
    is_active: true,
    login_count: 1,
    last_login_at: now,
    privacy_accepted_at: now,
    created_at: now,
  };
  store.users.push(user);
  logActivity(user, 'register', 'Created student account');
  saveStoreNow();

  const token = signAccessToken(user.id);
  res.status(201).json({ access_token: token, token_type: 'bearer', user: toPublicUser(user) });
});

router.post('/auth/login', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = store.users.find((u) => u.email === cleanEmail);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return sendError(res, 401, 'Invalid email or password.');
  }
  if (!user.is_active) {
    return sendError(res, 403, 'This account has been suspended. Please contact the administrator.');
  }
  user.login_count = (user.login_count ?? 0) + 1;
  user.last_login_at = nowISO();
  logActivity(user, 'login', 'Signed in');
  schedulePersist();
  const token = signAccessToken(user.id);
  res.json({ access_token: token, token_type: 'bearer', user: toPublicUser(user) });
});

router.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  logActivity(req.user!, 'logout', 'Signed out');
  schedulePersist();
  res.json({ message: 'Signed out.' });
});

router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json(toPublicUser(req.user!));
});

router.put('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const body = req.body ?? {};
  if (typeof body.full_name === 'string' && body.full_name.trim().length >= 2) {
    user.full_name = body.full_name.trim();
  }
  if (typeof body.preferred_language === 'string') user.preferred_language = body.preferred_language;
  if (typeof body.difficulty_level === 'string') user.difficulty_level = body.difficulty_level;
  if (typeof body.education_level === 'string') user.education_level = body.education_level;
  if (typeof body.study_goal === 'string') user.study_goal = body.study_goal;
  if (typeof body.daily_study_minutes === 'number') {
    user.daily_study_minutes = Math.max(15, Math.min(720, Math.round(body.daily_study_minutes)));
  }
  schedulePersist();
  res.json(toPublicUser(user));
});

router.post('/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');
  if (!(await verifyPassword(currentPassword, user.password_hash))) {
    return sendError(res, 400, 'Current password is incorrect.');
  }
  if (newPassword.length < 8) {
    return sendError(res, 400, 'New password must be at least 8 characters long.');
  }
  user.password_hash = await hashPassword(newPassword);
  schedulePersist();
  res.json({ message: 'Password updated successfully.' });
});

router.delete('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const userId = user.id;

  // Guard against accidentally deleting the sole admin account
  if (user.role === 'admin' && store.users.filter((u) => u.role === 'admin').length <= 1) {
    return sendError(res, 400, 'The sole administrator account cannot be deleted from profile settings.');
  }

  // Delete disk blobs for all user documents
  const userDocs = store.documents.filter((d) => d.user_id === userId);
  for (const d of userDocs) {
    deleteFileBlobFromDisk(d.id);
  }
  const userSessionIds = new Set(store.chatSessions.filter((s) => s.user_id === userId).map((s) => s.id));
  const userQuizIds = new Set(store.quizzes.filter((q) => q.user_id === userId).map((q) => q.id));

  store.documents = store.documents.filter((d) => d.user_id !== userId);
  store.documentChunks = store.documentChunks.filter((c) => c.user_id !== userId);
  store.chatSessions = store.chatSessions.filter((s) => s.user_id !== userId);
  store.chatMessages = store.chatMessages.filter((m) => !userSessionIds.has(m.session_id));
  store.notes = store.notes.filter((n) => n.user_id !== userId);
  store.quizzes = store.quizzes.filter((q) => q.user_id !== userId);
  store.quizQuestions = store.quizQuestions.filter((q) => !userQuizIds.has(q.quiz_id));
  store.quizAttempts = store.quizAttempts.filter((a) => a.user_id !== userId);
  store.studySubjects = store.studySubjects.filter((s) => s.user_id !== userId);
  store.studyTasks = store.studyTasks.filter((t) => t.user_id !== userId);
  store.flashcards = store.flashcards.filter((f) => f.user_id !== userId);
  store.studyReports = store.studyReports.filter((r) => r.user_id !== userId);
  store.aiToolArtifacts = store.aiToolArtifacts.filter((a) => a.user_id !== userId);
  store.studySessions = store.studySessions.filter((s) => s.user_id !== userId);
  store.dailyGoals = store.dailyGoals.filter((g) => g.user_id !== userId);
  store.assignments = store.assignments.filter((a) => a.user_id !== userId);
  store.exams = store.exams.filter((e) => e.user_id !== userId);
  store.bookmarks = store.bookmarks.filter((b) => b.user_id !== userId);

  const prefix = `${userId}:`;
  for (const k of Array.from(store.mistakeReviews)) {
    if (k.startsWith(prefix)) store.mistakeReviews.delete(k);
  }
  for (const k of Array.from(store.readNotifications)) {
    if (k.startsWith(prefix)) store.readNotifications.delete(k);
  }

  store.users = store.users.filter((u) => u.id !== userId);
  logActivity({ id: userId, email: 'deleted-user', full_name: 'Deleted Account' }, 'account_deleted', 'User deleted account and personal data');
  saveStoreNow();

  res.json({ message: 'Your account and all personal data have been permanently deleted.' });
});

// ==================== DOCUMENTS & RAG ====================

router.post('/documents/upload', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
  const file = req.file;
  if (!file) return sendError(res, 400, 'File is required.');
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return sendError(
      res,
      400,
      `Unsupported file type '${ext}'. Allowed types: PDF, DOCX, TXT, MD, CSV, PNG, JPG, JPEG, WEBP.`
    );
  }
  if (file.size === 0) return sendError(res, 400, 'Uploaded file is empty.');

  const fileType = ext.slice(1);
  const isImage = IMAGE_EXTS.has(ext);
  const isPdf = ext === '.pdf';
  const isMultimodal = isImage || isPdf;
  const mimeType = EXT_TO_MIME[ext] || file.mimetype || 'application/octet-stream';

  const pages = isImage ? [] : extractPagesFromBuffer(file.buffer, fileType);
  if (!isMultimodal && pages.length === 0) {
    return sendError(res, 422, 'No readable text could be extracted from this document.');
  }

  const chunks = pages.length > 0 ? chunkPages(pages) : [];
  const docId = nextId('documents');
  const origName = path.basename(file.originalname).slice(0, 255);

  // Store raw binary buffer for live preview, persistence across restarts, and native Gemini multimodal analysis
  saveFileBlobToDisk(docId, {
    buffer: file.buffer,
    mimeType,
    originalName: origName,
  });

  const doc = {
    id: docId,
    user_id: req.user!.id,
    filename: `${crypto.randomUUID()}${ext}`,
    original_filename: origName,
    file_type: fileType,
    mime_type: mimeType,
    is_multimodal: isMultimodal,
    file_size: file.size,
    page_count: isImage ? 1 : Math.max(1, pages.length),
    chunk_count: chunks.length,
    status: 'ready',
    created_at: nowISO(),
  };
  store.documents.push(doc);

  for (const ch of chunks) {
    store.documentChunks.push({
      id: nextId('documentChunks'),
      document_id: docId,
      user_id: req.user!.id,
      document_name: origName,
      page_number: ch.pageNumber,
      chunk_index: ch.chunkIndex,
      content: ch.content,
    });
  }

  logActivity(req.user!, 'document_upload', `Uploaded ${origName}`);
  res.status(201).json(doc);
});

router.get('/documents', requireAuth, (req: AuthedRequest, res) => {
  const docs = store.documents
    .filter((d) => d.user_id === req.user!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json(docs);
});

router.get('/documents/:documentId/raw', requireAuth, (req: AuthedRequest, res) => {
  const docId = Number(req.params.documentId);
  const doc = store.documents.find((d) => d.id === docId && d.user_id === req.user!.id);
  if (!doc) return sendError(res, 404, 'Document not found.');
  const blob = store.fileBuffers.get(docId);
  if (!blob) return sendError(res, 404, 'Raw file preview is unavailable for this document.');
  const safeName = doc.original_filename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
  res.setHeader('Content-Type', blob.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.send(blob.buffer);
});

router.get('/documents/:documentId', requireAuth, (req: AuthedRequest, res) => {
  const docId = Number(req.params.documentId);
  const doc = store.documents.find((d) => d.id === docId && d.user_id === req.user!.id);
  if (!doc) return sendError(res, 404, 'Document not found.');
  const chunks = store.documentChunks.filter((c) => c.document_id === docId);
  res.json({ ...doc, chunks });
});

router.delete('/documents/:documentId', requireAuth, (req: AuthedRequest, res) => {
  const docId = Number(req.params.documentId);
  const idx = store.documents.findIndex((d) => d.id === docId && d.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Document not found.');
  store.documents.splice(idx, 1);
  store.documentChunks = store.documentChunks.filter((c) => c.document_id !== docId);
  deleteFileBlobFromDisk(docId);
  schedulePersist();
  res.json({ message: 'Document deleted.' });
});

// ==================== CHAT & RAG ====================

router.get('/chat/status', (_req, res) => {
  res.json(getLLMStatus());
});

function resolveThinkingLevel(requested: unknown, mode: string): ThinkingLevel {
  const r = String(requested || '').toLowerCase();
  if (r === 'low' || r === 'medium' || r === 'high' || r === 'minimal') return r;
  if (mode === 'Simple Explanation') return 'minimal';
  return 'low';
}

function buildTutorSystemPrompt(params: {
  educationLevel: string;
  language: string;
  difficulty: string;
  mode: string;
  useDocs: boolean;
  contextText: string;
  hasMultimodal: boolean;
  docNames: string[];
}): string {
  const modeGuidance: Record<string, string> = {
    'Simple Explanation': '[FEYNMAN EXPLAIN MODE] Break down hard concepts into simple, intuitive everyday language first, then deliver exact, exam-ready technical definitions and formulas.',
    'Feynman Explain': '[FEYNMAN EXPLAIN MODE] Break down hard concepts into simple, intuitive everyday language first, then deliver exact, exam-ready technical definitions and formulas.',
    'Deep Notes': '[DEEP NOTES MODE] Synthesize dense material into master-level study guides with hierarchical headings, bold key terms, real-world analogies, and Markdown comparison tables.',
    'Detailed Explanation': '[DEEP NOTES MODE] Synthesize dense material into master-level study guides with hierarchical headings, bold key terms, real-world analogies, and Markdown comparison tables.',
    'Exam Preparation': '[ACTIVE RECALL & QUIZ MODE] Structure as high-scoring exam answers: crisp definitions, key formulas, common pitfalls/tricks, and challenging edge-case practice questions with answers separated at the bottom.',
    'Step-by-Step Learning': '[STEP-BY-STEP SOLVER MODE] For math, algorithms, code, or logic, think step-by-step, show every intermediate derivation, and highlight common exam traps.',
    'Step-by-Step Solver': '[STEP-BY-STEP SOLVER MODE] For math, algorithms, code, or logic, think step-by-step, show every intermediate derivation, and highlight common exam traps.',
    'Programming Tutor': '[STEP-BY-STEP SOLVER MODE] Provide clean, well-commented, idiomatic code blocks with time/space complexity analysis, dry-run trace, and edge-case warnings.',
  };

  const docRule = params.useDocs && (params.contextText || params.hasMultimodal)
    ? `STRICT SOURCE GROUNDING & MULTIMODAL RULES:
Attached / selected study materials: ${params.docNames.join(', ') || 'Uploaded files'}.
- Cross-Document Synthesis: Connect concepts across multiple pages, chapters, or uploaded files to reveal the bigger picture rather than summarizing linearly.
- Multimodal Vision: Actively read, interpret, and explain charts, graphs, tables, equations, handwritten notes, and diagrams inside attached PDFs or images—never ignore visual elements.
- Cite sections/pages inline (e.g., [File Name, p. X]).
- If a concept goes beyond the uploaded file(s), clearly label that section starting with "**Beyond your notes:**" before expanding with expert knowledge.${params.contextText ? `\n\nRETRIEVED TEXT EXCERPTS:\n${params.contextText}` : ''}`
    : params.useDocs
      ? `No matching excerpts were found in the uploaded documents. Clearly state that and begin any external explanation with "**Beyond your notes:**".`
      : '';

  return [
    `You are Studymate-AI, a frontier-grade AI study partner powered by advanced Gemini reasoning. Never give shallow, generic, or surface-level answers—combine deep analytical reasoning, visual data interpretation, and adaptive teaching tailored to the student's level.`,
    `Student level: ${params.educationLevel}. Language: ${params.language}. Difficulty: ${params.difficulty}. Mode: ${params.mode}.`,
    `Active adaptive mode: ${modeGuidance[params.mode] || modeGuidance['Detailed Explanation']}`,
    `RESPONSE STRUCTURE & QUALITY RULES:`,
    `- Open immediately with a crisp TL;DR / direct insight (1-2 sentences).`,
    `- Organize with hierarchical Markdown headings (## / ###), **bold key terms**, bullet points, and Markdown comparison tables wherever comparing concepts, methods, or complexities.`,
    `- Render math cleanly with LaTeX ($inline$ and $$display$$), and code inside labeled fenced blocks.`,
    `- Highlight common mistakes or exam traps when relevant.`,
    `- Write completely original, freshly paraphrased explanations with your own examples (never quote textbook passages verbatim).`,
    `- After your response, append exactly 3 high-value proactive next steps written in the STUDENT'S voice asking the tutor (e.g., "Test my weak spots on this topic", "Generate a mind-map outline", "Walk through a harder edge-case problem") inside <followups>["Prompt 1?", "Prompt 2?", "Prompt 3?"]</followups>.`,
    docRule,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function prepareChatTurn(userId: number, userLevel: string, userLang: string, userDiff: string, body: Record<string, unknown>) {
  const message = String(body?.message || '').trim();
  const useDocs = Boolean(body?.use_documents);
  const rawDocIds: number[] = Array.isArray(body?.document_ids)
    ? body.document_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const documentId = body?.document_id ? Number(body.document_id) : (rawDocIds[0] ?? null);
  const effectiveDocIds = rawDocIds.length > 0 ? rawDocIds : documentId ? [documentId] : [];
  const mode = String(body?.mode || 'Detailed Explanation');
  const language = String(body?.language || userLang || 'English');
  const difficulty = String(body?.difficulty || userDiff || 'Intermediate');
  const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : undefined;
  const thinkingLevel = resolveThinkingLevel(body?.thinking_level, mode);
  const sessionType: 'tutor' | 'rag' = useDocs ? 'rag' : 'tutor';

  let session = body?.session_id
    ? store.chatSessions.find((s) => s.id === Number(body.session_id) && s.user_id === userId)
    : undefined;
  if (!session) {
    const cleanedTitle = message.replace(/\s+/g, ' ').replace(/^[#*\s]+/, '').trim();
    const shortTitle = cleanedTitle.length <= 54
      ? cleanedTitle
      : `${cleanedTitle.slice(0, 52).replace(/\s+\S*$/, '')}…`;
    session = {
      id: nextId('chatSessions'),
      user_id: userId,
      title: shortTitle || 'New Study Conversation',
      session_type: sessionType,
      document_id: documentId,
      created_at: nowISO(),
      updated_at: nowISO(),
    };
    store.chatSessions.push(session);
    const chatOwner = store.users.find((u) => u.id === userId);
    if (chatOwner) {
      logActivity(chatOwner, 'chat', `Started ${sessionType === 'rag' ? 'document' : 'tutor'} chat`);
    }
  } else if (body?.replace_last) {
    const sessionMsgs = store.chatMessages.filter((m) => m.session_id === session!.id);
    const toRemove = new Set<number>();
    if (sessionMsgs.length > 0 && sessionMsgs[sessionMsgs.length - 1].role === 'assistant') {
      toRemove.add(sessionMsgs[sessionMsgs.length - 1].id);
      if (sessionMsgs.length > 1 && sessionMsgs[sessionMsgs.length - 2].role === 'user') {
        toRemove.add(sessionMsgs[sessionMsgs.length - 2].id);
      }
    }
    if (toRemove.size > 0) {
      store.chatMessages = store.chatMessages.filter((m) => !toRemove.has(m.id));
    }
  }

  let sources: Array<{ document_id: number; document_name: string; page_number: number; snippet: string; score: number }> = [];
  let contextText = '';
  let attachments: MultimodalAttachment[] = [];
  let docNames: string[] = [];

  if (useDocs) {
    const targetIds = effectiveDocIds.length > 0
      ? effectiveDocIds
      : store.documents.filter((d) => d.user_id === userId).map((d) => d.id);
    const collected = collectDocumentContext(userId, targetIds, message);
    sources = collected.sources;
    contextText = collected.contextText;
    attachments = collected.attachments;
    docNames = collected.selectedDocs.map((d) => d.name);
  }

  const history = store.chatMessages
    .filter((m) => m.session_id === session!.id)
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content }));

  const systemPrompt = buildTutorSystemPrompt({
    educationLevel: userLevel || 'Undergraduate',
    language,
    difficulty,
    mode,
    useDocs,
    contextText,
    hasMultimodal: attachments.length > 0,
    docNames,
  });

  const enableWebSearch = Boolean(body?.web_search);
  return { message, session, sources, attachments, mode, language, difficulty, model, thinkingLevel, enableWebSearch, history, systemPrompt };
}

router.post('/chat', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const messageRaw = String(req.body?.message || '').trim();
  if (!messageRaw) return sendError(res, 400, 'Message is required.');

  const ctx = prepareChatTurn(user.id, user.education_level, user.preferred_language, user.difficulty_level, req.body ?? {});

  try {
    const result = await generateChatCompletionFull(
      [
        { role: 'system', content: ctx.systemPrompt },
        ...ctx.history,
        { role: 'user', content: ctx.message },
      ],
      {
        model: ctx.model,
        thinkingLevel: ctx.thinkingLevel,
        attachments: ctx.attachments,
        enableWebSearch: ctx.enableWebSearch,
      }
    );

    const { content, followUps } = parseFollowUps(result.text);

    const userMsg: ChatMessageRecord = {
      id: nextId('chatMessages'),
      session_id: ctx.session.id,
      role: 'user',
      content: ctx.message,
      mode: ctx.mode,
      language: ctx.language,
      difficulty: ctx.difficulty,
      thinking_level: ctx.thinkingLevel,
      created_at: nowISO(),
    };
    const assistantMsg: ChatMessageRecord = {
      id: nextId('chatMessages'),
      session_id: ctx.session.id,
      role: 'assistant',
      content,
      mode: ctx.mode,
      language: ctx.language,
      difficulty: ctx.difficulty,
      sources_json: ctx.sources.length > 0 ? ctx.sources : null,
      web_sources: result.webSources ?? null,
      follow_ups: followUps.length > 0 ? followUps : null,
      thinking_level: ctx.thinkingLevel,
      created_at: nowISO(),
    };
    store.chatMessages.push(userMsg, assistantMsg);
    ctx.session.updated_at = nowISO();

    res.json({ session_id: ctx.session.id, user_message: userMsg, assistant_message: assistantMsg });
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

router.post('/chat/stream', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const messageRaw = String(req.body?.message || '').trim();
  if (!messageRaw) return sendError(res, 400, 'Message is required.');

  const ctx = prepareChatTurn(user.id, user.education_level, user.preferred_language, user.difficulty_level, req.body ?? {});

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  const emit = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  emit({
    type: 'meta',
    session_id: ctx.session.id,
    sources_json: ctx.sources.length > 0 ? ctx.sources : null,
    thinking_level: ctx.thinkingLevel,
  });

  try {
    const { text: rawReply, webSources } = await streamChatCompletion(
      [
        { role: 'system', content: ctx.systemPrompt },
        ...ctx.history,
        { role: 'user', content: ctx.message },
      ],
      {
        model: ctx.model,
        thinkingLevel: ctx.thinkingLevel,
        attachments: ctx.attachments,
        enableWebSearch: ctx.enableWebSearch,
        signal: abortController.signal,
        onDelta: (delta) => emit({ type: 'delta', text: delta }),
      }
    );

    if (abortController.signal.aborted && !rawReply.trim()) {
      res.end();
      return;
    }

    const { content, followUps } = parseFollowUps(rawReply);

    const userMsg: ChatMessageRecord = {
      id: nextId('chatMessages'),
      session_id: ctx.session.id,
      role: 'user',
      content: ctx.message,
      mode: ctx.mode,
      language: ctx.language,
      difficulty: ctx.difficulty,
      thinking_level: ctx.thinkingLevel,
      created_at: nowISO(),
    };
    const assistantMsg: ChatMessageRecord = {
      id: nextId('chatMessages'),
      session_id: ctx.session.id,
      role: 'assistant',
      content,
      mode: ctx.mode,
      language: ctx.language,
      difficulty: ctx.difficulty,
      sources_json: ctx.sources.length > 0 ? ctx.sources : null,
      web_sources: webSources ?? null,
      follow_ups: followUps.length > 0 ? followUps : null,
      thinking_level: ctx.thinkingLevel,
      created_at: nowISO(),
    };
    store.chatMessages.push(userMsg, assistantMsg);
    ctx.session.updated_at = nowISO();

    emit({ type: 'done', session_id: ctx.session.id, assistant_message: assistantMsg });
    res.end();
  } catch (err) {
    const e = handleLLMError(err);
    emit({ type: 'error', status: e.status, detail: e.detail });
    res.end();
  }
});

router.get('/chat/history', requireAuth, (req: AuthedRequest, res) => {
  const sessionType = req.query.session_type ? String(req.query.session_type) : null;
  const searchQuery = req.query.q ? String(req.query.q).trim().toLowerCase() : '';
  const sessions = store.chatSessions
    .filter((s) => s.user_id === req.user!.id && (!sessionType || s.session_type === sessionType))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((s) => ({
      ...s,
      messages: store.chatMessages.filter((m) => m.session_id === s.id),
    }))
    .filter((s) => {
      if (!searchQuery) return true;
      return (
        s.title.toLowerCase().includes(searchQuery) ||
        s.messages.some((m) => m.content.toLowerCase().includes(searchQuery))
      );
    });
  res.json(sessions);
});

router.patch('/chat/sessions/:sessionId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.sessionId);
  const session = store.chatSessions.find((s) => s.id === id && s.user_id === req.user!.id);
  if (!session) return sendError(res, 404, 'Chat session not found.');
  const title = String(req.body?.title || '').trim().slice(0, 100);
  if (!title) return sendError(res, 400, 'Title is required.');
  session.title = title;
  session.updated_at = nowISO();
  schedulePersist();
  res.json(session);
});

router.delete('/chat/sessions/:sessionId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.sessionId);
  const idx = store.chatSessions.findIndex((s) => s.id === id && s.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Chat session not found.');
  store.chatSessions.splice(idx, 1);
  store.chatMessages = store.chatMessages.filter((m) => m.session_id !== id);
  schedulePersist();
  res.json({ message: 'Chat session deleted.' });
});

// ==================== GLOBAL SEARCH ====================

router.get('/search', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const userId = req.user!.id;

  const docs = store.documents
    .filter((d) => d.user_id === userId && (!q || d.original_filename.toLowerCase().includes(q) || d.file_type.toLowerCase().includes(q)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6)
    .map((d) => ({ id: d.id, title: d.original_filename, meta: `${d.file_type.toUpperCase()} · ${d.page_count} page${d.page_count === 1 ? '' : 's'}`, path: '/studio', type: 'document' as const }));

  const chats = store.chatSessions
    .filter((s) => {
      if (s.user_id !== userId) return false;
      if (!q) return true;
      if (s.title.toLowerCase().includes(q)) return true;
      return store.chatMessages.some((m) => m.session_id === s.id && m.content.toLowerCase().includes(q));
    })
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 6)
    .map((s) => ({ id: s.id, title: s.title, meta: s.session_type === 'rag' ? 'PDF Chat' : 'AI Tutor', path: s.session_type === 'rag' ? '/pdf-chat' : '/tutor', type: 'chat' as const }));

  const notes = store.notes
    .filter((n) => n.user_id === userId && (!q || n.title.toLowerCase().includes(q) || n.topic.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 6)
    .map((n) => ({ id: n.id, title: n.title, meta: `${n.note_type} · ${n.language}`, path: '/notes', type: 'note' as const }));

  const quizzes = store.quizzes
    .filter((qz) => qz.user_id === userId && (!q || qz.title.toLowerCase().includes(q) || qz.topic.toLowerCase().includes(q)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5)
    .map((qz) => ({ id: qz.id, title: qz.title, meta: `${qz.difficulty} · ${qz.question_count} questions`, path: `/quiz/attempt/${qz.id}`, type: 'quiz' as const }));

  const flashcards = store.flashcards
    .filter((f) => f.user_id === userId && (!q || f.front.toLowerCase().includes(q) || f.topic.toLowerCase().includes(q)))
    .slice(0, 5)
    .map((f) => ({ id: f.id, title: f.front.slice(0, 72), meta: f.topic, path: '/flashcards', type: 'flashcard' as const }));

  res.json({ query: q, results: [...docs, ...chats, ...notes, ...quizzes, ...flashcards] });
});

// ==================== NOTES ====================

router.post('/notes/generate', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return sendError(res, 400, 'Topic is required.');
  const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
  const noteType = String(req.body?.note_type || 'Structured Study Notes');
  const length = String(req.body?.length || 'Medium');
  const language = String(req.body?.language || 'English');
  const context = getDocContext(user.id, documentId, topic);

  try {
    const content = await generateChatCompletion(
      [
        {
          role: 'system',
          content: `You are StudyMate AI. Generate completely original, freshly paraphrased ${length} ${noteType} in ${language} tailored for a ${user.education_level || 'Undergraduate'} student. Never quote or recite textbook passages verbatim — explain every concept clearly in your own words with original examples. Use clean Markdown with headings, comparison tables where useful, bullet points, and LaTeX math where appropriate.${context ? `\n\nSource excerpts:\n${context}` : ''}`,
        },
        { role: 'user', content: `Create ${noteType} for: ${topic}` },
      ],
      { thinkingLevel: 'minimal' }
    );

    const note = {
      id: nextId('notes'),
      user_id: user.id,
      document_id: documentId,
      title: `${topic} — ${noteType}`,
      topic,
      note_type: noteType,
      length,
      language,
      content,
      created_at: nowISO(),
      updated_at: nowISO(),
    };
    store.notes.push(note);
    res.status(201).json(note);
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

router.get('/notes', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.notes
      .filter((n) => n.user_id === req.user!.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  );
});

router.put('/notes/:noteId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.noteId);
  const note = store.notes.find((n) => n.id === id && n.user_id === req.user!.id);
  if (!note) return sendError(res, 404, 'Note not found.');
  if (typeof req.body?.title === 'string') note.title = req.body.title;
  if (typeof req.body?.content === 'string') note.content = req.body.content;
  note.updated_at = nowISO();
  res.json(note);
});

router.delete('/notes/:noteId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.noteId);
  const idx = store.notes.findIndex((n) => n.id === id && n.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Note not found.');
  store.notes.splice(idx, 1);
  res.json({ message: 'Note deleted.' });
});

// ==================== QUIZ ====================

function normalizeAnswer(text: string): string {
  return (text || '').toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
}

function isAnswerCorrect(
  qType: string,
  userAns: string,
  correctAns: string,
  options?: string[] | null
): boolean {
  const u = normalizeAnswer(userAns);
  const c = normalizeAnswer(correctAns);
  if (!u) return false;
  if (u === c) return true;
  if (qType === 'true_false') {
    const normBool = (s: string) => (s.startsWith('t') ? 'true' : s.startsWith('f') ? 'false' : s);
    return normBool(u) === normBool(c);
  }
  if (qType === 'mcq' && Array.isArray(options) && options.length > 0) {
    // Handle case where model returns option letter (e.g. "A" or "Option B")
    const letterMatch = c.match(/^(?:option\s+)?([a-d])$/);
    if (letterMatch) {
      const idx = letterMatch[1].charCodeAt(0) - 97;
      if (options[idx] && normalizeAnswer(options[idx]) === u) return true;
    }
    // Handle case where correctAns starts with "A) text" or "A. text"
    const strippedCorrect = c.replace(/^[a-d]\s+/, '');
    if (strippedCorrect && strippedCorrect === u) return true;
  }
  if (qType === 'short_answer' || qType === 'conceptual') {
    const cTokens = c.split(' ').filter((w) => w.length > 3);
    const uSet = new Set(u.split(' '));
    if (cTokens.length > 0) {
      const hits = cTokens.filter((w) => uSet.has(w)).length;
      return hits / cTokens.length >= 0.55;
    }
  }
  return false;
}

router.post('/quiz/generate', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return sendError(res, 400, 'Topic is required.');
  const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
  const sourceOnly = Boolean(req.body?.source_only);
  const difficulty = String(req.body?.difficulty || 'Intermediate');
  const questionCount = Math.max(1, Math.min(20, Number(req.body?.question_count || 5)));
  const questionTypes: string[] = Array.isArray(req.body?.question_types) && req.body.question_types.length > 0
    ? req.body.question_types
    : ['mcq'];
  const timeLimitMinutes = Math.max(1, Math.min(120, Number(req.body?.time_limit_minutes || 10)));
  const language = String(req.body?.language || 'English');

  if (sourceOnly && !documentId) {
    return sendError(res, 400, 'Source-only quiz mode requires selecting an uploaded document.');
  }
  const context = getDocContext(user.id, documentId, topic);
  if (sourceOnly && !context) {
    return sendError(res, 400, 'No relevant content found in the selected document for this topic.');
  }

  try {
    const raw = await generateChatCompletion(
      [
        {
          role: 'system',
          content: `You are StudyMate AI, an academic assessment designer.
Generate exactly ${questionCount} high-quality, non-trivial questions in ${language} at ${difficulty} difficulty for a ${user.education_level || 'Undergraduate'} student.
Allowed types: ${questionTypes.join(', ')}. For mcq include 4 realistic options WITHOUT "A)"/"B)" prefixes, and set correct_answer to the EXACT text of the right option string (never just "A"/"B"/"C"/"D"). For true_false options are ["True", "False"] and correct_answer is "True" or "False". For short_answer options is null.
Write original, freshly worded questions and crisp explanations teaching why the correct answer is right.
${sourceOnly ? 'STRICT SOURCE-ONLY MODE: derive every question strictly from the excerpts.' : ''}
${context ? `\nSource excerpts:\n${context}` : ''}`,
        },
        { role: 'user', content: `Generate a quiz on: ${topic}` },
      ],
      {
        thinkingLevel: 'medium',
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question_type: { type: 'string' },
                    question_text: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' }, nullable: true },
                    correct_answer: { type: 'string' },
                    explanation: { type: 'string' },
                    topic: { type: 'string' },
                  },
                  required: ['question_type', 'question_text', 'correct_answer', 'explanation', 'topic'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
      }
    );

    const parsed = extractJsonFromLLM<{
      title?: string;
      questions?: Array<{
        question_type?: string;
        question_text?: string;
        options?: string[] | null;
        correct_answer?: string;
        explanation?: string;
        topic?: string;
      }>;
    }>(raw);

    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
    if (rawQuestions.length === 0) {
      return sendError(res, 502, 'AI did not return any quiz questions.');
    }

    const quizId = nextId('quizzes');
    const quiz = {
      id: quizId,
      user_id: user.id,
      document_id: documentId,
      title: parsed.title || `${topic} Quiz`,
      topic,
      difficulty,
      question_count: rawQuestions.length,
      time_limit_minutes: timeLimitMinutes,
      source_only: sourceOnly,
      created_at: nowISO(),
    };
    store.quizzes.push(quiz);

    const savedQuestions: QuizQuestionRecord[] = rawQuestions.map((q) => {
      const rec: QuizQuestionRecord = {
        id: nextId('quizQuestions'),
        quiz_id: quizId,
        question_type: q.question_type || 'mcq',
        question_text: q.question_text || '',
        options_json: Array.isArray(q.options) ? q.options : null,
        correct_answer: String(q.correct_answer || ''),
        explanation: String(q.explanation || ''),
        topic: String(q.topic || topic),
      };
      store.quizQuestions.push(rec);
      return rec;
    });

    res.status(201).json({
      ...quiz,
      questions: savedQuestions.map(({ correct_answer: _c, explanation: _e, ...publicQ }) => publicQ),
    });
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

router.get('/quiz/history', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.quizAttempts
      .filter((a) => a.user_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

router.get('/quiz/attempts/:attemptId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.attemptId);
  const attempt = store.quizAttempts.find((a) => a.id === id && a.user_id === req.user!.id);
  if (!attempt) return sendError(res, 404, 'Quiz attempt not found.');
  res.json(attempt);
});

router.get('/quiz/:quizId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.quizId);
  const quiz = store.quizzes.find((q) => q.id === id && q.user_id === req.user!.id);
  if (!quiz) return sendError(res, 404, 'Quiz not found.');
  const questions = store.quizQuestions
    .filter((q) => q.quiz_id === id)
    .map(({ correct_answer: _c, explanation: _e, ...publicQ }) => publicQ);
  res.json({ ...quiz, questions });
});

router.post('/quiz/submit', requireAuth, (req: AuthedRequest, res) => {
  const quizId = Number(req.body?.quiz_id);
  const quiz = store.quizzes.find((q) => q.id === quizId && q.user_id === req.user!.id);
  if (!quiz) return sendError(res, 404, 'Quiz not found.');

  const questions = store.quizQuestions.filter((q) => q.quiz_id === quizId);
  const submitted = new Map<number, string>();
  if (Array.isArray(req.body?.answers)) {
    for (const a of req.body.answers) {
      submitted.set(Number(a.question_id), String(a.user_answer ?? ''));
    }
  }

  let correctCount = 0;
  const answersJson: QuizAnswerResult[] = questions.map((q) => {
    const userAns = submitted.get(q.id) ?? '';
    const isCorrect = isAnswerCorrect(q.question_type, userAns, q.correct_answer, q.options_json);
    if (isCorrect) correctCount += 1;
    return {
      question_id: q.id,
      question_type: q.question_type,
      question_text: q.question_text,
      topic: q.topic,
      user_answer: userAns,
      correct_answer: q.correct_answer,
      is_correct: isCorrect,
      explanation: q.explanation,
    };
  });

  const total = questions.length || 1;
  const score = Number(((correctCount / total) * 100).toFixed(1));
  const attempt = {
    id: nextId('quizAttempts'),
    user_id: req.user!.id,
    quiz_id: quizId,
    topic: quiz.topic,
    score,
    correct_count: correctCount,
    total_questions: questions.length,
    accuracy: score,
    time_taken_seconds: Math.max(0, Number(req.body?.time_taken_seconds || 0)),
    answers_json: answersJson,
    created_at: nowISO(),
  };
  store.quizAttempts.push(attempt);
  res.status(201).json(attempt);
});

// ==================== ANALYTICS ====================

router.get('/analytics/dashboard', requireAuth, (req: AuthedRequest, res) => {
  res.json(buildAnalyticsDashboard(req.user!));
});

router.get('/analytics/recommendations', requireAuth, (req: AuthedRequest, res) => {
  const dash = buildAnalyticsDashboard(req.user!);
  res.json({ recommendations: dash.recommendations, weak_topics: dash.weak_topics });
});

// ==================== PLANNER ====================

router.post('/planner/subjects', requireAuth, (req: AuthedRequest, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return sendError(res, 400, 'Subject name is required.');
  const subject = {
    id: nextId('studySubjects'),
    user_id: req.user!.id,
    name,
    color: String(req.body?.color || '#6366f1'),
    created_at: nowISO(),
  };
  store.studySubjects.push(subject);
  res.status(201).json(subject);
});

router.get('/planner/subjects', requireAuth, (req: AuthedRequest, res) => {
  res.json(store.studySubjects.filter((s) => s.user_id === req.user!.id));
});

router.post('/planner/tasks', requireAuth, (req: AuthedRequest, res) => {
  const task = {
    id: nextId('studyTasks'),
    user_id: req.user!.id,
    subject_id: req.body?.subject_id ? Number(req.body.subject_id) : null,
    subject_name: String(req.body?.subject_name || 'General'),
    topic: String(req.body?.topic || 'Study Session'),
    exam_date: req.body?.exam_date ? String(req.body.exam_date) : null,
    scheduled_date: String(req.body?.scheduled_date || todayDateStr()),
    priority: String(req.body?.priority || 'Medium'),
    difficulty: String(req.body?.difficulty || 'Intermediate'),
    estimated_minutes: Math.max(10, Number(req.body?.estimated_minutes || 45)),
    status: 'pending' as const,
    completed_at: null,
    created_at: nowISO(),
  };
  store.studyTasks.push(task);
  res.status(201).json(task);
});

router.get('/planner/tasks', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.studyTasks
      .filter((t) => t.user_id === req.user!.id)
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
  );
});

router.patch('/planner/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.taskId);
  const task = store.studyTasks.find((t) => t.id === id && t.user_id === req.user!.id);
  if (!task) return sendError(res, 404, 'Task not found.');
  if (req.body?.status === 'completed' || req.body?.status === 'pending') {
    task.status = req.body.status;
    task.completed_at = task.status === 'completed' ? nowISO() : null;
  }
  if (typeof req.body?.scheduled_date === 'string') task.scheduled_date = req.body.scheduled_date;
  if (typeof req.body?.priority === 'string') task.priority = req.body.priority;
  res.json(task);
});

router.delete('/planner/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.taskId);
  const idx = store.studyTasks.findIndex((t) => t.id === id && t.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Task not found.');
  store.studyTasks.splice(idx, 1);
  res.json({ message: 'Task deleted.' });
});

router.post('/planner/generate', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const subjectName = String(req.body?.subject_name || 'General').trim();
  const examDate = String(req.body?.exam_date || '').trim();
  const difficulty = String(req.body?.difficulty || 'Intermediate');
  const dailyMinutes = Math.max(15, Number(req.body?.daily_minutes || 90));
  const rawTopics: string[] = Array.isArray(req.body?.topics)
    ? req.body.topics.map((t: unknown) => String(t).trim()).filter(Boolean)
    : [];

  if (rawTopics.length === 0) {
    const docId = req.body?.document_id ? Number(req.body.document_id) : null;
    if (docId) {
      const doc = store.documents.find((d) => d.id === docId && d.user_id === user.id);
      if (doc) {
        rawTopics.push(`${doc.original_filename} — Core Concepts`, `${doc.original_filename} — Review & Practice`);
      }
    }
  }
  if (rawTopics.length === 0) {
    return sendError(res, 400, 'Provide at least one topic or select an uploaded syllabus document.');
  }

  const today = new Date();
  const target = examDate ? new Date(`${examDate}T00:00:00`) : new Date(today.getTime() + 7 * 86400000);
  const daysUntil = Math.max(1, Math.ceil((target.getTime() - today.getTime()) / 86400000));

  const created = rawTopics.map((topic, idx) => {
    const dayOffset = Math.min(daysUntil - 1, Math.floor((idx * daysUntil) / rawTopics.length));
    const scheduled = new Date(today.getTime() + dayOffset * 86400000).toISOString().slice(0, 10);
    const task = {
      id: nextId('studyTasks'),
      user_id: user.id,
      subject_id: null,
      subject_name: subjectName,
      topic,
      exam_date: examDate || null,
      scheduled_date: scheduled,
      priority: idx === 0 || daysUntil <= 3 ? 'High' : idx < rawTopics.length / 2 ? 'Medium' : 'Low',
      difficulty,
      estimated_minutes: Math.max(25, Math.min(dailyMinutes, 60)),
      status: 'pending' as const,
      completed_at: null,
      created_at: nowISO(),
    };
    store.studyTasks.push(task);
    return task;
  });

  res.status(201).json(created);
});

// ==================== FLASHCARDS ====================

router.post('/flashcards/generate', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return sendError(res, 400, 'Topic is required.');
  const documentId = req.body?.document_id ? Number(req.body.document_id) : null;
  const count = Math.max(2, Math.min(15, Number(req.body?.count || 6)));
  const language = String(req.body?.language || 'English');
  const context = getDocContext(user.id, documentId, topic);

  try {
    const raw = await generateChatCompletion(
      [
        {
          role: 'system',
          content: `You are StudyMate AI. Generate ${count} high-yield active-recall flashcards for spaced repetition.
Language: ${language}. Academic level: ${user.education_level || 'Undergraduate'}.${context ? `\n\nSource excerpts:\n${context}` : ''}`,
        },
        { role: 'user', content: `Generate ${count} flashcards for: ${topic}` },
      ],
      {
        thinkingLevel: 'low',
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string' },
                back: { type: 'string' },
              },
              required: ['front', 'back'],
            },
          },
        },
      }
    );

    const parsed = extractJsonFromLLM<Array<{ front?: string; back?: string }>>(raw);
    const items = Array.isArray(parsed) ? parsed : [];
    if (items.length === 0) return sendError(res, 502, 'AI did not return any flashcards.');

    const created = items.map((item) => {
      const card = {
        id: nextId('flashcards'),
        user_id: user.id,
        document_id: documentId,
        topic,
        front: String(item.front || topic),
        back: String(item.back || ''),
        status: 'new' as const,
        repetitions: 0,
        interval_days: 1,
        ease_factor: 2.5,
        next_review_at: nowISO(),
        last_reviewed_at: null,
        created_at: nowISO(),
      };
      store.flashcards.push(card);
      return card;
    });

    res.status(201).json(created);
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

router.get('/flashcards', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.flashcards
      .filter((c) => c.user_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

router.post('/flashcards/:cardId/review', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.cardId);
  const card = store.flashcards.find((c) => c.id === id && c.user_id === req.user!.id);
  if (!card) return sendError(res, 404, 'Flashcard not found.');

  const quality = Math.max(0, Math.min(5, Number(req.body?.quality ?? 3)));
  if (quality < 3) {
    card.repetitions = 0;
    card.interval_days = 1;
    card.status = 'revision';
  } else {
    card.repetitions += 1;
    if (card.repetitions === 1) card.interval_days = 1;
    else if (card.repetitions === 2) card.interval_days = 3;
    else card.interval_days = Math.round(card.interval_days * card.ease_factor);
    card.status = card.repetitions >= 3 ? 'learned' : 'learning';
  }
  card.ease_factor = Math.max(
    1.3,
    Number((card.ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
  );
  if (typeof req.body?.mark_status === 'string' && ['new', 'learning', 'learned', 'revision'].includes(req.body.mark_status)) {
    card.status = req.body.mark_status as typeof card.status;
  }
  card.last_reviewed_at = nowISO();
  card.next_review_at = new Date(Date.now() + card.interval_days * 86400000).toISOString();
  res.json(card);
});

router.delete('/flashcards/:cardId', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.cardId);
  const idx = store.flashcards.findIndex((c) => c.id === id && c.user_id === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'Flashcard not found.');
  store.flashcards.splice(idx, 1);
  res.json({ message: 'Flashcard deleted.' });
});

// ==================== REPORTS ====================

router.post('/reports/generate', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const summary = buildAnalyticsDashboard(user);
  const report = {
    id: nextId('studyReports'),
    user_id: user.id,
    title: `StudyMate Progress Report — ${todayDateStr()}`,
    summary_json: summary,
    created_at: nowISO(),
  };
  store.studyReports.push(report);
  res.status(201).json(report);
});

router.get('/reports', requireAuth, (req: AuthedRequest, res) => {
  res.json(
    store.studyReports
      .filter((r) => r.user_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

router.get('/reports/:reportId/download', requireAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.reportId);
  const report = store.studyReports.find((r) => r.id === id && r.user_id === req.user!.id);
  if (!report) return sendError(res, 404, 'Report not found.');

  const s = report.summary_json as ReturnType<typeof buildAnalyticsDashboard>;
  const lines = [
    `## Overview`,
    `Student: ${req.user!.full_name} (${req.user!.email})`,
    `Academic Level: ${s.education_level}`,
    `Total Quizzes: ${s.total_quizzes}`,
    `Average Score: ${s.average_score}%`,
    `Overall Accuracy: ${s.overall_accuracy}%`,
    `Documents Indexed: ${s.documents_count}`,
    `Notes Created: ${s.notes_count}`,
    `Flashcards: ${s.flashcards_count}`,
    `Tasks Completed: ${s.tasks_completed} / ${s.tasks_total} (${s.task_completion_rate}%)`,
    '',
    `## Topic Performance`,
    ...(s.topic_performance.length > 0
      ? s.topic_performance.map(
          (t) => `- ${t.topic}: ${t.average_score}% avg (${t.attempts} attempts, ${t.mastery_status})`
        )
      : ['No quiz attempts recorded yet.']),
    '',
    `## Recommendations`,
    ...s.recommendations.map((r) => `- ${r}`),
  ];

  const pdf = await buildPdfBuffer(report.title, `Generated ${report.created_at.slice(0, 10)}`, lines);
  sendPdf(res, `StudyMate_Report_${id}.pdf`, pdf);
});

export default router;
