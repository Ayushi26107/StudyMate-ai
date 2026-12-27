export interface UserRecord {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role?: 'admin' | 'user';
  auth_provider?: 'local' | 'google';
  avatar_url?: string | null;
  preferred_language: string;
  difficulty_level: string;
  education_level: string;
  study_goal: string;
  daily_study_minutes: number;
  is_active: boolean;
  last_login_at?: string | null;
  login_count?: number;
  privacy_accepted_at?: string | null;
  created_at: string;
}

export interface ActivityLogRecord {
  id: number;
  user_id: number;
  user_email: string;
  user_name: string;
  action: 'register' | 'login' | 'logout' | 'admin_claim' | 'status_change' | 'account_deleted' | 'document_upload' | 'chat';
  details: string;
  created_at: string;
}

export interface AdminConfigRecord {
  claimed_admin_email?: string;
  claimed_admin_password_hash?: string;
  claimed_at?: string;
}

export interface DocumentRecord {
  id: number;
  user_id: number;
  filename: string;
  original_filename: string;
  file_type: string;
  mime_type?: string;
  is_multimodal?: boolean;
  file_size: number;
  page_count: number;
  chunk_count: number;
  status: string;
  created_at: string;
}

export interface StoredFileBlob {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}

export interface DocumentChunkRecord {
  id: number;
  document_id: number;
  user_id: number;
  document_name: string;
  page_number: number;
  chunk_index: number;
  content: string;
}

export interface SourceCitation {
  document_id: number;
  document_name: string;
  page_number: number;
  snippet: string;
  score: number;
}

export interface WebSource {
  url: string;
  title?: string;
}

export interface ChatMessageRecord {
  id: number;
  session_id: number;
  role: 'user' | 'assistant';
  content: string;
  mode?: string | null;
  language?: string | null;
  difficulty?: string | null;
  sources_json?: SourceCitation[] | null;
  web_sources?: WebSource[] | null;
  follow_ups?: string[] | null;
  thinking_level?: string | null;
  created_at: string;
}

export interface ChatSessionRecord {
  id: number;
  user_id: number;
  title: string;
  session_type: 'tutor' | 'rag';
  document_id?: number | null;
  created_at: string;
  updated_at: string;
}

