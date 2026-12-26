from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import ChatMessage, ChatSession, Document, DocumentChunk, User
from app.rag.vector_store import retrieve_relevant_chunks
from app.schemas.chat import ChatMessageOut, ChatRequest, ChatResponse, ChatSessionOut, SourceCitation
from app.services.llm_service import (
    LLMNotConfiguredError,
    LLMProviderError,
    generate_chat_completion,
    get_llm_status,
)

router = APIRouter(prefix="/chat", tags=["AI Tutor & RAG Chat"])

MODE_INSTRUCTIONS = {
    "Simple Explanation": "Explain clearly in beginner-friendly language with everyday analogies and a concise summary.",
    "Detailed Explanation": "Provide a thorough, well-structured academic explanation covering underlying principles, edge cases, and examples.",
    "Exam Preparation": "Structure the answer for university exams: key definitions, bullet points, important formulas/diagrams in text, and likely exam questions.",
    "Step-by-Step Learning": "Break the concept down into numbered sequential steps, verifying understanding at each step.",
    "Programming Tutor": "Explain programming concepts with clean, well-commented code snippets, time/space complexity, and common pitfalls.",
}


@router.get("/status")
def llm_status(current_user: User = Depends(get_current_user)):
    """Return whether an LLM provider is configured (no secrets exposed)."""
    return get_llm_status()


