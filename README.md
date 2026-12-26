# StudyMate AI — Intelligent Personal Learning Assistant

StudyMate AI is a full-stack, AI-powered educational platform combining an **Intelligent AI Tutor**, **Chat With PDF (RAG)**, **AI Notes & Quiz Generators**, **Scikit-learn Learning Analytics**, a **Smart Study Planner**, **Spaced-Repetition Flashcards**, and **Downloadable PDF Study Reports**.

---

## 1. Problem Statement & Objectives

Students often juggle scattered lecture PDFs, unstructured notes, passive reading, and generic chatbots that hallucinate answers without citing course material. StudyMate AI solves this by:
- Grounding Q&A in the student's uploaded PDF, DOCX, and TXT materials with **document and page-level citations**.
- Generating **structured notes, adaptive quizzes, and SM-2 spaced-repetition flashcards**.
- Tracking real quiz telemetry and using **Scikit-learn** to detect weak topics and predict learning progress.
- Organizing exam preparation with a **deadline-aware Study Planner** and **PDF progress reports**.

---

## 2. Features

- **Intelligent AI Tutor**: 5 response modes (`Simple Explanation`, `Detailed Explanation`, `Exam Preparation`, `Step-by-Step Learning`, `Programming Tutor`), multilingual support (**English, Hindi, Gujarati**), difficulty selection, and persistent conversation history.
- **Chat With PDF (RAG)**: Upload PDF/DOCX/TXT → PyMuPDF/python-docx extraction → cleaning → overlapping chunking → hybrid TF-IDF + TruncatedSVD + BM25 retrieval → grounded LLM synthesis with page citations.
- **AI Notes Generator**: Short/Medium/Detailed notes, summaries, formula sheets, definitions, and exam answers; editable, copyable, and downloadable as Markdown.
- **AI Quiz Generator**: MCQ, True/False, Fill-in-the-Blanks, Short Answer, and Conceptual questions; Easy/Medium/Hard; strict source-only mode; countdown timer; instant grading & explanations.
- **ML Learning Analytics**: Real `RandomForestClassifier` (topic mastery risk) and `Ridge` regressor (next score prediction) trained on educational telemetry, with transparent evaluation metrics and limitations.
- **Smart Study Planner**: Exam-deadline scheduling prioritizing weak quiz topics first, with completion tracking.
- **AI Flashcards**: 3D flip-card UI with SM-2 spaced repetition (`Learned` / `Revision`).
- **Study Reports**: Downloadable PDF performance reports generated via ReportLab.

---

## 3. System Architecture

```
React + TypeScript + Tailwind + Recharts (Frontend, Vite)
        │  REST / JSON + JWT Bearer Auth
        ▼
FastAPI + Pydantic + Rate Limiting + CORS (Backend)
   ├── Auth & User Isolation (bcrypt + python-jose JWT)
   ├── RAG Pipeline (PyMuPDF, python-docx, Scikit-learn TF-IDF/SVD + BM25)
   ├── LLM Abstraction (OpenAI / Gemini / Groq / OpenRouter / Ollama)
   ├── ML Analytics Engine (Joblib RandomForestClassifier + Ridge)
   └── ReportLab PDF Generator
        │
        ▼
PostgreSQL (Production) / SQLite (Local Dev & Tests) + Alembic Migrations
```

---

## 4. Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, Vitest
- **Backend**: Python 3, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, ReportLab
- **AI / ML / NLP**: Configurable LLM API (`httpx`), Scikit-learn, NumPy, Pandas, `rank-bm25`, PyMuPDF, `python-docx`
- **Database**: PostgreSQL (primary) / SQLite (local fallback & testing)

---

## 5. Installation & Setup

### Prerequisites
- Python 3.10+ (verified on Python 3.15)
- Node.js 18+ and npm
- PostgreSQL (optional for production; SQLite works out-of-the-box for local development)

### 1. Environment Variables
Copy `.env.example` to `.env` (and `backend/.env` if running from `backend/`):
```env
SECRET_KEY=your-64-char-random-secret-key
DATABASE_URL=sqlite:///./studymate.db
# For PostgreSQL:
# DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/studymate_ai

LLM_PROVIDER=openai          # openai | gemini | groq | openrouter | ollama
LLM_API_KEY=your-api-key-here
LLM_MODEL=gpt-4o-mini
```

> **Note**: If `LLM_API_KEY` is omitted, the app still runs cleanly and displays an honest configuration-required banner instead of fabricating AI responses.

### 2. Backend Setup
```powershell
cd backend
python -m pip install -r requirements.txt
python ..\ml\training\train_analytics_model.py
uvicorn app.main:app --reload --port 8000
```

### 3. Database Migrations (Alembic)
```powershell
cd backend
alembic upgrade head
```

### 4. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## 6. RAG & ML Model Explanation

### RAG Pipeline
1. **Extraction**: `PyMuPDF` extracts text page-by-page from PDFs; `python-docx` and UTF-8 readers handle DOCX/TXT.
2. **Chunking**: Overlapping 850-character chunks with sentence-boundary alignment and `page_number` metadata.
3. **Hybrid Retrieval**: Combines TF-IDF cosine similarity (45%), TruncatedSVD latent semantic similarity (25%), and BM25Okapi lexical ranking (30%).
4. **Grounded Generation**: Prompts instruct the LLM to cite `[Source: filename, Page X]` and explicitly state when information is absent.

### ML Analytics (`ml/training/train_analytics_model.py`)
- **Classifier**: `RandomForestClassifier` (`n_estimators=150, max_depth=8`) predicting `At Risk`, `Needs Revision`, or `On Track`.
- **Regressor**: `Ridge` (`alpha=1.0`) predicting `next_quiz_score`.
- **Limitations**: Trained on synthetic educational telemetry (`ml/datasets/student_performance.csv`); predictions are gated behind `>= 3` completed quizzes to avoid misleading extrapolations.

---

## 7. Testing

```powershell
# Backend tests
python -m pytest tests -v

# Frontend build & component tests
cd frontend
npm run build
npm run test
```

---

## 8. Deployment

- **Frontend**: Deploy `frontend/` to **Vercel** (`npm run build`, output `dist/`, set `VITE_API_URL` to your backend `/api` URL).
- **Backend**: Deploy `backend/` to **Render** (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`), with PostgreSQL `DATABASE_URL` and `LLM_API_KEY` environment variables configured.

---

## 9. Screenshots

*(Add screenshots of Landing Page, Dashboard, AI Tutor, Chat With PDF, ML Analytics, and Study Planner here after local capture.)*

---

## 10. Future Improvements

- Optional `sentence-transformers` + `ChromaDB` dense vector backend for GPU-accelerated environments.
- Real-time collaborative study rooms and WebSocket streaming responses.
- OCR support (Tesseract) for scanned image-only PDFs.
