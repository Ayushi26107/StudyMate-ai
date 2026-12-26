from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import Document, DocumentChunk, Note, User
from app.rag.vector_store import retrieve_relevant_chunks
from app.schemas.notes import NoteGenerateRequest, NoteOut, NoteUpdateRequest
from app.services.llm_service import (
    LLMNotConfiguredError,
    LLMProviderError,
    generate_chat_completion,
)

router = APIRouter(prefix="/notes", tags=["AI Notes Generator"])


@router.post("/generate", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
async def generate_notes(
    payload: NoteGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate structured study notes using AI, optionally grounded in an uploaded document."""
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
            source_context = "\n\n".join(
                f"[Page {r.page_number}] {r.content}" for r in retrieved
            )

    edu_level = getattr(current_user, "education_level", "Undergraduate") or "Undergraduate"
    system_prompt = (
        "You are StudyMate AI, a world-class academic note-taking assistant (on par with ChatGPT and Gemini). "
        f"Generate textbook-quality **{payload.note_type}** tailored for a **{edu_level}** student in **{payload.language}** with **{payload.length}** length.\n"
        "- Use clean Markdown hierarchy (`##`, `###`), bold key terms, bullet points, comparison tables where useful, and worked examples.\n"
        "- Use PURE Markdown only (NEVER output raw HTML tags like `<h4>`, `<strong>`, `<br>`, etc.).\n"
        "- Format formulas cleanly in LaTeX (`$...$` inline, `$$...$$` display).\n"
        "- Include a concise **Quick Revision Box** at the end with the top 3–5 takeaways or memory tips.\n"
        "- Do not fabricate facts; if source material is provided, stay faithful to it."
    )
    user_prompt = f"Topic: {payload.topic}\nNote Format: {payload.note_type}\nLength: {payload.length}"
    if source_context:
        user_prompt += f"\n\nReference Material from Uploaded Document:\n{source_context}"

    try:
        content = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.4,
            max_tokens=3200,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    note = Note(
        user_id=current_user.id,
        document_id=payload.document_id,
        title=f"{payload.topic} — {payload.note_type}",
        topic=payload.topic.strip(),
        note_type=payload.note_type,
        length=payload.length,
        language=payload.language,
        content=content,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.get("", response_model=List[NoteOut])
def list_notes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all saved notes for the current user."""
    return (
        db.query(Note)
        .filter(Note.user_id == current_user.id)
        .order_by(Note.updated_at.desc())
        .all()
    )


@router.put("/{note_id}", response_model=NoteOut)
def update_note(
    note_id: int,
    payload: NoteUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Edit and save an existing note."""
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")

    if payload.title is not None:
        note.title = payload.title.strip()
    if payload.content is not None:
        note.content = payload.content

    db.commit()
    db.refresh(note)
    return note


@router.delete("/{note_id}", status_code=status.HTTP_200_OK)
def delete_note(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a saved note."""
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")
    db.delete(note)
    db.commit()
    return {"message": "Note deleted successfully.", "id": note_id}
