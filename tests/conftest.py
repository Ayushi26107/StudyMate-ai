import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = "sqlite:///./test_studymate.db"
os.environ["UPLOAD_DIR"] = "./test_storage/uploads"
os.environ["VECTOR_DIR"] = "./test_storage/vectors"
os.environ["REPORT_DIR"] = "./test_storage/reports"
os.environ["LLM_API_KEY"] = ""
os.environ["RATE_LIMIT_REQUESTS_PER_MINUTE"] = "0"

from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    db_file = Path("test_studymate.db")
    if db_file.exists():
        db_file.unlink()


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def register_and_login(client: TestClient, email: str, password: str = "StrongPass123!", name: str = "Test Student") -> str:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "preferred_language": "English",
            "difficulty_level": "Intermediate",
        },
    )
    if res.status_code == 409:
        res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code in (200, 201)
    return res.json()["access_token"]
