import json
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import Document, DocumentChunk, Flashcard, Note, User
from app.rag.vector_store import retrieve_relevant_chunks
from app.schemas.flashcards import FlashcardGenerateRequest, FlashcardOut, FlashcardReviewRequest
from app.services.llm_service import (
    LLMNotConfiguredError,
    LLMProviderError,
    extract_json_from_llm,
    generate_chat_completion,
)

router = APIRouter(prefix="/flashcards", tags=["AI Flashcards & Spaced Repetition"])


@router.post("/generate", response_model=List[FlashcardOut], status_code=status.HTTP_201_CREATED)
async def generate_flashcards(
    payload: FlashcardGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate flashcards from a topic, uploaded document, or saved note."""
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
        retrieved = retrieve_relevant_chunks(payload.topic, records, top_k=6, min_score=0.01)
        if retrieved:
            source_context = "\n\n".join(r.content for r in retrieved)

    if payload.note_id is not None:
        note = db.query(Note).filter(Note.id == payload.note_id, Note.user_id == current_user.id).first()
        if not note:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")
        source_context += f"\n\nSaved Note ({note.title}):\n{note.content[:3000]}"

    edu_level = getattr(current_user, "education_level", "Undergraduate") or "Undergraduate"
    system_prompt = (
        "You are StudyMate AI, creating crisp, high-retention active-recall flashcards "
        f"tailored for a **{edu_level}** student. Generate exactly {payload.count} flashcards in **{payload.language}**.\n"
        "- `front`: A clear, specific question, term, or problem prompt.\n"
        "- `back`: A concise, accurate answer + a 1-line example, formula, or memory cue where helpful.\n"
        'Return ONLY valid JSON as an array: [{"front": "...", "back": "..."}].'
    )
    user_prompt = f"Topic: {payload.topic}\nCount: {payload.count}"
    if source_context.strip():
        user_prompt += f"\n\nSource Material:\n{source_context.strip()}"

    try:
        raw = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.4,
            max_tokens=2400,
        )
        parsed = extract_json_from_llm(raw)
        if not isinstance(parsed, list) or not parsed:
            raise ValueError("Invalid flashcard list.")
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI returned malformed flashcard JSON. Please try again.",
        ) from exc

    cards: List[Flashcard] = []
    now = datetime.now(timezone.utc)
    for item in parsed:
        card = Flashcard(
            user_id=current_user.id,
            document_id=payload.document_id,
            topic=payload.topic.strip(),
            front=str(item.get("front", "")).strip(),
            back=str(item.get("back", "")).strip(),
            status="new",
            next_review_at=now,
        )
        db.add(card)
        cards.append(card)

    db.commit()
    for c in cards:
        db.refresh(c)
    return cards


@router.get("", response_model=List[FlashcardOut])
def list_flashcards(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Flashcard)
        .filter(Flashcard.user_id == current_user.id)
        .order_by(Flashcard.next_review_at.asc(), Flashcard.created_at.desc())
        .all()
    )


@router.post("/{card_id}/review", response_model=FlashcardOut)
def review_flashcard(
    card_id: int,
    payload: FlashcardReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update flashcard using SM-2 spaced repetition algorithm."""
    card = (
        db.query(Flashcard)
        .filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flashcard not found.")

    q = payload.quality
    now = datetime.now(timezone.utc)

    if q < 3:
        card.repetitions = 0
        card.interval_days = 1
        card.status = payload.mark_status or "revision"
    else:
        if card.repetitions == 0:
            card.interval_days = 1
        elif card.repetitions == 1:
            card.interval_days = 6
        else:
            card.interval_days = round(card.interval_days * card.ease_factor)
        card.repetitions += 1
        card.status = payload.mark_status or ("learned" if q >= 4 else "learning")

    # SM-2 ease factor update
    ef = card.ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    card.ease_factor = round(max(1.3, ef), 2)
    card.last_reviewed_at = now
    card.next_review_at = now + timedelta(days=card.interval_days)

    db.commit()
    db.refresh(card)
    return card


@router.delete("/{card_id}", status_code=status.HTTP_200_OK)
def delete_flashcard(
    card_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    card = (
        db.query(Flashcard)
        .filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flashcard not found.")
    db.delete(card)
    db.commit()
    return {"message": "Flashcard deleted."}
