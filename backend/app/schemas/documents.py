from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class DocumentOut(BaseModel):
    id: int
    original_filename: str
    file_type: str
    file_size: int
    page_count: int
    chunk_count: int
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class DocumentChunkOut(BaseModel):
    id: int
    chunk_index: int
    page_number: int
    content: str

    model_config = {"from_attributes": True}


class DocumentDetailOut(DocumentOut):
    chunks: List[DocumentChunkOut] = []
