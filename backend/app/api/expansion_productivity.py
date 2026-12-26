from datetime import date, datetime, timedelta, timezone
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.expansion_models import (
    AIToolArtifact,
    Assignment,
    Bookmark,
    DailyGoal,
    ExamCountdown,
    NotificationState,
    StudySessionLog,
)
from app.models.models import (
    Document,
    Flashcard,
    Note,
    QuizAttempt,
    StudyTask,
    User,
)
from app.schemas.expansion import BookmarkCreate, BookmarkOut

router = APIRouter(prefix="/productivity", tags=["Productivity & Learning Dashboard"])


# --- Personal Bookmarks ---
@router.get("/bookmarks", response_model=List[BookmarkOut])
def list_bookmarks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Bookmark)
        .filter(Bookmark.user_id == current_user.id)
        .order_by(Bookmark.created_at.desc())
        .all()
    )


@router.post("/bookmarks", response_model=BookmarkOut, status_code=status.HTTP_201_CREATED)
def create_bookmark(
    payload: BookmarkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bm = Bookmark(
        user_id=current_user.id,
        title=payload.title.strip(),
        item_type=payload.item_type,
        ref_id=payload.ref_id,
        subject=payload.subject.strip() or "General",
        url_or_path=payload.url_or_path.strip(),
        note=payload.note.strip(),
    )
    db.add(bm)
    db.commit()
    db.refresh(bm)
    return bm


@router.delete("/bookmarks/{bookmark_id}", status_code=status.HTTP_200_OK)
def delete_bookmark(
    bookmark_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bm = db.query(Bookmark).filter(Bookmark.id == bookmark_id, Bookmark.user_id == current_user.id).first()
    if not bm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bookmark not found.")
    db.delete(bm)
    db.commit()
    return {"message": "Bookmark deleted."}


# --- Recently Studied Topics & Learning History ---
@router.get("/history")
def get_learning_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    events: List[dict] = []
    for q in db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).order_by(QuizAttempt.created_at.desc()).limit(15).all():
        events.append({"type": "quiz", "title": f"Quiz: {q.topic}", "detail": f"Score {round(q.score, 1)}%", "topic": q.topic, "timestamp": q.created_at.isoformat() if q.created_at else ""})
    for n in db.query(Note).filter(Note.user_id == current_user.id).order_by(Note.created_at.desc()).limit(15).all():
        events.append({"type": "note", "title": n.title, "detail": n.note_type, "topic": n.topic, "timestamp": n.created_at.isoformat() if n.created_at else ""})
    for s in db.query(StudySessionLog).filter(StudySessionLog.user_id == current_user.id).order_by(StudySessionLog.created_at.desc()).limit(15).all():
        events.append({"type": "study_session", "title": f"{s.subject}: {s.topic or 'Focus Session'}", "detail": f"{s.duration_minutes} min ({s.session_type})", "topic": s.topic or s.subject, "timestamp": s.created_at.isoformat() if s.created_at else ""})
    for a in db.query(AIToolArtifact).filter(AIToolArtifact.user_id == current_user.id).order_by(AIToolArtifact.created_at.desc()).limit(15).all():
        events.append({"type": "ai_tool", "title": a.title, "detail": a.tool_type.replace("_", " "), "topic": a.topic, "timestamp": a.created_at.isoformat() if a.created_at else ""})

    events.sort(key=lambda x: x["timestamp"], reverse=True)
    recent_topics: List[str] = []
    for ev in events:
        t = (ev.get("topic") or "").strip()
        if t and t not in recent_topics:
            recent_topics.append(t)
        if len(recent_topics) >= 10:
            break

    return {"recent_topics": recent_topics, "history": events[:30]}


# --- Notification Center ---
@router.get("/notifications")
def list_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    read_keys = {
        n.notif_key
        for n in db.query(NotificationState)
        .filter(NotificationState.user_id == current_user.id, NotificationState.is_read.is_(True))
        .all()
    }
    items: List[dict] = []

    for e in db.query(ExamCountdown).filter(ExamCountdown.user_id == current_user.id).all():
        try:
            days_left = (date.fromisoformat(e.exam_date) - today).days
        except ValueError:
            continue
        if 0 <= days_left <= 14:
            key = f"exam-{e.id}-{e.exam_date}"
            items.append(
                {
                    "key": key,
                    "category": "exam",
                    "title": f"Upcoming Exam: {e.exam_name}",
                    "message": f"{e.subject} exam in {days_left} day(s) ({e.exam_date}).",
                    "priority": "high" if days_left <= 3 else "medium",
                    "is_read": key in read_keys,
                }
            )

    for a in db.query(Assignment).filter(Assignment.user_id == current_user.id, Assignment.status != "completed").all():
        try:
            days_left = (date.fromisoformat(a.due_date) - today).days
        except ValueError:
            continue
        if days_left <= 7:
            key = f"assign-{a.id}-{a.due_date}"
            items.append(
                {
                    "key": key,
                    "category": "assignment",
                    "title": f"Assignment Due: {a.title}",
                    "message": "Overdue!" if days_left < 0 else f"Due in {days_left} day(s) ({a.due_date}).",
                    "priority": "high" if days_left <= 1 else "medium",
                    "is_read": key in read_keys,
                }
            )

    due_cards = (
        db.query(Flashcard)
        .filter(Flashcard.user_id == current_user.id, Flashcard.next_review_at <= datetime.now(timezone.utc))
        .count()
    )
    if due_cards > 0:
        key = f"flashcards-{today.isoformat()}"
        items.append(
            {
                "key": key,
                "category": "flashcards",
                "title": f"{due_cards} Flashcard(s) Due for Review",
                "message": "Keep your memory sharp with SM-2 spaced repetition.",
                "priority": "low",
                "is_read": key in read_keys,
            }
        )

    return {
        "unread_count": sum(1 for i in items if not i["is_read"]),
        "notifications": items,
    }


@router.post("/notifications/{notif_key}/read")
def mark_notification_read(
    notif_key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(NotificationState)
        .filter(NotificationState.user_id == current_user.id, NotificationState.notif_key == notif_key)
        .first()
    )
    if existing is None:
        db.add(NotificationState(user_id=current_user.id, notif_key=notif_key, is_read=True))
    else:
        existing.is_read = True
    db.commit()
    return {"message": "Notification marked as read."}


# --- Subject-wise Organization ---
@router.get("/subjects-overview")
def get_subjects_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    subjects: Dict[str, dict] = {}

    def bucket(name: str) -> dict:
        key = (name or "General").strip() or "General"
        return subjects.setdefault(key, {"subject": key, "notes": 0, "quizzes": 0, "assignments": 0, "bookmarks": 0, "study_minutes": 0})

    for n in db.query(Note).filter(Note.user_id == current_user.id).all():
        bucket(n.topic)["notes"] += 1
    for q in db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).all():
        bucket(q.topic)["quizzes"] += 1
    for a in db.query(Assignment).filter(Assignment.user_id == current_user.id).all():
        bucket(a.subject)["assignments"] += 1
    for b in db.query(Bookmark).filter(Bookmark.user_id == current_user.id).all():
        bucket(b.subject)["bookmarks"] += 1
    for s in db.query(StudySessionLog).filter(StudySessionLog.user_id == current_user.id).all():
        bucket(s.subject)["study_minutes"] += s.duration_minutes

    return {"subjects": sorted(subjects.values(), key=lambda x: x["notes"] + x["quizzes"] + x["assignments"] + x["bookmarks"], reverse=True)}


