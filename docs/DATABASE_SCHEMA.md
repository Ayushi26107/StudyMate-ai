# Data Store Schema — StudyMate AI

StudyMate AI persists state atomically on disk in `data/studymate_store.json` with uploaded binary files stored in `data/uploads/{document_id}.bin`. All state definitions live in `server/store.ts`.

## Collections

1. **`users`**
   - `id`, `full_name`, `email`, `password_hash` (bcrypt), `role` (`'admin' | 'user'`), `auth_provider` (`'local' | 'google'`), `avatar_url`, `preferred_language`, `difficulty_level`, `education_level`, `study_goal`, `daily_study_minutes`, `is_active`, `last_login_at`, `login_count`, `privacy_accepted_at`, `created_at`
   - `toPublicUser()` always strips `password_hash` before sending any API response.
2. **`adminConfig`**
   - `claimed_admin_email`, `claimed_admin_password_hash`, `claimed_at`
3. **`activityLogs`** (capped at latest 500 events)
   - `id`, `user_id`, `user_email`, `user_name`, `action` (`register | login | logout | admin_claim | status_change | account_deleted | document_upload | chat`), `details`, `created_at`
4. **`documents`** & **`documentChunks`**
   - `documents`: `id`, `user_id`, `filename`, `original_filename`, `file_type`, `mime_type`, `is_multimodal`, `file_size`, `page_count`, `chunk_count`, `status`, `created_at`
   - `documentChunks`: `id`, `document_id`, `user_id`, `document_name`, `page_number`, `chunk_index`, `content`
5. **`chatSessions`** & **`chatMessages`**
   - `chatSessions`: `id`, `user_id`, `title`, `session_type` (`'tutor' | 'rag'`), `document_id`, `created_at`, `updated_at`
   - `chatMessages`: `id`, `session_id`, `role`, `content`, `mode`, `language`, `difficulty`, `sources_json`, `web_sources`, `follow_ups`, `thinking_level`, `created_at`
6. **`notes`**
   - `id`, `user_id`, `document_id`, `title`, `topic`, `note_type`, `length`, `language`, `content`, `created_at`, `updated_at`
7. **`quizzes`**, **`quizQuestions`**, **`quizAttempts`**
   - Quiz definitions, questions, answers, explanations, and per-attempt scores/accuracy
8. **`studySubjects`**, **`studyTasks`**, **`studySessions`**, **`dailyGoals`**, **`assignments`**, **`exams`**, **`bookmarks`**
   - Scoped strictly by `user_id`
9. **`flashcards`**
   - SM-2 spaced repetition state (`repetitions`, `interval_days`, `ease_factor`, `next_review_at`)
10. **`studyReports`** & **`aiToolArtifacts`**
    - Generated analytics reports and saved learning-tool outputs
