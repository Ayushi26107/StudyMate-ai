from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import (
    analytics,
    auth,
    chat,
    documents,
    expansion_ai,
    expansion_productivity,
    expansion_study,
    flashcards,
    notes,
    planner,
    quiz,
    reports,
)
from app.core.config import get_settings
from app.core.logging_config import setup_logging
from app.core.rate_limit import RateLimitMiddleware
from app.database.session import init_db
from app.services.llm_service import get_llm_status

settings = get_settings()
setup_logging(debug=settings.DEBUG)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_storage_dirs()
    init_db()
    yield


app = FastAPI(
    title="StudyMate AI API",
    description="Intelligent Personal Learning Assistant — RAG, AI Tutor, Quiz, Notes, ML Analytics, Study Planner, Flashcards, and Reports.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)

app.include_router(auth.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(quiz.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(planner.router, prefix="/api")
app.include_router(flashcards.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(expansion_ai.router, prefix="/api")
app.include_router(expansion_study.router, prefix="/api")
app.include_router(expansion_productivity.router, prefix="/api")


@app.get("/health", tags=["System"])
@app.get("/api/health", tags=["System"])
def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "llm": get_llm_status(),
    }


FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="Not found")
        target = FRONTEND_DIST / full_path
        if full_path and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