export interface NoteRecord {
  id: number;
  user_id: number;
  document_id?: number | null;
  title: string;
  topic: string;
  note_type: string;
  length: string;
  language: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestionRecord {
  id: number;
  quiz_id: number;
  question_type: string;
  question_text: string;
  options_json?: string[] | null;
  correct_answer: string;
  explanation: string;
  topic: string;
}

export interface QuizRecord {
  id: number;
  user_id: number;
  document_id?: number | null;
  title: string;
  topic: string;
  difficulty: string;
  question_count: number;
  time_limit_minutes: number;
  source_only: boolean;
  created_at: string;
}

export interface QuizAnswerResult {
  question_id: number;
  question_type: string;
  question_text: string;
  topic: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
}

export interface QuizAttemptRecord {
  id: number;
  user_id: number;
  quiz_id: number;
  topic: string;
  score: number;
  correct_count: number;
  total_questions: number;
  accuracy: number;
  time_taken_seconds: number;
  answers_json: QuizAnswerResult[];
  created_at: string;
}

export interface StudySubjectRecord {
  id: number;
  user_id: number;
  name: string;
  color: string;
  created_at: string;
}

export interface StudyTaskRecord {
  id: number;
  user_id: number;
  subject_id?: number | null;
  subject_name: string;
  topic: string;
  exam_date?: string | null;
  scheduled_date: string;
  priority: string;
  difficulty: string;
  estimated_minutes: number;
  status: 'pending' | 'completed';
  completed_at?: string | null;
  created_at: string;
}

export interface FlashcardRecord {
  id: number;
  user_id: number;
  document_id?: number | null;
  topic: string;
  front: string;
  back: string;
  status: 'new' | 'learning' | 'learned' | 'revision';
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
  last_reviewed_at?: string | null;
  created_at: string;
}

export interface StudyReportRecord {
  id: number;
  user_id: number;
  title: string;
  summary_json: Record<string, unknown>;
  created_at: string;
}

export interface AIToolArtifactRecord {
  id: number;
  user_id: number;
  document_id?: number | null;
  tool_type: string;
  topic: string;
  title: string;
  language: string;
  content_text: string;
  content_json?: Record<string, unknown> | null;
  created_at: string;
}

export interface StudySessionRecord {
  id: number;
  user_id: number;
  subject: string;
  topic: string;
  duration_minutes: number;
  session_type: string;
  completed: boolean;
  session_date: string;
  created_at: string;
}

export interface DailyGoalRecord {
  id: number;
  user_id: number;
  goal_date: string;
  target_minutes: number;
  target_quizzes: number;
  target_flashcards: number;
}

export interface AssignmentRecord {
  id: number;
  user_id: number;
  title: string;
  subject: string;
  description: string;
  due_date: string;
  priority: string;
  status: 'pending' | 'completed';
  created_at: string;
}

export interface ExamRecord {
  id: number;
  user_id: number;
  exam_name: string;
  subject: string;
  exam_date: string;
  target_score: number;
  created_at: string;
}

export interface BookmarkRecord {
  id: number;
  user_id: number;
  title: string;
  item_type: string;
  subject: string;
  url_or_path: string;
  note: string;
  created_at: string;
}

import fs from 'node:fs';
import path from 'node:path';

export const store = {
  users: [] as UserRecord[],
  documents: [] as DocumentRecord[],
  documentChunks: [] as DocumentChunkRecord[],
  chatSessions: [] as ChatSessionRecord[],
  chatMessages: [] as ChatMessageRecord[],
  notes: [] as NoteRecord[],
  quizzes: [] as QuizRecord[],
  quizQuestions: [] as QuizQuestionRecord[],
  quizAttempts: [] as QuizAttemptRecord[],
  studySubjects: [] as StudySubjectRecord[],
  studyTasks: [] as StudyTaskRecord[],
  flashcards: [] as FlashcardRecord[],
  studyReports: [] as StudyReportRecord[],
  aiToolArtifacts: [] as AIToolArtifactRecord[],
  studySessions: [] as StudySessionRecord[],
  dailyGoals: [] as DailyGoalRecord[],
  assignments: [] as AssignmentRecord[],
  exams: [] as ExamRecord[],
  bookmarks: [] as BookmarkRecord[],
  activityLogs: [] as ActivityLogRecord[],
  adminConfig: {} as AdminConfigRecord,
  mistakeReviews: new Set<string>(), // `${user_id}:${attempt_id}:${question_index}`
  readNotifications: new Set<string>(), // `${user_id}:${key}`
  fileBuffers: new Map<number, StoredFileBlob>(),
};

const counters = new Map<string, number>();

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'studymate_store.json');

let persistTimer: NodeJS.Timeout | null = null;
let loadedOnce = false;
let isDirty = false;

function ensureDataDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function loadStoreFromDisk() {
  if (loadedOnce) return;
  loadedOnce = true;
  try {
    ensureDataDirs();
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const data = JSON.parse(raw) as Record<string, unknown>;
    const arrayKeys = [
      'users', 'documents', 'documentChunks', 'chatSessions', 'chatMessages',
      'notes', 'quizzes', 'quizQuestions', 'quizAttempts', 'studySubjects',
      'studyTasks', 'flashcards', 'studyReports', 'aiToolArtifacts', 'studySessions',
      'dailyGoals', 'assignments', 'exams', 'bookmarks', 'activityLogs',
    ] as const;

    for (const key of arrayKeys) {
      if (Array.isArray(data[key])) {
        (store[key] as unknown[]) = data[key] as unknown[];
      }
    }
    if (data.adminConfig && typeof data.adminConfig === 'object') {
      store.adminConfig = data.adminConfig as AdminConfigRecord;
    }
    if (Array.isArray(data.mistakeReviews)) {
      store.mistakeReviews = new Set((data.mistakeReviews as unknown[]).map(String));
    }
    if (Array.isArray(data.readNotifications)) {
      store.readNotifications = new Set((data.readNotifications as unknown[]).map(String));
    }
    if (data.counters && typeof data.counters === 'object') {
      for (const [k, v] of Object.entries(data.counters as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) counters.set(k, v);
      }
    }

    // Rehydrate file metadata blobs lazily when files exist on disk
    for (const doc of store.documents) {
      const diskPath = path.join(UPLOADS_DIR, `${doc.id}.bin`);
      if (fs.existsSync(diskPath)) {
        try {
          const buffer = fs.readFileSync(diskPath);
          store.fileBuffers.set(doc.id, {
            buffer,
            mimeType: doc.mime_type || 'application/octet-stream',
            originalName: doc.original_filename,
          });
        } catch {
          // skip unreadable blob
        }
      }
    }
  } catch (err) {
    console.warn('[store] Could not load persisted state:', err instanceof Error ? err.message : err);
  }
}

