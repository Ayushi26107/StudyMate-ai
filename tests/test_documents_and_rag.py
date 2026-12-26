import io
from unittest.mock import AsyncMock, patch
import fitz
from docx import Document as DocxDocument

from app.rag.vector_store import retrieve_relevant_chunks
from conftest import register_and_login


def _make_sample_pdf_bytes() -> bytes:
    doc = fitz.open()
    page1 = doc.new_page()
    page1.insert_text(
        (72, 72),
        "Retrieval-Augmented Generation (RAG) combines vector search with Large Language Models "
        "to ground answers in verified documents and reduce hallucinations.",
    )
    page2 = doc.new_page()
    page2.insert_text(
        (72, 72),
        "Binary Search Trees have O(log n) average search complexity when balanced.",
    )
    return doc.tobytes()


def _make_sample_docx_bytes() -> bytes:
    d = DocxDocument()
    d.add_paragraph("Database normalization reduces data redundancy. Third Normal Form (3NF) removes transitive dependencies.")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def test_document_upload_isolation_and_deletion(client):
    token_a = register_and_login(client, "doc_user_a@example.com")
    token_b = register_and_login(client, "doc_user_b@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Reject unsupported file type
    bad = client.post(
        "/api/documents/upload",
        headers=headers_a,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad.status_code == 400

    # Reject empty file
    empty = client.post(
        "/api/documents/upload",
        headers=headers_a,
        files={"file": ("empty.txt", b"", "text/plain")},
    )
    assert empty.status_code == 400

    # Upload real PDF
    pdf_bytes = _make_sample_pdf_bytes()
    up_pdf = client.post(
        "/api/documents/upload",
        headers=headers_a,
        files={"file": ("rag_notes.pdf", pdf_bytes, "application/pdf")},
    )
    assert up_pdf.status_code == 201
    doc_data = up_pdf.json()
    assert doc_data["page_count"] == 2
    assert doc_data["chunk_count"] >= 2
    doc_id = doc_data["id"]

    # Upload real DOCX
    docx_bytes = _make_sample_docx_bytes()
    up_docx = client.post(
        "/api/documents/upload",
        headers=headers_a,
        files={"file": ("dbms.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert up_docx.status_code == 201

    # User B cannot access or delete User A's document
    assert client.get(f"/api/documents/{doc_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/documents/{doc_id}", headers=headers_b).status_code == 404

    # User A can list and delete
    lst = client.get("/api/documents", headers=headers_a)
    assert lst.status_code == 200
    assert len(lst.json()) >= 2

    dele = client.delete(f"/api/documents/{doc_id}", headers=headers_a)
    assert dele.status_code == 200


def test_rag_retrieval_relevance():
    records = [
        (1, 10, "rag_notes.pdf", 1, "Retrieval-Augmented Generation combines vector search with LLMs to reduce hallucinations."),
        (2, 10, "rag_notes.pdf", 2, "Binary Search Trees provide O(log n) average lookup time."),
        (3, 11, "dbms.docx", 1, "Third Normal Form removes transitive dependencies in relational databases."),
        (4, 11, "dbms.docx", 2, "ACID properties ensure Atomicity, Consistency, Isolation, and Durability."),
    ]
    hits = retrieve_relevant_chunks("How does RAG reduce hallucinations?", records, top_k=2)
    assert len(hits) >= 1
    assert hits[0].document_name == "rag_notes.pdf"
    assert hits[0].page_number == 1

    irrelevant = retrieve_relevant_chunks("Quantum entanglement teleportation", records, top_k=2, min_score=0.2)
    assert len(irrelevant) == 0


def test_rag_summarize_provides_document_excerpts(client):
    token = register_and_login(client, "rag_summarize@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    pdf_bytes = _make_sample_pdf_bytes()
    up_pdf = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("unit5.pdf", pdf_bytes, "application/pdf")},
    )
    assert up_pdf.status_code == 201
    doc_id = up_pdf.json()["id"]

    captured_messages = []

    async def fake_llm(messages, **kwargs):
        captured_messages.extend(messages)
        return "Summary: The PDF covers RAG and Binary Search Trees [Source: unit5.pdf, Page 1]."

    with patch("app.api.chat.generate_chat_completion", side_effect=fake_llm):
        res = client.post(
            "/api/chat",
            headers=headers,
            json={"message": "summarize", "document_id": doc_id, "use_documents": True},
        )
    assert res.status_code == 200
    body = res.json()["assistant_message"]
    assert "RAG" in body["content"]
    assert len(body["sources_json"]) >= 2
    assert "Retrieval-Augmented Generation" in captured_messages[-1]["content"]
