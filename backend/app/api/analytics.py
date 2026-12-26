from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.ml.analytics_engine import compute_user_analytics
from app.models.models import User

router = APIRouter(prefix="/analytics", tags=["Learning Analytics & ML"])


@router.get("/dashboard")
def get_analytics_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return real learning analytics and Scikit-learn ML insights for the current user."""
    return compute_user_analytics(db, current_user.id)


@router.get("/recommendations")
def get_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return personalized revision recommendations and weak topics."""
    data = compute_user_analytics(db, current_user.id)
    return {
        "weak_topics": data["weak_topics"],
        "recommendations": data["recommendations"],
        "ml_prediction": data["ml_prediction"],
    }
