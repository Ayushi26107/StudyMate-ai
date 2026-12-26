# Software Requirements Specification (SRS) — StudyMate AI

## 1. Introduction
### 1.1 Purpose
This document specifies the functional and non-functional requirements for **StudyMate AI**, an intelligent personal learning assistant.

### 1.2 Scope
StudyMate AI provides authenticated students with document-grounded RAG Q&A, an AI Tutor, AI Notes & Quiz generation, Scikit-learn learning analytics, a smart study planner, SM-2 flashcards, and PDF report exports.

## 2. Functional Requirements
- **FR-1 Authentication**: Registration, login, bcrypt password hashing, JWT Bearer authentication, profile & password management.
- **FR-2 Document Management & RAG**: Upload PDF/DOCX/TXT (<= 20 MB), extract text with page numbers, chunk, hybrid vector+BM25 retrieval, grounded LLM answers with citations, delete documents.
- **FR-3 AI Tutor**: 5 response modes, English/Hindi/Gujarati support, difficulty levels, persistent chat history.
- **FR-4 AI Notes Generator**: Generate, edit, save, copy, and download notes in Markdown.
- **FR-5 AI Quiz Generator**: 5 question types, Easy/Medium/Hard, source-only mode, timer, automated grading, explanations, quiz history.
- **FR-6 ML Analytics**: Scikit-learn classification & regression on real user quiz/task telemetry, weak topic detection, recommendations.
- **FR-7 Study Planner**: Subject & task creation, deadline-aware plan generation prioritizing weak topics, task completion tracking.
- **FR-8 Flashcards**: AI generation, 3D flip-card review, SM-2 spaced repetition scheduling.
- **FR-9 Study Reports**: Server-side PDF generation via ReportLab and authenticated download.

## 3. Non-Functional Requirements
- **NFR-1 Security**: Strict user-level data isolation, no exposed secrets, input validation via Pydantic, rate limiting, CORS allowlist.
- **NFR-2 Reliability**: Honest `503` configuration-required states when LLM keys are absent; no fabricated AI responses or hardcoded analytics.
- **NFR-3 Usability**: Responsive dark-first UI with optional light theme, loading skeletons, toast notifications, and empty states.
