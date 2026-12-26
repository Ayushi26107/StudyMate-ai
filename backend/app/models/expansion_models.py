from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class StudySessionLog(Base):
    __tablename__ = "study_session_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject = Column(String(120), default="General", nullable=False)
    topic = Column(String(255), default="", nullable=False)
    duration_minutes = Column(Integer, nullable=False)
    session_type = Column(String(32), default="pomodoro", nullable=False)  # pomodoro | custom | review
    completed = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class DailyGoal(Base):
    __tablename__ = "daily_goals"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    goal_date = Column(String(16), nullable=False, index=True)  # YYYY-MM-DD
    target_minutes = Column(Integer, default=90, nullable=False)
    target_quizzes = Column(Integer, default=1, nullable=False)
    target_flashcards = Column(Integer, default=10, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    subject = Column(String(120), default="General", nullable=False)
    description = Column(Text, default="", nullable=False)
    due_date = Column(String(32), nullable=False, index=True)  # YYYY-MM-DD
    priority = Column(String(32), default="Medium", nullable=False)  # Low | Medium | High
    status = Column(String(32), default="pending", nullable=False)  # pending | in_progress | completed
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ExamCountdown(Base):
    __tablename__ = "exam_countdowns"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_name = Column(String(200), nullable=False)
    subject = Column(String(120), default="General", nullable=False)
    exam_date = Column(String(32), nullable=False, index=True)  # YYYY-MM-DD
    target_score = Column(Float, default=85.0, nullable=False)
    notes = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Bookmark(Base):
    __tablename__ = "bookmarks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    item_type = Column(String(32), default="topic", nullable=False)  # topic | note | document | quiz | link
    ref_id = Column(Integer, nullable=True)
    subject = Column(String(120), default="General", nullable=False)
    url_or_path = Column(String(512), default="", nullable=False)
    note = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class NotificationState(Base):
    __tablename__ = "notification_states"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    notif_key = Column(String(200), nullable=False, index=True)
    is_read = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class MistakeReview(Base):
    __tablename__ = "mistake_reviews"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    attempt_id = Column(Integer, nullable=False, index=True)
    question_index = Column(Integer, nullable=False)
    topic = Column(String(255), default="", nullable=False)
    reviewed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AIToolArtifact(Base):
    __tablename__ = "ai_tool_artifacts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    tool_type = Column(String(64), nullable=False, index=True)  # mind_map | important_questions | revision | chapter_summary | chapter_notes
    topic = Column(String(255), nullable=False)
    title = Column(String(255), nullable=False)
    language = Column(String(32), default="English", nullable=False)
    content_text = Column(Text, default="", nullable=False)
    content_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
