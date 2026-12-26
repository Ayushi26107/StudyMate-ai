import re
from dataclasses import dataclass
from pathlib import Path
from typing import List

import pymupdf as fitz
from docx import Document as DocxDocument


@dataclass
class ExtractedPage:
    page_number: int
    text: str


@dataclass
class TextChunk:
    chunk_index: int
    page_number: int
    content: str


def clean_text(raw: str) -> str:
    """Normalize whitespace and strip control characters while preserving structure."""
    text = raw.replace("\x00", " ")
    text = re.sub(r"\r\n|\r", "\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages_from_file(file_path: Path, file_type: str) -> List[ExtractedPage]:
    """Extract text per page/section from PDF, DOCX, or TXT files."""
    ft = file_type.lower().lstrip(".")
    pages: List[ExtractedPage] = []

    if ft == "pdf":
        with fitz.open(str(file_path)) as doc:
            for idx, page in enumerate(doc, start=1):
                txt = clean_text(page.get_text("text") or "")
                if txt:
                    pages.append(ExtractedPage(page_number=idx, text=txt))
    elif ft == "docx":
        doc = DocxDocument(str(file_path))
        paragraphs = [clean_text(p.text) for p in doc.paragraphs if p.text and p.text.strip()]
        # Group paragraphs into logical pages (~2500 chars each) for citation references
        current_buf: List[str] = []
        current_len = 0
        page_num = 1
        for para in paragraphs:
            current_buf.append(para)
            current_len += len(para)
            if current_len >= 2500:
                pages.append(ExtractedPage(page_number=page_num, text="\n\n".join(current_buf)))
                current_buf = []
                current_len = 0
                page_num += 1
        if current_buf:
            pages.append(ExtractedPage(page_number=page_num, text="\n\n".join(current_buf)))
    elif ft in ("txt", "md", "csv"):
        raw = file_path.read_text(encoding="utf-8", errors="replace")
        cleaned = clean_text(raw)
        if cleaned:
            # Split long text/markdown/csv into logical ~2500 char pages
            pos = 0
            page_num = 1
            while pos < len(cleaned):
                pages.append(ExtractedPage(page_number=page_num, text=cleaned[pos : pos + 2500]))
                pos += 2500
                page_num += 1
    else:
        raise ValueError(f"Unsupported file type: {file_type}")

    return pages


def chunk_pages(
    pages: List[ExtractedPage],
    chunk_size: int = 850,
    chunk_overlap: int = 150,
) -> List[TextChunk]:
    """Split extracted pages into overlapping chunks preserving page numbers."""
    chunks: List[TextChunk] = []
    chunk_idx = 0

    for page in pages:
        text = page.text
        if len(text) <= chunk_size:
            chunks.append(TextChunk(chunk_index=chunk_idx, page_number=page.page_number, content=text))
            chunk_idx += 1
            continue

        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            # Try to break at a sentence or word boundary
            if end < len(text):
                boundary = max(
                    text.rfind(". ", start + chunk_size // 2, end),
                    text.rfind("\n", start + chunk_size // 2, end),
                    text.rfind(" ", start + chunk_size // 2, end),
                )
                if boundary > start:
                    end = boundary + 1

            segment = text[start:end].strip()
            if segment:
                chunks.append(TextChunk(chunk_index=chunk_idx, page_number=page.page_number, content=segment))
                chunk_idx += 1

            if end >= len(text):
                break
            start = max(end - chunk_overlap, start + 1)

    return chunks
