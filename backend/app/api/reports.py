import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.database.session import get_db
from app.ml.analytics_engine import compute_user_analytics
from app.models.models import StudyReport, User

router = APIRouter(prefix="/reports", tags=["Study Reports & PDF Export"])


class ReportOut(BaseModel):
    id: int
    title: str
    summary_json: Dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


def _build_pdf_report(pdf_path: Path, user: User, analytics: Dict[str, Any], title: str) -> None:
    doc = SimpleDocTemplate(str(pdf_path), pagesize=A4, rightMargin=40, leftMargin=40, topMargin=40, bottomMargin=40)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "StudyMateTitle", parent=styles["Title"], fontSize=20, textColor=colors.HexColor("#312e81"), spaceAfter=12
    )
    h2_style = ParagraphStyle(
        "StudyMateH2", parent=styles["Heading2"], fontSize=13, textColor=colors.HexColor("#1e293b"), spaceBefore=14, spaceAfter=6
    )
    body_style = styles["BodyText"]

    story = [
        Paragraph(title, title_style),
        Paragraph(f"Student: {user.full_name} ({user.email})", body_style),
        Paragraph(f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", body_style),
        Spacer(1, 14),
        Paragraph("1. Learning Summary Statistics", h2_style),
    ]

    summary_rows = [
        ["Metric", "Value"],
        ["Total Quizzes Completed", str(analytics["total_quizzes"])],
        ["Average Quiz Score", f"{analytics['average_score']}%"],
        ["Overall Accuracy", f"{analytics['overall_accuracy']}%"],
        ["Uploaded Documents", str(analytics["documents_count"])],
        ["Saved Notes", str(analytics["notes_count"])],
        ["Flashcards Created", str(analytics["flashcards_count"])],
        ["Study Tasks Completed", f"{analytics['tasks_completed']} / {analytics['tasks_total']}"],
    ]
    tbl = Table(summary_rows, colWidths=[240, 240])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4f46e5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 12))

    story.append(Paragraph("2. Topic-Wise Performance", h2_style))
    topics = analytics.get("topic_performance", [])
    if topics:
        t_rows = [["Topic", "Attempts", "Avg Score", "Status"]]
        for tp in topics:
            t_rows.append([tp["topic"], str(tp["attempts"]), f"{tp['average_score']}%", tp["mastery_status"]])
        t_tbl = Table(t_rows, colWidths=[180, 80, 100, 120])
        t_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(t_tbl)
    else:
        story.append(Paragraph("No quiz attempts recorded yet.", body_style))

    story.append(Spacer(1, 12))
    story.append(Paragraph("3. Personalized Revision Recommendations", h2_style))
    for rec in analytics.get("recommendations", []):
        story.append(Paragraph(f"• {rec}", body_style))
        story.append(Spacer(1, 4))

    doc.build(story)


@router.post("/generate", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def generate_study_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate and persist a downloadable PDF study performance report."""
    settings = get_settings()
    settings.ensure_storage_dirs()

    analytics = compute_user_analytics(db, current_user.id)
    title = f"StudyMate AI Performance Report — {datetime.now(timezone.utc).strftime('%b %d, %Y')}"

    user_report_dir = Path(settings.REPORT_DIR) / f"user_{current_user.id}"
    user_report_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = user_report_dir / f"report_{uuid.uuid4().hex}.pdf"

    _build_pdf_report(pdf_path, current_user, analytics, title)

    report = StudyReport(
        user_id=current_user.id,
        title=title,
        summary_json=analytics,
        pdf_path=str(pdf_path),
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.get("", response_model=List[ReportOut])
def list_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(StudyReport)
        .filter(StudyReport.user_id == current_user.id)
        .order_by(StudyReport.created_at.desc())
        .all()
    )


@router.get("/{report_id}/download")
def download_report_pdf(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = (
        db.query(StudyReport)
        .filter(StudyReport.id == report_id, StudyReport.user_id == current_user.id)
        .first()
    )
    if not report or not os.path.exists(report.pdf_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report PDF not found.")
    return FileResponse(
        path=report.pdf_path,
        media_type="application/pdf",
        filename=f"StudyMate_Report_{report.id}.pdf",
    )
