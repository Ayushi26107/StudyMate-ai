from conftest import register_and_login


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert "llm" in data


def test_register_login_profile_and_password_change(client):
    email = "auth_student@example.com"
    token = register_and_login(client, email, "Password123!", "Aarav Patel")
    headers = {"Authorization": f"Bearer {token}"}

    # Duplicate registration fails with 409
    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": email, "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Wrong password fails with 401
    bad_login = client.post("/api/auth/login", json={"email": email, "password": "WrongPassword"})
    assert bad_login.status_code == 401

    # Protected route without token fails with 401
    unauth = client.get("/api/auth/me")
    assert unauth.status_code == 401

    # Valid /me
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == email

    # Update profile
    upd = client.put(
        "/api/auth/me",
        headers=headers,
        json={"preferred_language": "Gujarati", "study_goal": "Ace AI Exam"},
    )
    assert upd.status_code == 200
    assert upd.json()["preferred_language"] == "Gujarati"
    assert upd.json()["study_goal"] == "Ace AI Exam"

    # Change password
    cp = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "Password123!", "new_password": "NewPassword456!"},
    )
    assert cp.status_code == 200

    relogin = client.post("/api/auth/login", json={"email": email, "password": "NewPassword456!"})
    assert relogin.status_code == 200
