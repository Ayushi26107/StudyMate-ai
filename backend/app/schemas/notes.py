from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class NoteGenerateRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=255)
    document_id: Optional[int] = None
    note_type: str = Field(default="Detailed Notes", max_length=64)
    length: str = Field(default="Medium", max_length=32)  # Short | Medium | Detailed
    language: str = Field(default="English", max_length=32)


class NoteUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    content: Optional[str] = Field(default=None, min_length=1)


class NoteOut(BaseModel):
    id: int
    document_id: Optional[int] = None
    title: str
    topic: str
    note_type: str
    length: str
    language: str
    content: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
