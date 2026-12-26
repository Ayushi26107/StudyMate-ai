from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

from conftest import register_and_login


def test_planner_flashcards_ml_analytics_and_pdf_reports(client):
    token = register_and_login(client, "analytics_student@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Initially 0 quizzes -> ML prediction honestly awaits first quiz
    dash0 = client.get("/api/analytics/dashboard", headers=headers)
    assert dash0.status_code == 200
    assert dash0.json()["ml_prediction"]["available"] is False

    # Update education level to Std 9-10 (Secondary) and verify ML predicts immediately after 1 quiz
    client.put("/api/auth/me", headers=headers, json={"education_level": "Std 9-10 (Secondary)"})

    # 2. Complete 3 quizzes to verify immediate + higher-confidence Scikit-learn ML predictions
    quiz_json = """[
      {"question_type": "mcq", "question_text": "2+2?", "options": ["3", "4"], "correct_answer": "4", "explanation": "Basic math", "topic": "Algebra"}
    ]"""
    with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
        q1 = client.post("/api/quiz/generate", headers=headers, json={"topic": "Algebra", "question_count": 1}).json()
        client.post(
            "/api/quiz/submit",
            headers=headers,
            json={"quiz_id": q1["id"], "time_taken_seconds": 15, "answers": [{"question_id": q1["questions"][0]["id"], "user_answer": "4"}]},
        )
        dash1 = client.get("/api/analytics/dashboard", headers=headers)
        assert dash1.status_code == 200
        assert dash1.json()["ml_prediction"]["available"] is True
        assert dash1.json()["ml_prediction"]["education_level"] == "Std 9-10 (Secondary)"

        for ans in ("4", "3"):
            q = client.post("/api/quiz/generate", headers=headers, json={"topic": "Algebra", "question_count": 1}).json()
            client.post(
                "/api/quiz/submit",
                headers=headers,
                json={"quiz_id": q["id"], "time_taken_seconds": 15, "answers": [{"question_id": q["questions"][0]["id"], "user_answer": ans}]},
            )

    dash3 = client.get("/api/analytics/dashboard", headers=headers)
    assert dash3.status_code == 200
    d3 = dash3.json()
    assert d3["total_quizzes"] == 3
    assert d3["ml_prediction"]["available"] is True
    assert d3["ml_prediction"]["overall_mastery_status"] in ("At Risk", "Needs Revision", "On Track")

    # 3. Study Planner
    exam_dt = (date.today() + timedelta(days=5)).isoformat()
    plan_res = client.post(
        "/api/planner/generate",
        headers=headers,
        json={"subject_name": "Math", "topics": ["Algebra", "Calculus"], "exam_date": exam_dt, "daily_minutes": 60, "difficulty": "Medium"},
    )
    assert plan_res.status_code == 201
    tasks = plan_res.json()
    assert len(tasks) == 2

    upd = client.patch(f"/api/planner/tasks/{tasks[0]['id']}", headers=headers, json={"status": "completed"})
    assert upd.status_code == 200
    assert upd.json()["status"] == "completed"

    # 4. Flashcards + SM-2 review
    fc_json = """[{"front": "What is a derivative?", "back": "Instantaneous rate of change."}]"""
    with patch("app.api.flashcards.generate_chat_completion", new=AsyncMock(return_value=fc_json)):
        fc_res = client.post("/api/flashcards/generate", headers=headers, json={"topic": "Calculus", "count": 1})
        assert fc_res.status_code == 201
        card_id = fc_res.json()[0]["id"]

    rev = client.post(f"/api/flashcards/{card_id}/review", headers=headers, json={"quality": 5, "mark_status": "learned"})
    assert rev.status_code == 200
    assert rev.json()["status"] == "learned"
    assert rev.json()["interval_days"] >= 1

    # 5. Study Report & PDF Download
    rep = client.post("/api/reports/generate", headers=headers)
    assert rep.status_code == 201
    rep_id = rep.json()["id"]

    pdf_res = client.get(f"/api/reports/{rep_id}/download", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")


def test_ml_predictions_for_all_levels_std_1_to_phd(client):
    levels = [
        "Std 1-5 (Primary)",
        "Std 6-8 (Middle)",
        "Std 9-10 (Secondary)",
        "Std 11-12 (Higher Secondary)",
        "Undergraduate",
        "Postgraduate",
        "PhD / Research",
        "Std 1",
        "PhD",
    ]
    token = register_and_login(client, "all_levels_student@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    quiz_json = """[
      {"question_type": "mcq", "question_text": "1+1?", "options": ["1", "2"], "correct_answer": "2", "explanation": "Math", "topic": "Core"}
    ]"""
    with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
        for ans in ("2", "2", "2"):
            q = client.post("/api/quiz/generate", headers=headers, json={"topic": "Core", "question_count": 1}).json()
            client.post(
                "/api/quiz/submit",
                headers=headers,
                json={"quiz_id": q["id"], "time_taken_seconds": 12, "answers": [{"question_id": q["questions"][0]["id"], "user_answer": ans}]},
            )

    for level in levels:
        upd = client.put("/api/auth/me", headers=headers, json={"education_level": level})
        assert upd.status_code == 200
        dash = client.get("/api/analytics/dashboard", headers=headers)
        assert dash.status_code == 200
        pred = dash.json()["ml_prediction"]
        assert pred["available"] is True
        assert pred["overall_mastery_status"] in ("At Risk", "Needs Revision", "On Track")
        assert 0 <= pred["predicted_next_quiz_score"] <= 100


def test_ml_predictions_across_all_subject_domains(client):
    subjects = [
        ("Algebra", "Mathematics & Statistics"),
        ("Quantum Physics", "Physics & Astronomy"),
        ("Organic Chemistry", "Chemistry & Materials"),
        ("Human Biology", "Biology & Medicine"),
        ("Python Algorithms", "Computer Science & AI"),
        ("Thermodynamics Engineering", "Engineering & Applied Tech"),
        ("Macroeconomics", "Commerce, Economics & Finance"),
        ("Constitutional Law", "Humanities, History & Law"),
        ("English Literature", "Languages & Literature"),
        ("Research Methodology", "General & Interdisciplinary Research"),
    ]
    token = register_and_login(client, "all_subjects_student@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    for topic, expected_domain in subjects:
        quiz_json = f"""[
          {{"question_type": "mcq", "question_text": "Q1", "options": ["A", "B"], "correct_answer": "A", "explanation": "Exp", "topic": "{topic}"}}
        ]"""
        with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
            q = client.post("/api/quiz/generate", headers=headers, json={"topic": topic, "question_count": 1}).json()
            client.post(
                "/api/quiz/submit",
                headers=headers,
                json={"quiz_id": q["id"], "time_taken_seconds": 20, "answers": [{"question_id": q["questions"][0]["id"], "user_answer": "A"}]},
            )

    dash = client.get("/api/analytics/dashboard", headers=headers)
    assert dash.status_code == 200
    body = dash.json()
    pred = body["ml_prediction"]
    assert pred["available"] is True
    assert pred["confidence_pct"] is not None
    assert sum(pred["mastery_probabilities"].values()) > 95.0

    domain_map = {tp["topic"]: tp["subject_domain"] for tp in body["topic_performance"]}
    for topic, expected_domain in subjects:
        assert domain_map[topic] == expected_domain


def test_file_upload_md_csv_and_planner_from_document(client):
    token = register_and_login(client, "upload_all_features@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    md_res = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("syllabus.md", b"# Trees\nBinary Search Trees\nDynamic Programming\nGraph Traversal", "text/markdown")},
    )
    assert md_res.status_code == 201
    doc_id = md_res.json()["id"]

    csv_res = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("formulas.csv", b"topic,formula\nPhysics,F=ma\nMath,a^2+b^2=c^2", "text/csv")},
    )
    assert csv_res.status_code == 201

    exam_dt = (date.today() + timedelta(days=4)).isoformat()
    plan_res = client.post(
        "/api/planner/generate",
        headers=headers,
        json={"subject_name": "DSA", "topics": [], "document_id": doc_id, "exam_date": exam_dt, "daily_minutes": 60, "difficulty": "Medium"},
    )
    assert plan_res.status_code == 201
    tasks = plan_res.json()
    assert len(tasks) >= 3


def test_universal_student_model_from_first_quiz_and_custom_levels(client):
    token = register_and_login(client, "universal_student@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Submit just 1 untimed quiz -> model should still predict cleanly
    quiz_json = """[
      {"question_type": "mcq", "question_text": "Capital of India?", "options": ["Mumbai", "New Delhi"], "correct_answer": "New Delhi", "explanation": "Geo", "topic": "Geography"}
    ]"""
    with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
        q = client.post("/api/quiz/generate", headers=headers, json={"topic": "Geography", "question_count": 1}).json()
        client.post(
            "/api/quiz/submit",
            headers=headers,
            json={"quiz_id": q["id"], "time_taken_seconds": 0, "answers": [{"question_id": q["questions"][0]["id"], "user_answer": "New Delhi"}]},
        )

    for custom_level, expected_canonical in [
        ("Std 1", "Std 1-5 (Primary)"),
        ("Class 8", "Std 6-8 (Middle)"),
        ("12th", "Std 11-12 (Higher Secondary)"),
        ("B.Tech", "Undergraduate"),
        ("GATE", "Postgraduate"),
        ("PhD", "PhD / Research"),
    ]:
        upd = client.put("/api/auth/me", headers=headers, json={"education_level": custom_level})
        assert upd.status_code == 200
        dash = client.get("/api/analytics/dashboard", headers=headers)
        assert dash.status_code == 200
        pred = dash.json()["ml_prediction"]
        assert pred["available"] is True
        assert pred["education_level"] == expected_canonical
        assert pred["overall_mastery_status"] in ("At Risk", "Needs Revision", "On Track")
        assert 0 <= pred["predicted_next_quiz_score"] <= 100
