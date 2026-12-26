from datetime import date, datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import Document, DocumentChunk, QuizAttempt, StudySubject, StudyTask, User
from app.schemas.planner import (
    PlanGenerateRequest,
    SubjectCreate,
    SubjectOut,
    TaskCreate,
    TaskOut,
    TaskUpdate,
)

router = APIRouter(prefix="/planner", tags=["Smart Study Planner"])


@router.post("/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED)
def create_subject(
    payload: SubjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    subj = StudySubject(
        user_id=current_user.id,
        name=payload.name.strip(),
        exam_date=payload.exam_date,
        target_hours=payload.target_hours,
        color=payload.color,
    )
    db.add(subj)
    db.commit()
    db.refresh(subj)
    return subj


@router.get("/subjects", response_model=List[SubjectOut])
def list_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(StudySubject)
        .filter(StudySubject.user_id == current_user.id)
        .order_by(StudySubject.created_at.desc())
        .all()
    )


@router.post("/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = StudyTask(
        user_id=current_user.id,
        subject_id=payload.subject_id,
        subject_name=payload.subject_name.strip(),
        topic=payload.topic.strip(),
        exam_date=payload.exam_date,
        scheduled_date=payload.scheduled_date,
        priority=payload.priority,
        difficulty=payload.difficulty,
        estimated_minutes=payload.estimated_minutes,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.get("/tasks", response_model=List[TaskOut])
def list_tasks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(StudyTask)
        .filter(StudyTask.user_id == current_user.id)
        .order_by(StudyTask.scheduled_date.asc(), StudyTask.id.asc())
        .all()
    )


@router.patch("/tasks/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = (
        db.query(StudyTask)
        .filter(StudyTask.id == task_id, StudyTask.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study task not found.")

    if payload.status in ("pending", "completed"):
        task.status = payload.status
        task.completed_at = datetime.now(timezone.utc) if payload.status == "completed" else None
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.scheduled_date is not None:
        task.scheduled_date = payload.scheduled_date

    db.commit()
    db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_200_OK)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = (
        db.query(StudyTask)
        .filter(StudyTask.id == task_id, StudyTask.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study task not found.")
    db.delete(task)
    db.commit()
    return {"message": "Study task deleted."}


@router.post("/generate", response_model=List[TaskOut], status_code=status.HTTP_201_CREATED)
def generate_smart_plan(
    payload: PlanGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Generate a personalized study schedule based on:
    - Exam deadline
    - Topic difficulty
    - Previous quiz performance (weak topics prioritized first)
    - Available daily study minutes
    """
    try:
        exam_dt = date.fromisoformat(payload.exam_date)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid exam_date format. Use YYYY-MM-DD.",
        ) from exc

    today = date.today()
    days_available = max(1, (exam_dt - today).days)

    topics_list = [t.strip() for t in payload.topics if t.strip()]
    if payload.document_id is not None:
        doc = (
            db.query(Document)
            .filter(Document.id == payload.document_id, Document.user_id == current_user.id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
        if not topics_list:
            chunks = (
                db.query(DocumentChunk)
                .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
                .order_by(DocumentChunk.chunk_index.asc())
                .limit(10)
                .all()
            )
            extracted: List[str] = []
            for ch in chunks:
                for line in ch.content.splitlines():
                    clean_line = line.strip(" -*#•\t")
                    if 4 <= len(clean_line) <= 80 and clean_line not in extracted:
                        extracted.append(clean_line)
                    if len(extracted) >= 8:
                        break
                if len(extracted) >= 8:
                    break
            topics_list = extracted or [f"{doc.original_filename} Overview"]

    if not topics_list:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one topic or upload/select a study document.",
        )

    # Check past quiz scores per topic to prioritize weak topics
    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).all()
    topic_scores = {}
    for a in attempts:
        topic_scores.setdefault(a.topic.lower(), []).append(a.score)

    scored_topics = []
    for clean_t in topics_list:
        past = topic_scores.get(clean_t.lower(), [])
        avg_s = sum(past) / len(past) if past else 65.0
        priority = "High" if avg_s < 65 or payload.difficulty == "Hard" else ("Medium" if avg_s < 80 else "Low")
        scored_topics.append((avg_s, priority, clean_t))

    # Weakest topics scheduled earliest
    scored_topics.sort(key=lambda x: x[0])

    subject = StudySubject(
        user_id=current_user.id,
        name=payload.subject_name.strip(),
        exam_date=payload.exam_date,
        target_hours=round(len(scored_topics) * payload.daily_minutes / 60.0, 1),
    )
    db.add(subject)
    db.flush()

    created_tasks: List[StudyTask] = []
    for idx, (_, priority, topic_name) in enumerate(scored_topics):
        day_offset = idx % days_available
        sched_date = (today + timedelta(days=day_offset)).isoformat()
        task = StudyTask(
            user_id=current_user.id,
            subject_id=subject.id,
            subject_name=subject.name,
            topic=topic_name,
            exam_date=payload.exam_date,
            scheduled_date=sched_date,
            priority=priority,
            difficulty=payload.difficulty,
            estimated_minutes=min(payload.daily_minutes, 90 if priority == "High" else 45),
            status="pending",
        )
        db.add(task)
        created_tasks.append(task)

    db.commit()
    for t in created_tasks:
        db.refresh(t)
    return created_tasks
