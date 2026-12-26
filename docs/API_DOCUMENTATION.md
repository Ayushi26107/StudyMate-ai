# API Documentation — StudyMate AI

Base URL: `/api` (Interactive Swagger UI available at `/docs`).
All protected endpoints require `Authorization: Bearer <jwt_token>`.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register user (`201 Created` / `409 Conflict`)
- `POST /api/auth/login` — Login and receive JWT (`200 OK` / `401 Unauthorized`)
- `GET /api/auth/me` — Get current user profile (`200 OK`)
- `PUT /api/auth/me` — Update profile & preferences (`200 OK`)
- `POST /api/auth/change-password` — Change password (`200 OK` / `400 Bad Request`)

## Documents & RAG (`/api/documents`)
- `POST /api/documents/upload` — Upload PDF/DOCX/TXT (`201 Created` / `400` / `413` / `422`)
- `GET /api/documents` — List user's documents (`200 OK`)
- `GET /api/documents/{document_id}` — Get document & chunks (`200 OK` / `404`)
- `DELETE /api/documents/{document_id}` — Delete document (`200 OK` / `404`)

## AI Tutor & RAG Chat (`/api/chat`)
- `GET /api/chat/status` — Check LLM provider configuration (`200 OK`)
- `POST /api/chat` — Send Tutor or RAG chat message (`200 OK` / `503` if LLM unconfigured)
- `GET /api/chat/history` — List chat sessions (`200 OK`)
- `DELETE /api/chat/sessions/{session_id}` — Delete chat session (`200 OK`)

## AI Notes (`/api/notes`)
- `POST /api/notes/generate` — Generate AI notes (`201 Created` / `503`)
- `GET /api/notes` — List saved notes (`200 OK`)
- `PUT /api/notes/{note_id}` — Update note (`200 OK`)
- `DELETE /api/notes/{note_id}` — Delete note (`200 OK`)

## AI Quiz (`/api/quiz`)
- `POST /api/quiz/generate` — Generate quiz (`201 Created` / `503`)
- `GET /api/quiz/{quiz_id}` — Get quiz questions (`200 OK`)
- `POST /api/quiz/submit` — Submit answers & grade (`201 Created`)
- `GET /api/quiz/history` — List quiz attempts (`200 OK`)
- `GET /api/quiz/attempts/{attempt_id}` — Get attempt details (`200 OK`)

## ML Analytics (`/api/analytics`)
- `GET /api/analytics/dashboard` — Full analytics + Scikit-learn predictions (`200 OK`)
- `GET /api/analytics/recommendations` — Weak topics & revision recommendations (`200 OK`)

## Study Planner (`/api/planner`)
- `POST /api/planner/subjects` / `GET /api/planner/subjects`
- `POST /api/planner/tasks` / `GET /api/planner/tasks` / `PATCH /api/planner/tasks/{task_id}` / `DELETE /api/planner/tasks/{task_id}`
- `POST /api/planner/generate` — Generate deadline-aware study plan (`201 Created`)

## Flashcards (`/api/flashcards`)
- `POST /api/flashcards/generate` — Generate flashcards (`201 Created` / `503`)
- `GET /api/flashcards` — List flashcards (`200 OK`)
- `POST /api/flashcards/{card_id}/review` — SM-2 spaced repetition review (`200 OK`)
- `DELETE /api/flashcards/{card_id}` — Delete flashcard (`200 OK`)

## Study Reports (`/api/reports`)
- `POST /api/reports/generate` — Generate PDF report (`201 Created`)
- `GET /api/reports` — List reports (`200 OK`)
- `GET /api/reports/{report_id}/download` — Download PDF (`200 OK`)
