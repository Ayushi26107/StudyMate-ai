export interface User {
  id: number;
  full_name: string;
  email: string;
  role?: 'admin' | 'user';
  auth_provider?: 'local' | 'google';
  avatar_url?: string | null;
  preferred_language: string;
  difficulty_level: string;
  education_level?: string;
  study_goal: string;
  daily_study_minutes: number;
  is_active: boolean;
  last_login_at?: string | null;
  login_count?: number;
  privacy_accepted_at?: string | null;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DocumentItem {
  id: number;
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

export interface ChatMessage {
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

export interface ChatSession {
  id: number;
  title: string;
  session_type: 'tutor' | 'rag';
  document_id?: number | null;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
}

export interface AvailableModelOption {
  id: string;
  label: string;
  description: string;
}

export interface LLMStatus {
  configured: boolean;
  provider: string;
  model: string;
  available_models?: AvailableModelOption[];
  requires_api_key: boolean;
  setup_hint?: string | null;
}

export interface StudioFlashcard {
  front: string;
  back: string;
  page_ref?: string;
}

export interface StudioMcq {
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  page_ref?: string;
  difficulty?: string;
}

export interface StudioQuizPack {
  mode: 'quiz_flashcards';
  title: string;
  model: string;
  sources_json?: SourceCitation[];
  flashcards: StudioFlashcard[];
  mcqs: StudioMcq[];
}

export interface NoteItem {
  id: number;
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

export interface QuizQuestion {
  id: number;
  question_type: string;
  question_text: string;
  options_json?: string[] | null;
  topic: string;
}

export interface Quiz {
  id: number;
  document_id?: number | null;
  title: string;
  topic: string;
  difficulty: string;
  question_count: number;
  time_limit_minutes: number;
  source_only: boolean;
  created_at: string;
  questions: QuizQuestion[];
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

export interface QuizAttempt {
  id: number;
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

export interface TopicPerformance {
  topic: string;
  attempts: number;
  average_score: number;
  score_trend: number;
  mastery_status: string;
  predicted_next_score?: number | null;
  mistakes_count: number;
}

export interface AnalyticsDashboard {
  has_sufficient_data: boolean;
  education_level?: string;
  education_level_code?: number;
  total_quizzes: number;
  average_score: number;
  overall_accuracy: number;
  documents_count: number;
  notes_count: number;
  flashcards_count: number;
  tasks_total: number;
  tasks_completed: number;
  task_completion_rate: number;
  score_trend: {
    attempt_id: number;
    date: string;
    topic: string;
    score: number;
    accuracy: number;
  }[];
  topic_performance: TopicPerformance[];
  weak_topics: TopicPerformance[];
  strong_topics: TopicPerformance[];
  repeated_mistakes: { topic: string; mistake_count: number }[];
  ml_prediction: {
    available: boolean;
    reason?: string;
    confidence?: string;
    confidence_pct?: number;
    mastery_probabilities?: Record<string, number>;
    education_level?: string;
    dominant_subject_domain?: string;
    overall_mastery_status?: string;
    predicted_next_quiz_score?: number;
    trend_slope_per_quiz?: number;
    trend_direction?: string;
  };
  recommendations: string[];
  model_info?: {
    classifier_algorithm: string;
    classifier_accuracy: number;
    classifier_f1_macro: number;
    regressor_algorithm: string;
    regressor_r2: number;
    regressor_mae: number;
    limitations: string[];
  } | null;
}

export interface StudyTask {
  id: number;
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

export interface FlashcardItem {
  id: number;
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

export interface StudyReportItem {
  id: number;
  title: string;
  summary_json: AnalyticsDashboard;
  created_at: string;
}
