from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


# --- AI Learning Tools ---
class AIToolRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=255)
    document_id: Optional[int] = None
    language: str = Field(default="English", max_length=32)
    difficulty: str = Field(default="Intermediate", max_length=32)
    count: int = Field(default=6, ge=1, le=20)


class AIToolArtifactOut(BaseModel):
    id: int
    document_id: Optional[int] = None
    tool_type: str
    topic: str
    title: str
    language: str
    content_text: str
    content_json: Optional[Any] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Study Management ---
class StudySessionCreate(BaseModel):
    subject: str = Field(default="General", max_length=120)
    topic: str = Field(default="", max_length=255)
    duration_minutes: int = Field(..., ge=1, le=360)
    session_type: str = Field(default="pomodoro", max_length=32)
    completed: bool = True


class StudySessionOut(BaseModel):
    id: int
    subject: str
    topic: str
    duration_minutes: int
    session_type: str
    completed: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class DailyGoalUpdate(BaseModel):
    target_minutes: int = Field(default=90, ge=10, le=720)
    target_quizzes: int = Field(default=1, ge=1, le=20)
    target_flashcards: int = Field(default=10, ge=1, le=200)


class AssignmentCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    subject: str = Field(default="General", max_length=120)
    description: str = Field(default="", max_length=1000)
    due_date: str = Field(..., min_length=8, max_length=32)
    priority: str = Field(default="Medium", max_length=32)


class AssignmentUpdate(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
    title: Optional[str] = None


class AssignmentOut(BaseModel):
    id: int
    title: str
    subject: str
    description: str
    due_date: str
    priority: str
    status: str
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ExamCreate(BaseModel):
    exam_name: str = Field(..., min_length=1, max_length=200)
    subject: str = Field(default="General", max_length=120)
    exam_date: str = Field(..., min_length=8, max_length=32)
    target_score: float = Field(default=85.0, ge=0, le=100)
    notes: str = Field(default="", max_length=1000)


class ExamOut(BaseModel):
    id: int
    exam_name: str
    subject: str
    exam_date: str
    target_score: float
    notes: str
    created_at: datetime

    model_config = {"from_attributes": True}


class MistakeReviewRequest(BaseModel):
    attempt_id: int
    question_index: int
    topic: str = ""


# --- Productivity ---
class BookmarkCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    item_type: str = Field(default="topic", max_length=32)
    ref_id: Optional[int] = None
    subject: str = Field(default="General", max_length=120)
    url_or_path: str = Field(default="", max_length=512)
    note: str = Field(default="", max_length=1000)


class BookmarkOut(BaseModel):
    id: int
    title: str
    item_type: str
    ref_id: Optional[int] = None
    subject: str
    url_or_path: str
    note: str
    created_at: datetime

    model_config = {"from_attributes": True}
