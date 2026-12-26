import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sqlalchemy.orm import Session

from app.models.models import Document, Flashcard, Note, QuizAttempt, StudyTask, User

PROJECT_ROOT = Path(__file__).resolve().parents[3]
SAVED_MODELS_DIR = PROJECT_ROOT / "ml" / "saved_models"
CLASSIFIER_PATH = SAVED_MODELS_DIR / "mastery_classifier.joblib"
REGRESSOR_PATH = SAVED_MODELS_DIR / "score_regressor.joblib"
METRICS_PATH = SAVED_MODELS_DIR / "evaluation_metrics.json"

EDUCATION_LEVEL_MAP = {
    "Std 1-5 (Primary)": 1,
    "Std 6-8 (Middle)": 2,
    "Std 9-10 (Secondary)": 3,
    "Std 11-12 (Higher Secondary)": 4,
    "Undergraduate": 5,
    "Postgraduate": 6,
    "PhD / Research": 7,
}

CODE_TO_EDUCATION_LEVEL: Dict[int, str] = {v: k for k, v in EDUCATION_LEVEL_MAP.items()}

SUBJECT_DOMAIN_MAP: Dict[str, int] = {
    "Mathematics & Statistics": 1,
    "Physics & Astronomy": 2,
    "Chemistry & Materials": 3,
    "Biology & Medicine": 4,
    "Computer Science & AI": 5,
    "Engineering & Applied Tech": 6,
    "Commerce, Economics & Finance": 7,
    "Humanities, History & Law": 8,
    "Languages & Literature": 9,
    "General & Interdisciplinary Research": 10,
}

CODE_TO_SUBJECT_DOMAIN: Dict[int, str] = {v: k for k, v in SUBJECT_DOMAIN_MAP.items()}

SUBJECT_BASE_TIME_SEC: Dict[int, float] = {
    1: 18.0,
    2: 19.0,
    3: 15.0,
    4: 13.0,
    5: 17.0,
    6: 18.5,
    7: 14.5,
    8: 12.0,
    9: 11.0,
    10: 15.0,
}

SUBJECT_KEYWORDS: List[Tuple[int, Tuple[str, ...]]] = [
    (1, ("math", "algebra", "calculus", "geometry", "trigonometry", "statistic", "probab", "linear algebra", "number theory", "arithmetic", "matrix", "differential", "topology", "discrete", "mensuration", "quantitative", "aptitude", "reasoning")),
    (2, ("physics", "mechanics", "optics", "quantum", "relativity", "electromagnet", "astro", "kinematic", "nuclear", "wave", "acoustics", "cosmology", "magnetism", "gravitation")),
    (3, ("chem", "organic", "inorganic", "polymer", "stoichiometry", "molecule", "acid", "periodic", "biochem", "material", "electrochem", "metallurgy", "kinetics")),
    (4, ("bio", "anatomy", "physiology", "genetics", "cell", "botany", "zoology", "microbio", "medicine", "pharma", "neuro", "ecology", "immunology", "pathology", "nursing", "biotech", "life science", "environmental", "evs")),
    (5, ("computer", "programming", "python", "java", "c++", "javascript", "typescript", "react", "algorithm", "data structure", "dsa", "dbms", "oop", "machine learning", "deep learning", "nlp", "data science", "ai", "database", "sql", "operating system", "network", "software", "web", "cyber", "compiler", "cloud", "devops")),
    (6, ("engineer", "circuit", "thermodynamic", "fluid", "civil", "mechanical", "electrical", "electronic", "robotics", "control system", "signal", "vlsi", "cad", "mechatronics", "aerospace", "structural", "embedded", "iot", "power system")),
    (7, ("commerce", "econom", "finance", "account", "business", "marketing", "management", "tax", "audit", "banking", "microeconom", "macroeconom", "stock", "entrepreneur", "costing", "supply chain", "investing")),
    (8, ("history", "geography", "politic", "civics", "sociology", "psychology", "philosophy", "law", "legal", "constitution", "ethics", "public policy", "social science", "social studies", "sst", "anthropology", "criminology", "international relations")),
    (9, ("english", "hindi", "gujarati", "sanskrit", "marathi", "tamil", "bengali", "urdu", "french", "spanish", "german", "japanese", "chinese", "arabic", "grammar", "literature", "poetry", "essay", "reading", "writing", "linguistics", "language", "phonetics", "vocabulary")),
]

