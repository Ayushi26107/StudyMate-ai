# Database Schema Documentation — StudyMate AI

All tables are defined in `backend/app/models/models.py` using SQLAlchemy ORM and managed via Alembic (`backend/alembic/`).

## Tables & Relationships

1. **`users`**
   - `id` (PK), `full_name`, `email` (Unique, Indexed), `hashed_password`, `preferred_language`, `difficulty_level`, `study_goal`, `daily_study_minutes`, `is_active`, `created_at`, `updated_at`
2. **`documents`**
   - `id` (PK), `user_id` (FK -> `users.id`, Indexed), `filename`, `original_filename`, `file_type`, `file_size`, `page_count`, `chunk_count`, `status`, `storage_path`, `created_at`
3. **`document_chunks`**
   - `id` (PK), `document_id` (FK -> `documents.id`, Indexed), `user_id` (FK -> `users.id`, Indexed), `chunk_index`, `page_number`, `content`, `created_at`
4. **`chat_sessions`** & **`chat_messages`**
   - `chat_sessions`: `id` (PK), `user_id` (FK), `document_id` (FK nullable), `title`, `session_type` (`tutor` | `rag`), `created_at`, `updated_at`
   - `chat_messages`: `id` (PK), `session_id` (FK), `user_id` (FK), `role`, `content`, `mode`, `language`, `difficulty`, `sources_json`, `created_at`
5. **`notes`**
   - `id` (PK), `user_id` (FK), `document_id` (FK nullable), `title`, `topic` (Indexed), `note_type`, `length`, `language`, `content`, `created_at`, `updated_at`
6. **`quizzes`**, **`quiz_questions`**, **`quiz_attempts`**
   - `quizzes`: `id` (PK), `user_id` (FK), `document_id` (FK nullable), `title`, `topic`, `difficulty`, `question_count`, `time_limit_minutes`, `source_only`, `created_at`
   - `quiz_questions`: `id` (PK), `quiz_id` (FK), `question_type`, `question_text`, `options_json`, `correct_answer`, `explanation`, `topic`
   - `quiz_attempts`: `id` (PK), `quiz_id` (FK), `user_id` (FK), `topic`, `score`, `correct_count`, `total_questions`, `accuracy`, `time_taken_seconds`, `answers_json`, `created_at`
   - Composite Index: `ix_quiz_attempts_user_created (user_id, created_at)`
7. **`study_subjects`** & **`study_tasks`**
   - `study_subjects`: `id` (PK), `user_id` (FK), `name`, `exam_date`, `target_hours`, `color`, `created_at`
   - `study_tasks`: `id` (PK), `user_id` (FK), `subject_id` (FK nullable), `subject_name`, `topic`, `exam_date`, `scheduled_date`, `priority`, `difficulty`, `estimated_minutes`, `status`, `completed_at`, `created_at`
   - Composite Index: `ix_study_tasks_user_date (user_id, scheduled_date)`
8. **`flashcards`**
   - `id` (PK), `user_id` (FK), `document_id` (FK nullable), `topic`, `front`, `back`, `status`, `repetitions`, `interval_days`, `ease_factor`, `next_review_at`, `last_reviewed_at`, `created_at`
9. **`study_reports`**
   - `id` (PK), `user_id` (FK), `title`, `summary_json`, `pdf_path`, `created_at`
