import json
import re
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import Document, DocumentChunk, Quiz, QuizAttempt, QuizQuestion, User
from app.rag.vector_store import retrieve_relevant_chunks
from app.schemas.quiz import QuizAttemptOut, QuizGenerateRequest, QuizOut, QuizSubmitRequest
from app.services.llm_service import (
    LLMNotConfiguredError,
    LLMProviderError,
    extract_json_from_llm,
    generate_chat_completion,
)

router = APIRouter(prefix="/quiz", tags=["AI Quiz Generator"])


def _normalize_answer(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", (text or "").strip().lower()))


def _is_answer_correct(q_type: str, user_ans: str, correct_ans: str) -> bool:
    u = _normalize_answer(user_ans)
    c = _normalize_answer(correct_ans)
    if not u:
        return False
    if u == c:
        return True
    if q_type in ("short_answer", "conceptual"):
        # Check keyword overlap (>= 60% of key tokens from reference answer)
        c_tokens = {w for w in c.split() if len(w) > 3}
        u_tokens = set(u.split())
        if c_tokens and len(c_tokens & u_tokens) / len(c_tokens) >= 0.55:
            return True
    return False


@router.post("/generate", response_model=QuizOut, status_code=status.HTTP_201_CREATED)
async def generate_quiz(
    payload: QuizGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate an interactive quiz from a topic or uploaded document."""
    source_context = ""
    if payload.document_id is not None:
        doc = (
            db.query(Document)
            .filter(Document.id == payload.document_id, Document.user_id == current_user.id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

        records = (
            db.query(
                DocumentChunk.id,
                DocumentChunk.document_id,
                Document.original_filename,
                DocumentChunk.page_number,
                DocumentChunk.content,
            )
            .join(Document, DocumentChunk.document_id == Document.id)
            .filter(Document.id == payload.document_id, Document.user_id == current_user.id)
            .all()
        )
        retrieved = retrieve_relevant_chunks(payload.topic, records, top_k=8, min_score=0.01)
        if retrieved:
            source_context = "\n\n".join(f"[Page {r.page_number}] {r.content}" for r in retrieved)
        elif payload.source_only:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No relevant content found in the selected document for this topic.",
            )
    elif payload.source_only:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source-only quiz mode requires selecting an uploaded document.",
        )

    types_str = ", ".join(payload.question_types)
    grounding_rule = (
        "STRICT SOURCE-ONLY MODE: Every question, option, answer, and explanation MUST come strictly from the provided source excerpts. Do NOT include any external facts."
        if payload.source_only
        else "If source excerpts are provided, prioritize them."
    )

    edu_level = getattr(current_user, "education_level", "Undergraduate") or "Undergraduate"
    system_prompt = (
        "You are StudyMate AI, a world-class academic assessment designer. "
        f"Generate exactly {payload.question_count} high-quality, non-trivial questions tailored for a **{edu_level}** student "
        f"in **{payload.language}** at **{payload.difficulty}** difficulty. "
        f"Allowed question types: {types_str}. {grounding_rule}\n"
        "QUALITY RULES:\n"
        "- Avoid trivial or ambiguous questions. Make MCQ distractors realistic and educational.\n"
        "- For every `explanation`, write a crisp 1–3 sentence teaching explanation that explains *why* the answer is right (and why common traps fail).\n"
        "Return ONLY valid JSON as an array of objects with this exact schema:\n"
        '[{"question_type": "mcq|true_false|fill_blank|short_answer|conceptual", '
        '"question_text": "...", '
        '"options": ["A", "B", "C", "D"] (required for mcq, ["True", "False"] for true_false, null otherwise), '
        '"correct_answer": "...", '
        '"explanation": "...", '
        '"topic": "..."}]'
    )
    user_prompt = f"Topic: {payload.topic}\nDifficulty: {payload.difficulty}\nCount: {payload.question_count}"
    if source_context:
        user_prompt += f"\n\nSource Material:\n{source_context}"

    try:
        raw_reply = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.35,
            max_tokens=3200,
        )
        parsed = extract_json_from_llm(raw_reply)
        if not isinstance(parsed, list) or not parsed:
            raise ValueError("AI returned invalid quiz structure.")
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI returned malformed quiz JSON. Please try generating again.",
        ) from exc

    quiz = Quiz(
        user_id=current_user.id,
        document_id=payload.document_id,
        title=f"{payload.topic} ({payload.difficulty})",
        topic=payload.topic.strip(),
        difficulty=payload.difficulty,
        question_count=len(parsed),
        time_limit_minutes=payload.time_limit_minutes,
        source_only=payload.source_only,
    )
    db.add(quiz)
    db.flush()

    q_models: List[QuizQuestion] = []
    for item in parsed:
        q_models.append(
            QuizQuestion(
                quiz_id=quiz.id,
                question_type=str(item.get("question_type", "mcq")),
                question_text=str(item.get("question_text", "")),
                options_json=item.get("options"),
                correct_answer=str(item.get("correct_answer", "")),
                explanation=str(item.get("explanation", "")),
                topic=str(item.get("topic") or payload.topic),
            )
        )
    db.add_all(q_models)
    db.commit()
    db.refresh(quiz)
    return quiz


@router.get("/history", response_model=List[QuizAttemptOut])
def get_quiz_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all quiz attempts for the current user."""
    return (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.desc())
        .all()
    )


@router.get("/{quiz_id}", response_model=QuizOut)
def get_quiz(
    quiz_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch a quiz and its questions for attempting."""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
    return quiz


@router.post("/submit", response_model=QuizAttemptOut, status_code=status.HTTP_201_CREATED)
def submit_quiz(
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Grade a submitted quiz attempt, store results, and return detailed feedback."""
    quiz = db.query(Quiz).filter(Quiz.id == payload.quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    answer_map = {a.question_id: a.user_answer for a in payload.answers}
    results_detail: List[Dict[str, Any]] = []
    correct_count = 0

    for q in quiz.questions:
        user_ans = answer_map.get(q.id, "")
        is_correct = _is_answer_correct(q.question_type, user_ans, q.correct_answer)
        if is_correct:
            correct_count += 1
        results_detail.append(
            {
                "question_id": q.id,
                "question_type": q.question_type,
                "question_text": q.question_text,
                "topic": q.topic,
                "user_answer": user_ans,
                "correct_answer": q.correct_answer,
                "is_correct": is_correct,
                "explanation": q.explanation,
            }
        )

    total = len(quiz.questions)
    score = round((correct_count / total) * 100.0, 2) if total > 0 else 0.0

    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        topic=quiz.topic,
        score=score,
        correct_count=correct_count,
        total_questions=total,
        accuracy=score,
        time_taken_seconds=payload.time_taken_seconds,
        answers_json=results_detail,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt


@router.get("/attempts/{attempt_id}", response_model=QuizAttemptOut)
def get_quiz_attempt(
    attempt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return a specific quiz attempt result."""
    attempt = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == current_user.id)
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz attempt not found.")
    return attempt