FEATURE_COLUMNS = [
    "avg_quiz_score",
    "recent_score_trend",
    "score_consistency",
    "attempts_count",
    "avg_time_per_question_sec",
    "time_efficiency_ratio",
    "repeat_mistake_rate",
    "task_completion_rate",
    "days_since_last_study",
    "education_level_code",
    "subject_domain_code",
]


def resolve_education_level(
    education_level: Optional[str],
    difficulty_level: Optional[str] = None,
) -> Tuple[str, int]:
    """Map any student academic level (Std 1st to PhD, Diploma, Competitive, Self-Learner) to canonical label and code (1-7)."""
    raw = (education_level or "").strip()
    if raw in EDUCATION_LEVEL_MAP:
        return raw, EDUCATION_LEVEL_MAP[raw]

    lowered = raw.lower()
    if lowered:
        if any(k in lowered for k in ("phd", "doctor", "postdoc", "research")):
            return CODE_TO_EDUCATION_LEVEL[7], 7
        if any(k in lowered for k in ("postgrad", "post-grad", "pg", "master", "msc", "mtech", "mba", "m.a", "m.s", "gate", "upsc", "gre", "gmat")):
            return CODE_TO_EDUCATION_LEVEL[6], 6
        if any(k in lowered for k in ("undergrad", "under-grad", "ug", "bachelor", "btech", "b.tech", "bsc", "b.sc", "bca", "bcom", "mbbs", "llb", "b.a", "college", "diploma", "polytechnic")):
            return CODE_TO_EDUCATION_LEVEL[5], 5
        if any(k in lowered for k in ("higher secondary", "senior secondary", "11-12", "hsc", "jee", "neet", "sat", "pre-university", "pu")):
            return CODE_TO_EDUCATION_LEVEL[4], 4
        if any(k in lowered for k in ("secondary", "high school", "9-10", "ssc", "matric")):
            return CODE_TO_EDUCATION_LEVEL[3], 3
        if any(k in lowered for k in ("middle", "6-8")):
            return CODE_TO_EDUCATION_LEVEL[2], 2
        if any(k in lowered for k in ("primary", "1-5", "elementary", "kindergarten", "kg", "nursery")):
            return CODE_TO_EDUCATION_LEVEL[1], 1

        match = re.search(r"\b(1[0-2]|[1-9])(?:st|nd|rd|th)?\b", lowered)
        if match:
            grade = int(match.group(1))
            if grade <= 5:
                return CODE_TO_EDUCATION_LEVEL[1], 1
            if grade <= 8:
                return CODE_TO_EDUCATION_LEVEL[2], 2
            if grade <= 10:
                return CODE_TO_EDUCATION_LEVEL[3], 3
            return CODE_TO_EDUCATION_LEVEL[4], 4

    diff = (difficulty_level or "").strip().lower()
    if diff == "beginner":
        return CODE_TO_EDUCATION_LEVEL[2], 2
    if diff == "advanced":
        return CODE_TO_EDUCATION_LEVEL[6], 6
    return CODE_TO_EDUCATION_LEVEL[5], 5


def resolve_subject_domain(topic: Optional[str]) -> Tuple[str, int]:
    """Map any subject or topic name to a canonical academic domain and numeric code (1-10)."""
    raw = (topic or "").strip()
    if raw in SUBJECT_DOMAIN_MAP:
        return raw, SUBJECT_DOMAIN_MAP[raw]
    lowered = raw.lower()
    for code, keywords in SUBJECT_KEYWORDS:
        if any(kw in lowered for kw in keywords):
            return CODE_TO_SUBJECT_DOMAIN[code], code
    return CODE_TO_SUBJECT_DOMAIN[10], 10


def _expected_time_sec(edu_code: int, subject_code: int) -> float:
    return SUBJECT_BASE_TIME_SEC.get(subject_code, 15.0) + edu_code * 6.5


