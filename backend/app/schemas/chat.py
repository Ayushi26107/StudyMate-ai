from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class SourceCitation(BaseModel):
    document_id: int
    document_name: str
    page_number: int
    snippet: str
    score: float


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    session_id: Optional[int] = None
    document_id: Optional[int] = None
    use_documents: bool = False
    mode: str = Field(default="Simple Explanation", max_length=64)
    language: str = Field(default="English", max_length=32)
    difficulty: str = Field(default="Intermediate", max_length=32)


class ChatMessageOut(BaseModel):
    id: int
    session_id: int
    role: str
    content: str
    mode: Optional[str] = None
    language: Optional[str] = None
    difficulty: Optional[str] = None
    sources_json: Optional[List[SourceCitation]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatResponse(BaseModel):
    session_id: int
    assistant_message: ChatMessageOut
    sources: List[SourceCitation] = []


class ChatSessionOut(BaseModel):
    id: int
    title: str
    session_type: str
    document_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    messages: List[ChatMessageOut] = []

    model_config = {"from_attributes": True}
