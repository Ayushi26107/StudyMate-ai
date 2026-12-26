from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class SubjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    exam_date: Optional[str] = Field(default=None, max_length=32)
    target_hours: float = Field(default=10.0, ge=0.5, le=500.0)
    color: str = Field(default="#6366f1", max_length=32)


class SubjectOut(BaseModel):
    id: int
    name: str
    exam_date: Optional[str] = None
    target_hours: float
    color: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TaskCreate(BaseModel):
    subject_id: Optional[int] = None
    subject_name: str = Field(..., min_length=1, max_length=120)
    topic: str = Field(..., min_length=1, max_length=255)
    exam_date: Optional[str] = None
    scheduled_date: str = Field(..., min_length=8, max_length=32)
    priority: str = Field(default="Medium", max_length=32)
    difficulty: str = Field(default="Medium", max_length=32)
    estimated_minutes: int = Field(default=45, ge=10, le=480)


class TaskUpdate(BaseModel):
    status: Optional[str] = None  # pending | completed
    priority: Optional[str] = None
    scheduled_date: Optional[str] = None


class TaskOut(BaseModel):
    id: int
    subject_id: Optional[int] = None
    subject_name: str
    topic: str
    exam_date: Optional[str] = None
    scheduled_date: str
    priority: str
    difficulty: str
    estimated_minutes: int
    status: str
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class PlanGenerateRequest(BaseModel):
    subject_name: str = Field(..., min_length=1, max_length=120)
    topics: List[str] = Field(default_factory=list)
    document_id: Optional[int] = None
    exam_date: str = Field(..., min_length=8, max_length=32)
    daily_minutes: int = Field(default=90, ge=15, le=480)
    difficulty: str = Field(default="Medium", max_length=32)
