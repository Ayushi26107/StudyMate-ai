from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class FlashcardGenerateRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=255)
    document_id: Optional[int] = None
    note_id: Optional[int] = None
    count: int = Field(default=6, ge=1, le=20)
    language: str = Field(default="English", max_length=32)


class FlashcardReviewRequest(BaseModel):
    quality: int = Field(..., ge=0, le=5)  # 0-2 = needs revision, 3-5 = learned/good
    mark_status: Optional[str] = None  # learned | revision | learning


class FlashcardOut(BaseModel):
    id: int
    document_id: Optional[int] = None
    topic: str
    front: str
    back: str
    status: str
    repetitions: int
    interval_days: int
    ease_factor: float
    next_review_at: datetime
    last_reviewed_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}
