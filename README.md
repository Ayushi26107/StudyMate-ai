# StudyMate AI — Multimodal AI Learning Platform

StudyMate AI is a full-stack learning platform powered by **Google Gemini** (`@google/genai`, default `gemini-3.5-flash-lite` / configurable `gemini-helium` and Gemini 4 models) with **Native Multimodal PDF & Image reading**, a split-screen **Study Studio**, **Intelligent AI Tutor**, **BM25 Hybrid RAG**, **AI Notes, Quizzes & SM-2 Flashcards**, **Study Planner**, **Analytics**, **Privacy Controls**, and a **Role-Based Admin Console**.

---

## Key Features

- **Study Studio (`/studio`)**: Split-screen workspace pairing raw PDF/image preview with 4 one-click modes — **Deep Notes**, **Feynman Explain**, **Interactive Quiz & Flashcards** (structured JSON flip-cards & MCQs), and **Step-by-Step Solver**.
- **Intelligent AI Tutor (`/tutor`)**: Streaming SSE responses, follow-up suggestions, thinking depth control, optional web research toggle, voice input, searchable/renameable conversation history, and multilingual support (**English, Hindi, Gujarati**).
- **Multimodal Document Intelligence (`/documents`, `/pdf-chat`)**: Drag-and-drop PDF, DOCX, DOC, TXT, MD, CSV, PNG, JPG, JPEG, and WEBP files. Native Gemini multimodal analysis for PDFs and images plus Okapi BM25 retrieval with page-level citations.
- **Export & Productivity**: Export generated notes and chats as **PDF**, **DOCX**, **TXT**, or **Markdown**. Includes global **`⌘K` Command Palette**, **Study Planner**, **Mistake Revision**, **Study Hub**, and **Bookmarks**.
- **Modern Design System**: Light & Dark mode, 5 customizable accent themes (Indigo, Ocean, Emerald, Rose, Amber), responsive collapsible sidebar, and clean accessible typography (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`).
- **Accounts, Privacy & Admin Console (`/admin`, `/privacy`)**:
  - Salted `bcrypt` password hashing and signed JWT session tokens.
  - Strict per-user isolation across documents, chats, notes, quizzes, flashcards, and planner items.
  - One-time atomic admin setup flow (`ADMIN_EMAIL` / optional `ADMIN_PASSCODE` env vars) protecting the real-data **Admin Console** (live user stats, 7-day registrations chart, user search, metadata-only profile inspector, suspend/reactivate, and audit logs).
  - Plain-language **Privacy Policy** (`/privacy`) and permanent self-service account & data deletion (`DELETE /api/auth/me`).

---

## Architecture

```text
React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Recharts (frontend/)
        │  REST / JSON + SSE Streaming + JWT Bearer Auth
        ▼
Node.js 22 + Express 5 + TypeScript (server.ts + server/)
   ├── Auth, RBAC & Privacy Deletion (server/auth.ts, server/routes/admin.ts)
   ├── Core Chat, Documents, Notes, Quizzes & Exports (server/routes/core.ts)
   ├── Multimodal Study Studio (server/routes/studio.ts)
   ├── Study Hub, Planner, Bookmarks & Search (server/routes/expansion.ts)
   ├── Okapi BM25 Hybrid RAG (server/rag.ts)
   ├── Google Gemini Integration via @google/genai (server/llm.ts)
   └── Disk-Persisted Store & Upload Blobs (server/store.ts -> data/)
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, KaTeX, `react-markdown`
- **Backend**: Node.js 22, Express 5, TypeScript (`tsx`), Multer, `bcryptjs`, `jsonwebtoken`, `pdfkit`, `docx`
- **AI / Multimodal**: `@google/genai` (Google Gemini Interactions & Multimodal API; optional OpenAI/Groq/OpenRouter/Ollama compatibility via `LLM_PROVIDER`)
- **Storage**: Disk-persisted atomic JSON store (`data/studymate_store.json`) and binary upload storage (`data/uploads/`) — ignored by Git

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```env
APP_NAME=StudyMate AI
APP_ENV=development
SECRET_KEY=replace-with-random-secret
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Google Gemini (recommended)
LLM_PROVIDER=gemini
LLM_MODEL=gemini-helium
GEMINI_API_KEY=your-gemini-api-key

# Admin Console bootstrap
ADMIN_EMAIL=your-admin-email@example.com
ADMIN_PASSCODE=

MAX_UPLOAD_SIZE_MB=20
```

> All API keys and admin credentials remain strictly on the server. When `ADMIN_PASSCODE` is unset, visit `/admin` once to claim the administrator account with your chosen password (permanently locks after first claim).

---

## Local Development

```bash
npm install
npm run dev
```

The Express server and Vite frontend middleware both run together on `http://localhost:3000`.

### Build & Type-Check

```bash
npm run lint
npm run build
```

### Production / Docker

```bash
docker build -t studymate-ai .
docker run -p 3000:3000 -e GEMINI_API_KEY=your-key -e SECRET_KEY=your-secret studymate-ai
```

---

## API Overview

See [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) for endpoints and [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) for the current persisted store schema.