# --- Search Saved Study Materials ---
@router.get("/search")
def search_materials(
    q: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    term = q.strip().lower()
    results: List[dict] = []

    for n in db.query(Note).filter(Note.user_id == current_user.id).all():
        if term in n.title.lower() or term in n.topic.lower() or term in n.content.lower():
            results.append({"type": "note", "id": n.id, "title": n.title, "subtitle": n.topic, "path": "/notes"})
    for d in db.query(Document).filter(Document.user_id == current_user.id).all():
        if term in d.original_filename.lower():
            results.append({"type": "document", "id": d.id, "title": d.original_filename, "subtitle": f"{d.page_count} pages", "path": "/documents"})
    for b in db.query(Bookmark).filter(Bookmark.user_id == current_user.id).all():
        if term in b.title.lower() or term in b.subject.lower() or term in b.note.lower():
            results.append({"type": "bookmark", "id": b.id, "title": b.title, "subtitle": b.subject, "path": b.url_or_path or "/workspace"})
    for a in db.query(AIToolArtifact).filter(AIToolArtifact.user_id == current_user.id).all():
        if term in a.title.lower() or term in a.topic.lower() or term in a.content_text.lower():
            results.append({"type": "ai_tool", "id": a.id, "title": a.title, "subtitle": a.tool_type.replace("_", " "), "path": "/ai-tools"})
    for f in db.query(Flashcard).filter(Flashcard.user_id == current_user.id).all():
        if term in f.topic.lower() or term in f.front.lower() or term in f.back.lower():
            results.append({"type": "flashcard", "id": f.id, "title": f.front[:80], "subtitle": f.topic, "path": "/flashcards"})

    return {"query": q, "count": len(results), "results": results[:40]}


# --- Personal Learning Dashboard Widgets ---
@router.get("/dashboard-widgets")
def get_dashboard_widgets(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    days = [(today - timedelta(days=i)) for i in range(6, -1, -1)]
    weekly_map = {d.isoformat(): {"date": d.isoformat(), "day": d.strftime("%a"), "minutes": 0, "quizzes": 0} for d in days}

    sessions = db.query(StudySessionLog).filter(StudySessionLog.user_id == current_user.id).all()
    total_study_minutes = sum(s.duration_minutes for s in sessions)
    today_minutes = 0
    for s in sessions:
        if s.created_at:
            d_str = s.created_at.date().isoformat()
            if d_str in weekly_map:
                weekly_map[d_str]["minutes"] += s.duration_minutes
            if s.created_at.date() == today:
                today_minutes += s.duration_minutes

    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).all()
    today_quizzes = 0
    topic_scores: Dict[str, List[float]] = {}
    for a in attempts:
        topic_scores.setdefault(a.topic, []).append(a.score)
        if a.created_at:
            d_str = a.created_at.date().isoformat()
            if d_str in weekly_map:
                weekly_map[d_str]["quizzes"] += 1
            if a.created_at.date() == today:
                today_quizzes += 1

    tasks_done = db.query(StudyTask).filter(StudyTask.user_id == current_user.id, StudyTask.status == "completed").count()
    tasks_total = db.query(StudyTask).filter(StudyTask.user_id == current_user.id).count()
    assigns_done = db.query(Assignment).filter(Assignment.user_id == current_user.id, Assignment.status == "completed").count()
    assigns_total = db.query(Assignment).filter(Assignment.user_id == current_user.id).count()

    goal = db.query(DailyGoal).filter(DailyGoal.user_id == current_user.id, DailyGoal.goal_date == today.isoformat()).first()
    target_minutes = goal.target_minutes if goal else (current_user.daily_study_minutes or 90)
    target_quizzes = goal.target_quizzes if goal else 1

    upcoming_exams = []
    for e in db.query(ExamCountdown).filter(ExamCountdown.user_id == current_user.id).order_by(ExamCountdown.exam_date.asc()).limit(5).all():
        try:
            days_left = (date.fromisoformat(e.exam_date) - today).days
        except ValueError:
            continue
        if days_left >= 0:
            upcoming_exams.append({"id": e.id, "exam_name": e.exam_name, "subject": e.subject, "exam_date": e.exam_date, "days_left": days_left})

    weak_recs = []
    for t, sc in sorted(topic_scores.items(), key=lambda x: sum(x[1]) / len(x[1])):
        avg = round(sum(sc) / len(sc), 1)
        if avg < 75:
            weak_recs.append(f"Revise '{t}' (avg {avg}%) using AI Revision Assistant or Incorrect-Answer Review.")
        if len(weak_recs) >= 3:
            break
    if not weak_recs:
        weak_recs.append("All tracked quiz topics look strong! Try a Hard-difficulty quiz or generate a Mind Map to go deeper.")

    return {
        "total_study_minutes": total_study_minutes,
        "today_study_minutes": today_minutes,
        "target_study_minutes": target_minutes,
        "today_quizzes": today_quizzes,
        "target_quizzes": target_quizzes,
        "completed_tasks": tasks_done + assigns_done,
        "total_tasks": tasks_total + assigns_total,
        "avg_quiz_score": round(sum(a.score for a in attempts) / len(attempts), 1) if attempts else 0.0,
        "weekly_activity": list(weekly_map.values()),
        "upcoming_exams": upcoming_exams,
        "revision_recommendations": weak_recs,
    }
