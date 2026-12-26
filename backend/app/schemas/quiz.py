from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class QuizGenerateRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=255)
    document_id: Optional[int] = None
    source_only: bool = False
    difficulty: str = Field(default="Medium", max_length=32)  # Easy | Medium | Hard
    question_count: int = Field(default=5, ge=1, le=20)
    question_types: List[str] = Field(default=["mcq", "true_false", "short_answer"])
    time_limit_minutes: int = Field(default=15, ge=1, le=180)
    language: str = Field(default="English", max_length=32)


class QuizQuestionOut(BaseModel):
    id: int
    question_type: str
    question_text: str
    options_json: Optional[List[str]] = None
    topic: str

    model_config = {"from_attributes": True}


class QuizOut(BaseModel):
    id: int
    document_id: Optional[int] = None
    title: str
    topic: str
    difficulty: str
    question_count: int
    time_limit_minutes: int
    source_only: bool
    created_at: datetime
    questions: List[QuizQuestionOut] = []

    model_config = {"from_attributes": True}


class QuizAnswerItem(BaseModel):
    question_id: int
    user_answer: str


class QuizSubmitRequest(BaseModel):
    quiz_id: int
    answers: List[QuizAnswerItem]
    time_taken_seconds: int = Field(default=0, ge=0)


class QuizAttemptOut(BaseModel):
    id: int
    quiz_id: int
    topic: str
    score: float
    correct_count: int
    total_questions: int
    accuracy: float
    time_taken_seconds: int
    answers_json: List[Dict[str, Any]]
    created_at: datetime

    model_config = {"from_attributes": True}
