from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.expansion_models import (
    Assignment,
    DailyGoal,
    ExamCountdown,
    MistakeReview,
    StudySessionLog,
)
from app.models.models import Flashcard, QuizAttempt, StudyTask, User
from app.schemas.expansion import (
    AssignmentCreate,
    AssignmentOut,
    AssignmentUpdate,
    DailyGoalUpdate,
    ExamCreate,
    ExamOut,
    MistakeReviewRequest,
    StudySessionCreate,
    StudySessionOut,
)

router = APIRouter(prefix="/study", tags=["Advanced Study Management"])


# --- Pomodoro / Focus Study Sessions ---
@router.post("/sessions", response_model=StudySessionOut, status_code=status.HTTP_201_CREATED)
def log_study_session(
    payload: StudySessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = StudySessionLog(
        user_id=current_user.id,
        subject=payload.subject.strip() or "General",
        topic=payload.topic.strip(),
        duration_minutes=payload.duration_minutes,
        session_type=payload.session_type,
        completed=payload.completed,
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return sess


@router.get("/sessions", response_model=List[StudySessionOut])
def list_study_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(StudySessionLog)
        .filter(StudySessionLog.user_id == current_user.id)
        .order_by(StudySessionLog.created_at.desc())
        .limit(50)
        .all()
    )


# --- Daily Study Goals ---
@router.get("/goals/today")
def get_today_goal(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_str = date.today().isoformat()
    goal = (
        db.query(DailyGoal)
        .filter(DailyGoal.user_id == current_user.id, DailyGoal.goal_date == today_str)
        .first()
    )
    target_minutes = goal.target_minutes if goal else (current_user.daily_study_minutes or 90)
    target_quizzes = goal.target_quizzes if goal else 1
    target_flashcards = goal.target_flashcards if goal else 10

    start_of_day = datetime.combine(date.today(), datetime.min.time(), tzinfo=timezone.utc)
    sessions_today = (
        db.query(StudySessionLog)
        .filter(StudySessionLog.user_id == current_user.id, StudySessionLog.created_at >= start_of_day)
        .all()
    )
    minutes_done = sum(s.duration_minutes for s in sessions_today)

    quizzes_done = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.created_at >= start_of_day)
        .count()
    )
    flashcards_done = (
        db.query(Flashcard)
        .filter(
            Flashcard.user_id == current_user.id,
            Flashcard.last_reviewed_at.isnot(None),
            Flashcard.last_reviewed_at >= start_of_day,
        )
        .count()
    )

    return {
        "goal_date": today_str,
        "target_minutes": target_minutes,
        "completed_minutes": minutes_done,
        "target_quizzes": target_quizzes,
        "completed_quizzes": quizzes_done,
        "target_flashcards": target_flashcards,
        "completed_flashcards": flashcards_done,
    }


@router.put("/goals/today")
def update_today_goal(
    payload: DailyGoalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_str = date.today().isoformat()
    goal = (
        db.query(DailyGoal)
        .filter(DailyGoal.user_id == current_user.id, DailyGoal.goal_date == today_str)
        .first()
    )
    if goal is None:
        goal = DailyGoal(
            user_id=current_user.id,
            goal_date=today_str,
            target_minutes=payload.target_minutes,
            target_quizzes=payload.target_quizzes,
            target_flashcards=payload.target_flashcards,
        )
        db.add(goal)
    else:
        goal.target_minutes = payload.target_minutes
        goal.target_quizzes = payload.target_quizzes
        goal.target_flashcards = payload.target_flashcards
    db.commit()
    return get_today_goal(db, current_user)


# --- Assignment Tracker ---
@router.get("/assignments", response_model=List[AssignmentOut])
def list_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Assignment)
        .filter(Assignment.user_id == current_user.id)
        .order_by(Assignment.due_date.asc(), Assignment.id.asc())
        .all()
    )