export function saveFileBlobToDisk(docId: number, blob: StoredFileBlob) {
  store.fileBuffers.set(docId, blob);
  try {
    ensureDataDirs();
    const target = path.join(UPLOADS_DIR, `${docId}.bin`);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, blob.buffer);
    fs.renameSync(tmp, target);
  } catch (err) {
    console.warn('[store] Could not save upload blob:', err instanceof Error ? err.message : err);
  }
}

export function deleteFileBlobFromDisk(docId: number) {
  store.fileBuffers.delete(docId);
  try {
    const target = path.join(UPLOADS_DIR, `${docId}.bin`);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    // ignore missing file
  }
}

export function saveStoreNow() {
  try {
    ensureDataDirs();
    const payload = {
      users: store.users,
      documents: store.documents,
      documentChunks: store.documentChunks,
      chatSessions: store.chatSessions,
      chatMessages: store.chatMessages,
      notes: store.notes,
      quizzes: store.quizzes,
      quizQuestions: store.quizQuestions,
      quizAttempts: store.quizAttempts,
      studySubjects: store.studySubjects,
      studyTasks: store.studyTasks,
      flashcards: store.flashcards,
      studyReports: store.studyReports,
      aiToolArtifacts: store.aiToolArtifacts,
      studySessions: store.studySessions,
      dailyGoals: store.dailyGoals,
      assignments: store.assignments,
      exams: store.exams,
      bookmarks: store.bookmarks,
      activityLogs: store.activityLogs.slice(-500),
      adminConfig: store.adminConfig,
      mistakeReviews: Array.from(store.mistakeReviews),
      readNotifications: Array.from(store.readNotifications),
      counters: Object.fromEntries(counters.entries()),
      saved_at: nowISO(),
    };
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf-8');
    fs.renameSync(tmp, STORE_FILE);
    isDirty = false;
  } catch (err) {
    console.warn('[store] Could not persist state:', err instanceof Error ? err.message : err);
  }
}

export function schedulePersist() {
  isDirty = true;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStoreNow();
  }, 400);
  persistTimer.unref?.();
}

export function nextId(bucket: string): number {
  const next = (counters.get(bucket) ?? 0) + 1;
  counters.set(bucket, next);
  schedulePersist();
  return next;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function logActivity(
  user: Pick<UserRecord, 'id' | 'email' | 'full_name'>,
  action: ActivityLogRecord['action'],
  details: string
) {
  store.activityLogs.push({
    id: nextId('activityLogs'),
    user_id: user.id,
    user_email: user.email,
    user_name: user.full_name,
    action,
    details: details.slice(0, 220),
    created_at: nowISO(),
  });
  if (store.activityLogs.length > 500) {
    store.activityLogs.splice(0, store.activityLogs.length - 500);
  }
  schedulePersist();
}

export function toPublicUser(u: UserRecord) {
  const { password_hash: _ignored, ...rest } = u;
  return {
    ...rest,
    role: rest.role === 'admin' ? 'admin' : 'user',
    auth_provider: rest.auth_provider || 'local',
    login_count: rest.login_count ?? 1,
  };
}

// Automatically hydrate on import and flush on graceful shutdown
loadStoreFromDisk();
process.on('SIGINT', () => {
  if (isDirty) saveStoreNow();
  process.exit(0);
});
process.on('SIGTERM', () => {
  if (isDirty) saveStoreNow();
  process.exit(0);
});

