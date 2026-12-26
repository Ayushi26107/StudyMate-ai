import io
import json
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.expansion_models import AIToolArtifact
from app.models.models import Document, DocumentChunk, Note, User
from app.rag.vector_store import retrieve_relevant_chunks
from app.schemas.expansion import AIToolArtifactOut, AIToolRequest
from app.services.llm_service import (
    LLMNotConfiguredError,
    LLMProviderError,
    extract_json_from_llm,
    generate_chat_completion,
)

router = APIRouter(prefix="/ai-tools", tags=["AI Learning Tools & Document Intelligence"])


def _get_doc_context(db: Session, user_id: int, document_id: Optional[int], topic: str, sample_even: bool = False) -> str:
    if document_id is None:
        return ""
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == user_id).first()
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
        .filter(Document.id == document_id, Document.user_id == user_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    if not records:
        return ""

    if sample_even:
        max_samples = min(10, len(records))
        step = max(1, len(records) // max_samples)
        picked = [records[i] for i in range(0, len(records), step)][:max_samples]
        return "\n\n---\n\n".join(f"[{r[2]}, Page {r[3]}]\n{r[4]}" for r in picked)

    hits = retrieve_relevant_chunks(topic, records, top_k=6, min_score=0.01)
    if hits:
        return "\n\n---\n\n".join(f"[{r.document_name}, Page {r.page_number}]\n{r.content}" for r in hits)
    return "\n\n---\n\n".join(f"[{r[2]}, Page {r[3]}]\n{r[4]}" for r in records[:6])


def _render_pdf_bytes(title: str, subtitle: str, body_text: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, title=title)
    styles = getSampleStyleSheet()
    title_style = styles["Title"]
    sub_style = ParagraphStyle("Sub", parent=styles["Normal"], textColor="#4f46e5", fontSize=10, spaceAfter=12)
    body_style = ParagraphStyle("Body", parent=styles["Normal"], fontSize=10, leading=14, spaceAfter=6)

    story = [Paragraph(title.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), title_style)]
    if subtitle:
        story.append(Paragraph(subtitle.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), sub_style))
    story.append(Spacer(1, 8))

    for raw_line in body_text.splitlines():
        line = raw_line.strip()
        if not line:
            story.append(Spacer(1, 6))
            continue
        safe = line.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        if safe.startswith("#"):
            safe = f"<b>{safe.lstrip('#').strip()}</b>"
        elif "**" in safe:
            parts = safe.split("**")
            rebuilt = ""
            for i, part in enumerate(parts):
                rebuilt += f"<b>{part}</b>" if i % 2 == 1 else part
            safe = rebuilt
        story.append(Paragraph(safe, body_style))

    doc.build(story)
    return buf.getvalue()