@router.post("/assignments", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(
    payload: AssignmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = Assignment(
        user_id=current_user.id,
        title=payload.title.strip(),
        subject=payload.subject.strip() or "General",
        description=payload.description.strip(),
        due_date=payload.due_date,
        priority=payload.priority,
        status="pending",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/assignments/{assignment_id}", response_model=AssignmentOut)
def update_assignment(
    assignment_id: int,
    payload: AssignmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(Assignment)
        .filter(Assignment.id == assignment_id, Assignment.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if payload.status in ("pending", "in_progress", "completed"):
        item.status = payload.status
        item.completed_at = datetime.now(timezone.utc) if payload.status == "completed" else None
    if payload.priority is not None:
        item.priority = payload.priority
    if payload.due_date is not None:
        item.due_date = payload.due_date
    if payload.title is not None:
        item.title = payload.title.strip()
    db.commit()
    db.refresh(item)
    return item


@router.delete("/assignments/{assignment_id}", status_code=status.HTTP_200_OK)
def delete_assignment(
    assignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(Assignment)
        .filter(Assignment.id == assignment_id, Assignment.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    db.delete(item)
    db.commit()
    return {"message": "Assignment deleted."}


# --- Exam Countdown ---
@router.get("/exams")
def list_exams(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exams = (
        db.query(ExamCountdown)
        .filter(ExamCountdown.user_id == current_user.id)
        .order_by(ExamCountdown.exam_date.asc())
        .all()
    )
    today = date.today()
    result = []
    for e in exams:
        try:
            days_left = (date.fromisoformat(e.exam_date) - today).days
        except ValueError:
            days_left = 0
        result.append(
            {
                "id": e.id,
                "exam_name": e.exam_name,
                "subject": e.subject,
                "exam_date": e.exam_date,
                "target_score": e.target_score,
                "notes": e.notes,
                "days_left": days_left,
            }
        )
    return result


@router.post("/exams", response_model=ExamOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = ExamCountdown(
        user_id=current_user.id,
        exam_name=payload.exam_name.strip(),
        subject=payload.subject.strip() or "General",
        exam_date=payload.exam_date,
        target_score=payload.target_score,
        notes=payload.notes.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/exams/{exam_id}", status_code=status.HTTP_200_OK)
def delete_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = (
        db.query(ExamCountdown)
        .filter(ExamCountdown.id == exam_id, ExamCountdown.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found.")
    db.delete(item)
    db.commit()
    return {"message": "Exam deleted."}


# --- Weekly Study Calendar ---
@router.get("/calendar")
def get_weekly_calendar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    days = [(today + timedelta(days=i)).isoformat() for i in range(7)]
    day_set = set(days)

    tasks = db.query(StudyTask).filter(StudyTask.user_id == current_user.id).all()
    assignments = db.query(Assignment).filter(Assignment.user_id == current_user.id).all()
    exams = db.query(ExamCountdown).filter(ExamCountdown.user_id == current_user.id).all()

    calendar: Dict[str, List[dict]] = {d: [] for d in days}
    for t in tasks:
        if t.scheduled_date in day_set:
            calendar[t.scheduled_date].append(
                {"type": "task", "id": t.id, "title": t.topic, "subject": t.subject_name, "status": t.status, "priority": t.priority}
            )
    for a in assignments:
        if a.due_date in day_set:
            calendar[a.due_date].append(
                {"type": "assignment", "id": a.id, "title": a.title, "subject": a.subject, "status": a.status, "priority": a.priority}
            )
    for e in exams:
        if e.exam_date in day_set:
            calendar[e.exam_date].append(
                {"type": "exam", "id": e.id, "title": e.exam_name, "subject": e.subject, "status": "upcoming", "priority": "High"}
            )

    return {"days": [{"date": d, "label": date.fromisoformat(d).strftime("%a %d %b"), "items": calendar[d]} for d in days]}


# --- Study Streak Tracker ---
@router.get("/streak")
def get_study_streak(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    active_dates = set()
    for s in db.query(StudySessionLog).filter(StudySessionLog.user_id == current_user.id).all():
        if s.created_at:
            active_dates.add(s.created_at.date())
    for q in db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).all():
        if q.created_at:
            active_dates.add(q.created_at.date())
    for t in db.query(StudyTask).filter(StudyTask.user_id == current_user.id, StudyTask.completed_at.isnot(None)).all():
        active_dates.add(t.completed_at.date())

    today = date.today()
    current_streak = 0
    cursor = today if today in active_dates else (today - timedelta(days=1))
    while cursor in active_dates:
        current_streak += 1
        cursor -= timedelta(days=1)

    sorted_dates = sorted(active_dates)
    longest_streak = 0
    run = 0
    prev: Optional[date] = None
    for d in sorted_dates:
        if prev is not None and (d - prev).days == 1:
            run += 1
        else:
            run = 1
        longest_streak = max(longest_streak, run)
        prev = d

    return {
        "current_streak_days": current_streak,
        "longest_streak_days": longest_streak,
        "total_active_days": len(active_dates),
        "studied_today": today in active_dates,
    }


# --- Incorrect-Answer Revision ---
@router.get("/quiz-mistakes")
def list_quiz_mistakes(
    topic: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.desc())
        .all()
    )
    reviewed_rows = db.query(MistakeReview).filter(MistakeReview.user_id == current_user.id).all()
    reviewed_keys = {(r.attempt_id, r.question_index) for r in reviewed_rows}

    mistakes = []
    for a in attempts:
        for idx, ans in enumerate(a.answers_json or []):
            if not isinstance(ans, dict) or ans.get("is_correct", True):
                continue
            q_topic = ans.get("topic") or a.topic
            if topic and topic.lower() not in q_topic.lower():
                continue
            mistakes.append(
                {
                    "attempt_id": a.id,
                    "question_index": idx,
                    "topic": q_topic,
                    "question_text": ans.get("question_text", ""),
                    "user_answer": ans.get("user_answer", ""),
                    "correct_answer": ans.get("correct_answer", ""),
                    "explanation": ans.get("explanation", ""),
                    "date": a.created_at.strftime("%Y-%m-%d") if a.created_at else "",
                    "reviewed": (a.id, idx) in reviewed_keys,
                }
            )
    return {
        "total_mistakes": len(mistakes),
        "unreviewed_count": sum(1 for m in mistakes if not m["reviewed"]),
        "mistakes": mistakes,
    }


@router.post("/quiz-mistakes/review")
def mark_mistake_reviewed(
    payload: MistakeReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(MistakeReview)
        .filter(
            MistakeReview.user_id == current_user.id,
            MistakeReview.attempt_id == payload.attempt_id,
            MistakeReview.question_index == payload.question_index,
        )
        .first()
    )
    if existing is None:
        row = MistakeReview(
            user_id=current_user.id,
            attempt_id=payload.attempt_id,
            question_index=payload.question_index,
            topic=payload.topic,
        )
        db.add(row)
        db.commit()
    return {"message": "Marked as reviewed.", "reviewed": True}
