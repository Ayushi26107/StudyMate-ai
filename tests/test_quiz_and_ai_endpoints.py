from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

from conftest import register_and_login


def test_llm_unconfigured_returns_503_and_mocked_flow_works(client):
    token = register_and_login(client, "ai_student@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Without API key, /chat returns honest 503
    res_503 = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "Explain recursion", "mode": "Simple Explanation", "language": "English"},
    )
    assert res_503.status_code == 503

    # With valid LLM response, chat + notes + quiz + flashcards work end-to-end
    with patch("app.api.chat.generate_chat_completion", new=AsyncMock(return_value="Recursion is a function calling itself.")):
        chat_ok = client.post(
            "/api/chat",
            headers=headers,
            json={"message": "Explain recursion", "mode": "Simple Explanation", "language": "English"},
        )
        assert chat_ok.status_code == 200
        assert "Recursion" in chat_ok.json()["assistant_message"]["content"]

    with patch("app.api.notes.generate_chat_completion", new=AsyncMock(return_value="# Recursion\n- Base case\n- Recursive step")):
        note_ok = client.post(
            "/api/notes/generate",
            headers=headers,
            json={"topic": "Recursion", "note_type": "Short Notes", "length": "Short", "language": "English"},
        )
        assert note_ok.status_code == 201
        note_id = note_ok.json()["id"]

        upd = client.put(f"/api/notes/{note_id}", headers=headers, json={"content": "# Updated Recursion Notes"})
        assert upd.status_code == 200
        assert "Updated" in upd.json()["content"]

    quiz_json = """[
      {"question_type": "mcq", "question_text": "What stops recursion?", "options": ["Base case", "Loop", "Pointer", "Array"], "correct_answer": "Base case", "explanation": "Base case terminates recursive calls.", "topic": "Recursion"},
      {"question_type": "true_false", "question_text": "Every recursive function needs a base case.", "options": ["True", "False"], "correct_answer": "True", "explanation": "Without a base case it causes stack overflow.", "topic": "Recursion"}
    ]"""
    with patch("app.api.quiz.generate_chat_completion", new=AsyncMock(return_value=quiz_json)):
        q_res = client.post(
            "/api/quiz/generate",
            headers=headers,
            json={"topic": "Recursion", "difficulty": "Easy", "question_count": 2},
        )
        assert q_res.status_code == 201
        quiz = q_res.json()
        assert len(quiz["questions"]) == 2

        sub_res = client.post(
            "/api/quiz/submit",
            headers=headers,
            json={
                "quiz_id": quiz["id"],
                "time_taken_seconds": 30,
                "answers": [
                    {"question_id": quiz["questions"][0]["id"], "user_answer": "Base case"},
                    {"question_id": quiz["questions"][1]["id"], "user_answer": "False"},
                ],
            },
        )
        assert sub_res.status_code == 201
        assert sub_res.json()["score"] == 50.0
        assert sub_res.json()["correct_count"] == 1


def test_gemini_503_retries_and_falls_back():
    import asyncio
    import httpx
    from app.services.llm_service import _call_gemini

    calls = []

    class FakeClient:
        async def post(self, url, params=None, json=None):
            calls.append(url)
            if "gemini-3.8-flash" in url:
                return httpx.Response(503, json={"error": {"message": "High demand"}})
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "Fallback worked!"}]}}]})

    with patch("app.services.llm_service.asyncio.sleep", new=AsyncMock()):
        res = asyncio.run(
            _call_gemini(
                FakeClient(),
                "https://generativelanguage.googleapis.com/v1beta",
                "gemini-3.8-flash",
                "fake-key",
                [{"role": "user", "content": "Hi"}],
                0.4,
                100,
            )
        )
    assert res == "Fallback worked!"
    assert any("gemini-flash-lite-latest" in u for u in calls)