@router.post("/mind-map", response_model=AIToolArtifactOut, status_code=status.HTTP_201_CREATED)
async def generate_mind_map(
    payload: AIToolRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ctx = _get_doc_context(db, current_user.id, payload.document_id, payload.topic, sample_even=True)
    system_prompt = (
        "You are StudyMate AI. Return ONLY valid JSON (no markdown fences needed, or a single ```json block) "
        f"representing a clear academic mind map in {payload.language} at a {payload.difficulty} level.\n"
        'Schema: {"label": "Main Topic", "children": [{"label": "Branch", "children": [{"label": "Subtopic"}]}]} '
        "Keep 4-6 main branches with 2-4 concise subtopics each."
    )
    user_prompt = f"Topic: {payload.topic}"
    if ctx:
        user_prompt += f"\n\nDocument Reference:\n{ctx}"

    try:
        raw = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.3,
            max_tokens=1600,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    tree: Any
    try:
        tree = extract_json_from_llm(raw)
        if not isinstance(tree, dict) or "label" not in tree:
            raise ValueError("Invalid tree")
    except Exception:
        tree = {"label": payload.topic, "children": [{"label": "Overview", "children": [{"label": raw[:180]}]}]}

    artifact = AIToolArtifact(
        user_id=current_user.id,
        document_id=payload.document_id,
        tool_type="mind_map",
        topic=payload.topic.strip(),
        title=f"{payload.topic} — Mind Map",
        language=payload.language,
        content_text=json.dumps(tree, indent=2),
        content_json=tree,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    return artifact


@router.post("/important-questions", response_model=AIToolArtifactOut, status_code=status.HTTP_201_CREATED)
async def generate_important_questions(
    payload: AIToolRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ctx = _get_doc_context(db, current_user.id, payload.document_id, payload.topic, sample_even=False)
    system_prompt = (
        "You are StudyMate AI, an exam preparation specialist. "
        f"Generate {payload.count} high-yield important exam questions with concise model answers in {payload.language} "
        f"at a {payload.difficulty} level. Group into Short Answer, Long Answer, and Viva/Conceptual using clean Markdown."
    )
    user_prompt = f"Topic: {payload.topic}"
    if ctx:
        user_prompt += f"\n\nSource Material:\n{ctx}"

    try:
        text = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.35,
            max_tokens=2000,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    artifact = AIToolArtifact(
        user_id=current_user.id,
        document_id=payload.document_id,
        tool_type="important_questions",
        topic=payload.topic.strip(),
        title=f"{payload.topic} — Important Questions",
        language=payload.language,
        content_text=text,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    return artifact


@router.post("/revision-assistant", response_model=AIToolArtifactOut, status_code=status.HTTP_201_CREATED)
async def generate_revision_sheet(
    payload: AIToolRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ctx = _get_doc_context(db, current_user.id, payload.document_id, payload.topic, sample_even=False)
    system_prompt = (
        "You are StudyMate AI, an active-recall revision assistant. "
        f"Create a fast revision guide in {payload.language} ({payload.difficulty} level) containing:\n"
        "1. 60-Second Recap\n2. Key Formulas / Definitions\n3. Common Exam Mistakes to Avoid\n4. 5 Quick Self-Check Prompts."
    )
    user_prompt = f"Topic: {payload.topic}"
    if ctx:
        user_prompt += f"\n\nSource Material:\n{ctx}"

    try:
        text = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.35,
            max_tokens=1800,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    artifact = AIToolArtifact(
        user_id=current_user.id,
        document_id=payload.document_id,
        tool_type="revision",
        topic=payload.topic.strip(),
        title=f"{payload.topic} — Revision Guide",
        language=payload.language,
        content_text=text,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    return artifact


@router.post("/chapter-summary", response_model=AIToolArtifactOut, status_code=status.HTTP_201_CREATED)
async def generate_chapter_summary(
    payload: AIToolRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ctx = _get_doc_context(db, current_user.id, payload.document_id, payload.topic, sample_even=True)
    system_prompt = (
        "You are StudyMate AI, an academic chapter & PDF summarizer. "
        f"Write a structured summary in {payload.language} ({payload.difficulty} level) with:\n"
        "1. Executive Summary\n2. Key Concepts & Takeaways\n3. Important Definitions\n4. Exam Focus Points.\n"
        "If source excerpts are provided, cite page numbers."
    )
    user_prompt = f"Chapter / Document Focus: {payload.topic}"
    if ctx:
        user_prompt += f"\n\nUploaded Document Excerpts:\n{ctx}"

    try:
        text = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.3,
            max_tokens=2000,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    artifact = AIToolArtifact(
        user_id=current_user.id,
        document_id=payload.document_id,
        tool_type="chapter_summary",
        topic=payload.topic.strip(),
        title=f"{payload.topic} — Summary",
        language=payload.language,
        content_text=text,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    return artifact


@router.post("/chapter-notes", response_model=AIToolArtifactOut, status_code=status.HTTP_201_CREATED)
async def generate_chapter_notes(
    payload: AIToolRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ctx = _get_doc_context(db, current_user.id, payload.document_id, payload.topic, sample_even=True)
    system_prompt = (
        "You are StudyMate AI. Organize the material into clear Chapter-wise / Section-wise Study Notes "
        f"in {payload.language} ({payload.difficulty} level) using clean Markdown headings (`## Chapter / Section`, bullets, formulas)."
    )
    user_prompt = f"Topic / Book / Document: {payload.topic}"
    if ctx:
        user_prompt += f"\n\nDocument Excerpts:\n{ctx}"

    try:
        text = await generate_chat_completion(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            temperature=0.3,
            max_tokens=2200,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMProviderError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    artifact = AIToolArtifact(
        user_id=current_user.id,
        document_id=payload.document_id,
        tool_type="chapter_notes",
        topic=payload.topic.strip(),
        title=f"{payload.topic} — Chapter-wise Notes",
        language=payload.language,
        content_text=text,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    return artifact


@router.get("/artifacts", response_model=List[AIToolArtifactOut])
def list_artifacts(
    tool_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(AIToolArtifact).filter(AIToolArtifact.user_id == current_user.id)
    if tool_type:
        q = q.filter(AIToolArtifact.tool_type == tool_type)
    return q.order_by(AIToolArtifact.created_at.desc()).all()


@router.delete("/artifacts/{artifact_id}", status_code=status.HTTP_200_OK)
def delete_artifact(
    artifact_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(AIToolArtifact)
        .filter(AIToolArtifact.id == artifact_id, AIToolArtifact.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found.")
    db.delete(item)
    db.commit()
    return {"message": "Deleted."}


@router.get("/notes/{note_id}/export-pdf")
def export_note_pdf(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")
    pdf_bytes = _render_pdf_bytes(note.title, f"Topic: {note.topic} | Format: {note.note_type} | Language: {note.language}", note.content)
    safe_name = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in note.topic)[:40] or "notes"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


@router.get("/artifacts/{artifact_id}/export-pdf")
def export_artifact_pdf(
    artifact_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(AIToolArtifact)
        .filter(AIToolArtifact.id == artifact_id, AIToolArtifact.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact not found.")
    pdf_bytes = _render_pdf_bytes(item.title, f"Type: {item.tool_type} | Language: {item.language}", item.content_text)
    safe_name = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in item.topic)[:40] or "study_tool"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )
