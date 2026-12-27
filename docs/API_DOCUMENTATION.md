# API Documentation — StudyMate AI

Base URL: `/api`
Protected endpoints require `Authorization: Bearer <jwt_token>`.
Admin endpoints additionally require `role === 'admin'` verified server-side.

## Health
- `GET /health` & `GET /api/health` — Server health and active LLM model status

## Authentication & Privacy (`/api/auth`)
- `POST /api/auth/register` — Create student account (`role: 'user'` enforced server-side)
- `POST /api/auth/login` — Authenticate and receive JWT (`403` if suspended)
- `POST /api/auth/logout` — Record sign-out event
- `GET /api/auth/me` — Fetch current user profile
- `PUT /api/auth/me` — Update preferences & study goals
- `POST /api/auth/change-password` — Update password (verifies current password via bcrypt)
- `DELETE /api/auth/me` — Permanently delete account, uploaded files, and all user-owned data

## Admin Console (`/api/admin`)
- `GET /api/admin/status` — Public bootstrap status (`admin_claimed`, `admin_email`, `env_passcode_configured`)
- `POST /api/admin/claim` — One-time admin account setup (`409` once claimed)
- `POST /api/admin/passcode-login` — Optional login when `ADMIN_PASSCODE` env var is set
- `GET /api/admin/overview` *(Admin)* — Real KPIs, 7-day registrations series, workspace totals, and audit log
- `GET /api/admin/users?q=` *(Admin)* — Searchable list of registered accounts with resource counts (never exposes password hashes)
- `GET /api/admin/users/:userId` *(Admin)* — User metadata, resource counts, and recent events (never exposes private document/chat content)
- `PATCH /api/admin/users/:userId/status` *(Admin)* — Suspend or reactivate a non-admin account

## Documents & Multimodal RAG (`/api/documents`)
- `POST /api/documents/upload` — Upload PDF, DOCX, DOC, TXT, MD, CSV, PNG, JPG, JPEG, or WEBP
- `GET /api/documents` — List authenticated user's documents
- `GET /api/documents/:documentId` — Get document metadata and chunks
- `GET /api/documents/:documentId/raw` — Stream raw file preview (private per-user)
- `DELETE /api/documents/:documentId` — Delete document, chunks, and disk blob

## Study Studio (`/api/studio`)
- `POST /api/studio/generate` — Run Deep Notes, Feynman Explain, Quiz & Flashcards (structured JSON), or Step-by-Step Solver on uploaded multimodal files

## AI Tutor, RAG Chat & Search
- `GET /api/chat/status` — Active LLM configuration and available models
- `POST /api/chat` — Send Tutor or RAG chat message (supports multimodal attachments & model selection)
- `POST /api/chat/stream` — Server-Sent Events streaming chat completion
- `GET /api/chat/history` — List user's saved chat sessions
- `PATCH /api/chat/sessions/:sessionId` — Rename a chat session
- `DELETE /api/chat/sessions/:sessionId` — Delete a chat session
- `GET /api/search?q=` — Global search across user's documents, chats, notes, and flashcards

## Notes, Quizzes, Flashcards, Planner & Exports
- `POST /api/notes/generate`, `GET /api/notes`, `PUT /api/notes/:id`, `DELETE /api/notes/:id`
- `POST /api/quiz/generate`, `GET /api/quiz/:id`, `POST /api/quiz/submit`, `GET /api/quiz/history`
- `POST /api/flashcards/generate`, `GET /api/flashcards`, `POST /api/flashcards/:id/review`, `DELETE /api/flashcards/:id`
- `GET /api/analytics/dashboard`, `GET /api/analytics/recommendations`
- `GET /api/planner/*`, `GET /api/reports/*`, `GET /api/workspace/*`
- Export endpoints support **PDF**, **DOCX**, and **TXT** downloads