def _predict_with_confidence(clf: Any, features_df: pd.DataFrame) -> Tuple[str, Optional[float], Dict[str, float]]:
    label = str(clf.predict(features_df)[0])
    probs_map: Dict[str, float] = {}
    confidence_pct: Optional[float] = None
    if hasattr(clf, "predict_proba"):
        proba = clf.predict_proba(features_df)[0]
        classes = [str(c) for c in clf.classes_]
        probs_map = {cls: round(float(p) * 100, 1) for cls, p in zip(classes, proba)}
        confidence_pct = probs_map.get(label)
    return label, confidence_pct, probs_map


def _load_models():
    clf = joblib.load(CLASSIFIER_PATH) if CLASSIFIER_PATH.exists() else None
    reg = joblib.load(REGRESSOR_PATH) if REGRESSOR_PATH.exists() else None
    metrics = (
        json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        if METRICS_PATH.exists()
        else None
    )
    return clf, reg, metrics


def compute_user_analytics(db: Session, user_id: int) -> Dict[str, Any]:
    """Compute real learning analytics and ML predictions for any student (Std 1st to PhD)."""
    user = db.query(User).filter(User.id == user_id).first()
    education_level, edu_code = resolve_education_level(
        getattr(user, "education_level", None),
        getattr(user, "difficulty_level", None),
    )

    attempts: List[QuizAttempt] = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.created_at.asc())
        .all()
    )
    tasks: List[StudyTask] = db.query(StudyTask).filter(StudyTask.user_id == user_id).all()
    docs_count = db.query(Document).filter(Document.user_id == user_id).count()
    notes_count = db.query(Note).filter(Note.user_id == user_id).count()
    flashcards_count = db.query(Flashcard).filter(Flashcard.user_id == user_id).count()

    completed_tasks = sum(1 for t in tasks if t.status == "completed")
    task_completion_rate = round(completed_tasks / len(tasks), 3) if tasks else 0.0

    if not attempts:
        _, _, model_metrics = _load_models()
        return {
            "has_sufficient_data": False,
            "education_level": education_level,
            "total_quizzes": 0,
            "average_score": 0.0,
            "overall_accuracy": 0.0,
            "documents_count": docs_count,
            "notes_count": notes_count,
            "flashcards_count": flashcards_count,
            "tasks_total": len(tasks),
            "tasks_completed": completed_tasks,
            "task_completion_rate": task_completion_rate,
            "score_trend": [],
            "topic_performance": [],
            "weak_topics": [],
            "strong_topics": [],
            "repeated_mistakes": [],
            "ml_prediction": {
                "available": False,
                "reason": "Complete at least 1 quiz to generate your personalized ML mastery & score prediction.",
            },
            "recommendations": [
                "Upload your study materials (PDF, DOCX, TXT, MD, or CSV) to build your personal knowledge base.",
                "Take your first AI-generated quiz to unlock instant ML performance predictions.",
            ],
            "model_info": _summarize_model_info(model_metrics),
        }

    avg_score = round(float(np.mean([a.score for a in attempts])), 2)
    overall_accuracy = round(float(np.mean([a.accuracy for a in attempts])), 2)

    score_trend = [
        {
            "attempt_id": a.id,
            "date": a.created_at.strftime("%Y-%m-%d") if a.created_at else "",
            "topic": a.topic,
            "score": round(a.score, 2),
            "accuracy": round(a.accuracy, 2),
        }
        for a in attempts
    ]

    topic_map: Dict[str, List[QuizAttempt]] = {}
    mistake_counts: Dict[str, int] = {}
    for a in attempts:
        topic_map.setdefault(a.topic, []).append(a)
        for ans in (a.answers_json or []):
            if isinstance(ans, dict) and not ans.get("is_correct", True):
                q_topic = ans.get("topic") or a.topic
                mistake_counts[q_topic] = mistake_counts.get(q_topic, 0) + 1

    clf, reg, model_metrics = _load_models()
    now = datetime.now(timezone.utc)

    topic_performance = []
    weak_topics = []
    strong_topics = []

    for topic, t_attempts in topic_map.items():
        scores = [t.score for t in t_attempts]
        t_avg = round(float(np.mean(scores)), 2)
        t_trend = round(float(scores[-1] - scores[0]), 2) if len(scores) >= 2 else 0.0
        t_consistency = round(float(np.clip(1.0 / (1.0 + np.std(scores) / 25.0), 0.15, 1.0)), 3)
        subj_label, subj_code = resolve_subject_domain(topic)
        exp_t = _expected_time_sec(edu_code, subj_code)
        total_q = sum(t.total_questions for t in t_attempts)
        total_time = sum(t.time_taken_seconds for t in t_attempts)
        avg_time_q = round(total_time / total_q, 2) if (total_q > 0 and total_time > 0) else exp_t
        wrong_total = sum(t.total_questions - t.correct_count for t in t_attempts)
        repeat_rate = round(wrong_total / total_q, 3) if total_q > 0 else 0.0
        time_eff = round(float(np.clip(exp_t / max(avg_time_q, 1.0), 0.25, 2.5)), 3)

        last_dt = t_attempts[-1].created_at
        if last_dt and last_dt.tzinfo is None:
            last_dt = last_dt.replace(tzinfo=timezone.utc)
        days_since = max(0, (now - last_dt).days) if last_dt else 0

        mastery_label = "Needs Revision"
        predicted_next = None
        topic_confidence_pct = None

        if clf is not None:
            features_df = pd.DataFrame(
                [
                    {
                        "avg_quiz_score": t_avg,
                        "recent_score_trend": t_trend,
                        "score_consistency": t_consistency,
                        "attempts_count": len(t_attempts),
                        "avg_time_per_question_sec": avg_time_q,
                        "time_efficiency_ratio": time_eff,
                        "repeat_mistake_rate": repeat_rate,
                        "task_completion_rate": task_completion_rate,
                        "days_since_last_study": days_since,
                        "education_level_code": edu_code,
                        "subject_domain_code": subj_code,
                    }
                ],
                columns=FEATURE_COLUMNS,
            )
            mastery_label, topic_confidence_pct, _ = _predict_with_confidence(clf, features_df)
            if reg is not None:
                predicted_next = round(float(np.clip(reg.predict(features_df)[0], 0, 100)), 2)

        entry = {
            "topic": topic,
            "subject_domain": subj_label,
            "attempts": len(t_attempts),
            "average_score": t_avg,
            "score_trend": t_trend,
            "mastery_status": mastery_label,
            "confidence_pct": topic_confidence_pct,
            "predicted_next_score": predicted_next,
            "mistakes_count": mistake_counts.get(topic, 0),
        }
        topic_performance.append(entry)

        if t_avg < 65 or mastery_label == "At Risk":
            weak_topics.append(entry)
        elif t_avg >= 75 and mastery_label == "On Track":
            strong_topics.append(entry)

    # Overall ML prediction (works immediately from 1+ quizzes with explicit confidence)
    if clf is not None and reg is not None:
        all_scores = [a.score for a in attempts]
        if len(all_scores) >= 2:
            X_idx = np.arange(len(all_scores)).reshape(-1, 1)
            lr = LinearRegression().fit(X_idx, all_scores)
            slope = round(float(lr.coef_[0]), 2)
        else:
            slope = 0.0

        domain_counts: Dict[int, int] = {}
        for a in attempts:
            _, s_code = resolve_subject_domain(a.topic)
            domain_counts[s_code] = domain_counts.get(s_code, 0) + 1
        dominant_subj_code = max(domain_counts, key=domain_counts.get)
        dominant_subj_label = CODE_TO_SUBJECT_DOMAIN[dominant_subj_code]
        exp_t_all = _expected_time_sec(edu_code, dominant_subj_code)

        total_q_all = sum(a.total_questions for a in attempts)
        total_time_all = sum(a.time_taken_seconds for a in attempts)
        avg_time_all = round(total_time_all / total_q_all, 2) if (total_q_all > 0 and total_time_all > 0) else exp_t_all
        wrong_all = sum(a.total_questions - a.correct_count for a in attempts)
        overall_consistency = round(float(np.clip(1.0 / (1.0 + np.std(all_scores) / 25.0), 0.15, 1.0)), 3)
        time_eff_all = round(float(np.clip(exp_t_all / max(avg_time_all, 1.0), 0.25, 2.5)), 3)

        last_dt = attempts[-1].created_at
        if last_dt and last_dt.tzinfo is None:
            last_dt = last_dt.replace(tzinfo=timezone.utc)
        days_since_all = max(0, (now - last_dt).days) if last_dt else 0

        overall_df = pd.DataFrame(
            [
                {
                    "avg_quiz_score": avg_score,
                    "recent_score_trend": float(all_scores[-1] - all_scores[0]),
                    "score_consistency": overall_consistency,
                    "attempts_count": len(attempts),
                    "avg_time_per_question_sec": avg_time_all,
                    "time_efficiency_ratio": time_eff_all,
                    "repeat_mistake_rate": round(wrong_all / total_q_all, 3) if total_q_all else 0.0,
                    "task_completion_rate": task_completion_rate,
                    "days_since_last_study": days_since_all,
                    "education_level_code": edu_code,
                    "subject_domain_code": dominant_subj_code,
                }
            ],
            columns=FEATURE_COLUMNS,
        )

        confidence = (
            "High" if len(attempts) >= 6 else ("Medium" if len(attempts) >= 3 else "Low (complete 3+ quizzes for higher accuracy)")
        )
        overall_label, confidence_pct, mastery_probs = _predict_with_confidence(clf, overall_df)

        ml_prediction = {
            "available": True,
            "confidence": confidence,
            "confidence_pct": confidence_pct,
            "mastery_probabilities": mastery_probs,
            "education_level": education_level,
            "dominant_subject_domain": dominant_subj_label,
            "overall_mastery_status": overall_label,
            "predicted_next_quiz_score": round(float(np.clip(reg.predict(overall_df)[0], 0, 100)), 2),
            "trend_slope_per_quiz": slope,
            "trend_direction": "improving" if slope > 0.5 else ("declining" if slope < -0.5 else "stable"),
        }
    else:
        ml_prediction = {
            "available": False,
            "reason": "ML model artifacts not found. Run ml/training/train_analytics_model.py.",
        }

    recommendations = _build_recommendations(weak_topics, task_completion_rate, ml_prediction)
    repeated_mistakes = [
        {"topic": t, "mistake_count": c}
        for t, c in sorted(mistake_counts.items(), key=lambda x: x[1], reverse=True)
        if c > 0
    ]

    return {
        "has_sufficient_data": len(attempts) >= 1,
        "education_level": education_level,
        "total_quizzes": len(attempts),
        "average_score": avg_score,
        "overall_accuracy": overall_accuracy,
        "documents_count": docs_count,
        "notes_count": notes_count,
        "flashcards_count": flashcards_count,
        "tasks_total": len(tasks),
        "tasks_completed": completed_tasks,
        "task_completion_rate": task_completion_rate,
        "score_trend": score_trend,
        "topic_performance": topic_performance,
        "weak_topics": weak_topics,
        "strong_topics": strong_topics,
        "repeated_mistakes": repeated_mistakes,
        "ml_prediction": ml_prediction,
        "recommendations": recommendations,
        "model_info": _summarize_model_info(model_metrics),
    }