@router.post("", response_model=ChatResponse)
async def chat_with_tutor_or_rag(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send a message to the AI Tutor or Chat-with-PDF RAG assistant."""
    session = None
    if payload.session_id is not None:
        session = (
            db.query(ChatSession)
            .filter(ChatSession.id == payload.session_id, ChatSession.user_id == current_user.id)
            .first()
        )
        if not session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    is_rag = payload.use_documents or payload.document_id is not None
    if session is None:
        session = ChatSession(
            user_id=current_user.id,
            document_id=payload.document_id,
            title=payload.message[:60].strip() or "Study Session",
            session_type="rag" if is_rag else "tutor",
        )
        db.add(session)
        db.flush()

    sources: List[SourceCitation] = []
    rag_context_block = ""

    if is_rag:
        chunk_query = (
            db.query(
                DocumentChunk.id,
                DocumentChunk.document_id,
                Document.original_filename,
                DocumentChunk.page_number,
                DocumentChunk.content,
            )
            .join(Document, DocumentChunk.document_id == Document.id)
            .filter(Document.user_id == current_user.id)
        )
        if payload.document_id is not None:
            doc_exists = (
                db.query(Document)
                .filter(Document.id == payload.document_id, Document.user_id == current_user.id)
                .first()
            )
            if not doc_exists:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected document not found.")
            chunk_query = chunk_query.filter(Document.id == payload.document_id)

        records = chunk_query.all()
        if not records:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No uploaded documents found. Please upload a PDF, DOCX, TXT, MD, or CSV file first.",
            )

        q_lower = payload.message.lower()
        is_overview_query = any(
            kw in q_lower
            for kw in (
                "summarize",
                "summary",
                "overview",
                "explain this",
                "what is this",
                "key points",
                "main points",
                "important topics",
                "all topics",
                "gist",
                "brief",
                "outline",
            )
        )

        if is_overview_query:
            # Sample evenly across the document(s) so summaries cover start, middle, and end
            max_samples = min(10, len(records))
            step = max(1, len(records) // max_samples)
            sampled = [records[i] for i in range(0, len(records), step)][:max_samples]
            for r in sampled:
                sources.append(
                    SourceCitation(
                        document_id=r[1],
                        document_name=r[2],
                        page_number=r[3],
                        snippet=r[4][:240] + ("..." if len(r[4]) > 240 else ""),
                        score=1.0,
                    )
                )
            rag_context_block = "\n\n---\n\n".join(
                f"[Source: {r[2]}, Page {r[3]}]\n{r[4]}" for r in sampled
            )
        else:
            retrieved = retrieve_relevant_chunks(payload.message, records, top_k=5, min_score=0.05)
            if not retrieved:
                retrieved = retrieve_relevant_chunks(payload.message, records, top_k=5, min_score=0.0)
            if retrieved:
                context_parts = []
                for r in retrieved:
                    sources.append(
                        SourceCitation(
                            document_id=r.document_id,
                            document_name=r.document_name,
                            page_number=r.page_number,
                            snippet=r.content[:240] + ("..." if len(r.content) > 240 else ""),
                            score=r.score,
                        )
                    )
                    context_parts.append(
                        f"[Source: {r.document_name}, Page {r.page_number}]\n{r.content}"
                    )
                rag_context_block = "\n\n---\n\n".join(context_parts)
            else:
                fallback_records = records[:5]
                for r in fallback_records:
                    sources.append(
                        SourceCitation(
                            document_id=r[1],
                            document_name=r[2],
                            page_number=r[3],
                            snippet=r[4][:240] + ("..." if len(r[4]) > 240 else ""),
                            score=0.0,
                        )
                    )
                rag_context_block = "\n\n---\n\n".join(
                    f"[Source: {r[2]}, Page {r[3]}]\n{r[4]}" for r in fallback_records
                )

    mode_guide = MODE_INSTRUCTIONS.get(payload.mode, MODE_INSTRUCTIONS["Simple Explanation"])
    edu_level = getattr(current_user, "education_level", "Undergraduate") or "Undergraduate"

    if is_rag:
        system_prompt = (
            "You are StudyMate AI, a world-class academic research & RAG assistant (on par with ChatGPT, Gemini, and Claude). "
            f"Tailor your clarity and depth for a **{edu_level}** student responding in **{payload.language}** at a **{payload.difficulty}** level. "
            f"Style: {mode_guide}\n\n"
            "FORMATTING & QUALITY RULES:\n"
            "- Open with a clear, direct answer or high-level summary.\n"
            "- Organize the response cleanly with Markdown headings (`###`), bullet points, numbered steps, and Markdown tables when comparing concepts.\n"
            "- Format formulas cleanly in LaTeX (`$...$` inline, `$$...$$` display) and code in fenced blocks with language tags.\n"
            "- Be thorough, clear, and genuinely helpful—never give a bare one-line answer when the excerpts support a full explanation.\n\n"
            "CRITICAL GROUNDING RULES:\n"
            "1. Answer ONLY using the provided document excerpts below.\n"
            "2. Cite the document name and page number inline (e.g., [Source: notes.pdf, Page 3]) for facts you state.\n"
            "3. If the provided excerpts do NOT contain enough information to answer the question, "
            "explicitly state: 'This information is not available in your uploaded documents.' "
            "Do NOT invent facts or use outside assumptions as document evidence."
        )
        if rag_context_block:
            user_prompt = (
                f"Uploaded Document Excerpts:\n{rag_context_block}\n\n"
                f"Student Question: {payload.message}"
            )
        else:
            user_prompt = (
                "Uploaded Document Excerpts: (No sufficiently relevant excerpts matched this query.)\n\n"
                f"Student Question: {payload.message}"
            )
    else:
        system_prompt = (
            "You are StudyMate AI, a world-class personal AI tutor (on par with ChatGPT, Gemini, and Claude). "
            f"Tailor every explanation specifically for a **{edu_level}** student in **{payload.language}** at a **{payload.difficulty}** level. "
            f"Response Mode ({payload.mode}): {mode_guide}\n\n"
            "RESPONSE QUALITY & FORMATTING RULES:\n"
            "- Start with a clear, direct answer or core intuition first.\n"
            "- Use clean Markdown headings (`###`), bold key terms, bullet points, numbered steps, and tables when comparing ideas.\n"
            "- Include at least one concrete worked example, real-world analogy, or runnable code snippet (with language tags) where helpful.\n"
            "- Format all mathematical expressions cleanly in LaTeX (`$...$` inline, `$$...$$` display).\n"
            "- End with a crisp **Key Takeaway** (1–2 bullets) so the student remembers it easily.\n"
            "- Accuracy rule: Do not fabricate citations, statistics, or facts. If uncertain, state that clearly."
        )
        user_prompt = payload.message

    # Build conversation history (last 8 messages)
    prior_messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    llm_messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for m in prior_messages[-8:]:
        llm_messages.append({"role": m.role, "content": m.content})
    llm_messages.append({"role": "user", "content": user_prompt})

    try:
        reply_text = await generate_chat_completion(llm_messages, temperature=0.5, max_tokens=3072)
    except LLMNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except LLMProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    # Persist user message and assistant response
    user_msg = ChatMessage(
        session_id=session.id,
        user_id=current_user.id,
        role="user",
        content=payload.message,
        mode=payload.mode,
        language=payload.language,
        difficulty=payload.difficulty,
    )
    assistant_msg = ChatMessage(
        session_id=session.id,
        user_id=current_user.id,
        role="assistant",
        content=reply_text,
        mode=payload.mode,
        language=payload.language,
        difficulty=payload.difficulty,
        sources_json=[s.model_dump() for s in sources] if sources else None,
    )
    db.add_all([user_msg, assistant_msg])
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        session_id=session.id,
        assistant_message=ChatMessageOut.model_validate(assistant_msg),
        sources=sources,
    )


@router.get("/history", response_model=List[ChatSessionOut])
def get_chat_history(
    session_type: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all chat sessions and their messages for the current user."""
    query = db.query(ChatSession).filter(ChatSession.user_id == current_user.id)
    if session_type in ("tutor", "rag"):
        query = query.filter(ChatSession.session_type == session_type)
    return query.order_by(ChatSession.updated_at.desc()).all()


@router.delete("/sessions/{session_id}", status_code=status.HTTP_200_OK)
def delete_chat_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a chat session belonging to the current user."""
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    db.delete(session)
    db.commit()
    return {"message": "Chat session deleted."}
