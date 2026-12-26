from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

from conftest import register_and_login


def test_ai_learning_tools_and_pdf_export(client):
    token_a = register_and_login(client, "exp_ai_a@example.com")
    token_b = register_and_login(client, "exp_ai_b@example.com")
    ha = {"Authorization": f"Bearer {token_a}"}
    hb = {"Authorization": f"Bearer {token_b}"}

    mindmap_json = '{"label": "Laplace Transform", "children": [{"label": "Properties", "children": [{"label": "Linearity"}]}]}'
    with patch("app.api.expansion_ai.generate_chat_completion", new=AsyncMock(return_value=mindmap_json)):
        mm = client.post("/api/ai-tools/mind-map", headers=ha, json={"topic": "Laplace Transform", "language": "English"})
        assert mm.status_code == 201
        mm_id = mm.json()["id"]
        assert mm.json()["content_json"]["label"] == "Laplace Transform"

    with patch("app.api.expansion_ai.generate_chat_completion", new=AsyncMock(return_value="## Q1\nWhat is RAG?")):
        for path in ("important-questions", "revision-assistant", "chapter-summary", "chapter-notes"):
            res = client.post(f"/api/ai-tools/{path}", headers=ha, json={"topic": "RAG Systems"})
            assert res.status_code == 201

    # Export artifact PDF
    pdf = client.get(f"/api/ai-tools/artifacts/{mm_id}/export-pdf", headers=ha)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF-")

    # User isolation
    assert client.delete(f"/api/ai-tools/artifacts/{mm_id}", headers=hb).status_code == 404
    assert len(client.get("/api/ai-tools/artifacts", headers=hb).json()) == 0

    # Export note PDF
    with patch("app.api.notes.generate_chat_completion", new=AsyncMock(return_value="# Trees\n- BST\n- AVL")):
        note = client.post("/api/notes/generate", headers=ha, json={"topic": "Trees", "note_type": "Short Notes"}).json()
    note_pdf = client.get(f"/api/ai-tools/notes/{note['id']}/export-pdf", headers=ha)
    assert note_pdf.status_code == 200
    assert note_pdf.content.startswith(b"%PDF-")


def test_study_hub_streak_calendar_and_mistakes(client):
    token = register_and_login(client, "exp_study@example.com")
    headers = {"Authorization": f"Bearer {token}"}
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    # Log study session (Pomodoro)
    sess = client.post("/api/study/sessions", headers=headers, json={"subject": "Math", "topic": "Calculus", "duration_minutes": 25})
    assert sess.status_code == 201

    # Goals
    g = client.put("/api/study/goals/today", headers=headers, json={"target_minutes": 60, "target_quizzes": 2, "target_flashcards": 15})
    assert g.status_code == 200
    assert g.json()["completed_minutes"] == 25

    # Assignment CRUD
    a = client.post("/api/study/assignments", headers=headers, json={"title": "HW 1", "subject": "Math", "due_date": tomorrow, "priority": "High"})
    assert a.status_code == 201
    aid = a.json()["id"]
    upd = client.patch(f"/api/study/assignments/{aid}", headers=headers, json={"status": "completed"})
    assert upd.status_code == 200
    assert upd.json()["status"] == "completed"

    # Exam Countdown
    ex = client.post("/api/study/exams", headers=headers, json={"exam_name": "Midterm", "subject": "Math", "exam_date": tomorrow, "target_score": 90})
    assert ex.status_code == 201
    assert client.get("/api/study/exams", headers=headers).json()[0]["days_left"] == 1

    # Calendar & Streak
    cal = client.get("/api/study/calendar", headers=headers)
    assert cal.status_code == 200
    assert len(cal.json()["days"]) == 7

    streak = client.get("/api/study/streak", headers=headers)
    assert streak.status_code == 200
    assert streak.json()["current_streak_days"] >= 1

    # Incorrect-answer revision
    quiz_json = """[{"question_type": "mcq", "question_text": "2+2?", "options": ["3", "4"], "correct_answer": "4", "explanation": "Basic", "topic": "Math"}]"""
    with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
        q = client.post("/api/quiz/generate", headers=headers, json={"topic": "Math", "question_count": 1}).json()
        sub = client.post(
            "/api/quiz/submit",
            headers=headers,
            json={"quiz_id": q["id"], "time_taken_seconds": 10, "answers": [{"question_id": q["questions"][0]["id"], "user_answer": "3"}]},
        ).json()

    mistakes = client.get("/api/study/quiz-mistakes", headers=headers).json()
    assert mistakes["total_mistakes"] == 1
    rev = client.post("/api/study/quiz-mistakes/review", headers=headers, json={"attempt_id": sub["id"], "question_index": 0, "topic": "Math"})
    assert rev.status_code == 200
    assert client.get("/api/study/quiz-mistakes", headers=headers).json()["unreviewed_count"] == 0


def test_productivity_search_notifications_and_dashboard_widgets(client):
    token = register_and_login(client, "exp_prod@example.com")
    headers = {"Authorization": f"Bearer {token}"}
    soon = (date.today() + timedelta(days=2)).isoformat()

    bm = client.post("/api/productivity/bookmarks", headers=headers, json={"title": "MIT OCW Calculus", "subject": "Math", "url_or_path": "https://ocw.mit.edu"})
    assert bm.status_code == 201
    client.post("/api/study/exams", headers=headers, json={"exam_name": "Calculus Final", "subject": "Math", "exam_date": soon})

    search = client.get("/api/productivity/search?q=Calculus", headers=headers).json()
    assert search["count"] >= 1

    notifs = client.get("/api/productivity/notifications", headers=headers).json()
    assert notifs["unread_count"] >= 1
    first_key = notifs["notifications"][0]["key"]
    assert client.post(f"/api/productivity/notifications/{first_key}/read", headers=headers).status_code == 200

    hist = client.get("/api/productivity/history", headers=headers)
    assert hist.status_code == 200

    subj = client.get("/api/productivity/subjects-overview", headers=headers)
    assert subj.status_code == 200

    widgets = client.get("/api/productivity/dashboard-widgets", headers=headers)
    assert widgets.status_code == 200
    assert len(widgets.json()["weekly_activity"]) == 7
    assert len(widgets.json()["upcoming_exams"]) == 1