def _build_recommendations(
    weak_topics: List[Dict[str, Any]],
    task_completion_rate: float,
    ml_prediction: Dict[str, Any],
) -> List[str]:
    recs: List[str] = []
    for wt in weak_topics[:3]:
        recs.append(
            f"Prioritize revision for '{wt['topic']}' (avg score {wt['average_score']}%, status: {wt['mastery_status']}). Generate revision notes and flashcards."
        )
    if task_completion_rate < 0.6:
        recs.append(
            "Your study task completion rate is below 60%. Break tasks into smaller 30-minute sessions in the Study Planner."
        )
    if ml_prediction.get("available") and ml_prediction.get("trend_direction") == "declining":
        recs.append(
            "Recent quiz scores show a downward trend. Review explanations for incorrect answers before starting new topics."
        )
    if not recs:
        recs.append(
            "Great consistency! Continue spaced-repetition flashcard reviews and attempt Hard-difficulty quizzes to stretch mastery."
        )
    return recs


def _summarize_model_info(metrics: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not metrics:
        return None
    return {
        "classifier_algorithm": metrics["classifier"]["algorithm"],
        "classifier_accuracy": metrics["classifier"]["accuracy"],
        "classifier_f1_macro": metrics["classifier"]["f1_macro"],
        "regressor_algorithm": metrics["regressor"]["algorithm"],
        "regressor_r2": metrics["regressor"]["r2_score"],
        "regressor_mae": metrics["regressor"]["mae"],
        "limitations": metrics.get("limitations", []),
    }
