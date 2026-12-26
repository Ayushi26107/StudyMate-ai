"""
Train and evaluate StudyMate AI's Student Learning Analytics ML models
for all academic levels (Std 1st to PhD) and all 10 subject domains.

Models:
1. RandomForestClassifier: Predicts topic mastery risk ('At Risk', 'Needs Revision', 'On Track')
2. GradientBoostingRegressor: Predicts expected next quiz score (0-100)
"""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = BASE_DIR / "datasets" / "student_performance.csv"
SAVED_MODELS_DIR = BASE_DIR / "saved_models"

EDUCATION_LEVEL_MAP = {
    "Std 1-5 (Primary)": 1,
    "Std 6-8 (Middle)": 2,
    "Std 9-10 (Secondary)": 3,
    "Std 11-12 (Higher Secondary)": 4,
    "Undergraduate": 5,
    "Postgraduate": 6,
    "PhD / Research": 7,
}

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


def generate_dataset(n_samples: int = 3000, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    education_level_code = rng.integers(1, 8, n_samples)  # 1 (Std 1-5) to 7 (PhD)
    subject_domain_code = rng.integers(1, 11, n_samples)  # 1 to 10 subject domains
    avg_quiz_score = np.clip(rng.normal(68, 18, n_samples), 10, 100)
    recent_score_trend = np.clip(rng.normal(1.5, 8.0, n_samples), -30, 30)
    score_consistency = np.clip(rng.normal(0.78, 0.16, n_samples), 0.1, 1.0)
    attempts_count = rng.integers(1, 20, n_samples)
    avg_time_per_question_sec = np.clip(
        rng.normal(32 + education_level_code * 2.5, 14, n_samples), 8, 140
    )
    expected_time = 25.0 + education_level_code * 3.0 + (subject_domain_code % 3) * 2.0
    time_efficiency_ratio = np.clip(expected_time / avg_time_per_question_sec, 0.25, 2.5)
    repeat_mistake_rate = np.clip(
        1.0 - (avg_quiz_score / 105.0) + rng.normal(0, 0.08, n_samples), 0.0, 1.0
    )
    task_completion_rate = np.clip(
        (avg_quiz_score / 110.0) + rng.normal(0.06, 0.14, n_samples), 0.0, 1.0
    )
    days_since_last_study = rng.integers(0, 21, n_samples)

    latent = (
        0.56 * avg_quiz_score
        + 0.40 * recent_score_trend
        + 6.0 * score_consistency
        + 2.5 * np.minimum(time_efficiency_ratio, 1.5)
        + 10.0 * task_completion_rate
        - 17.0 * repeat_mistake_rate
        - 0.65 * days_since_last_study
        + 0.35 * education_level_code
        + rng.normal(0, 3.6, n_samples)
    )

    labels = []
    for val, score in zip(latent, avg_quiz_score):
        if val < 41 or score < 50:
            labels.append("At Risk")
        elif val < 60 or score < 75:
            labels.append("Needs Revision")
        else:
            labels.append("On Track")

    next_score = np.clip(
        0.72 * avg_quiz_score
        + 0.34 * recent_score_trend
        + 4.5 * score_consistency
        + 7.5 * task_completion_rate
        - 9.5 * repeat_mistake_rate
        - 0.4 * days_since_last_study
        + 11.0
        + rng.normal(0, 3.4, n_samples),
        0,
        100,
    )

    return pd.DataFrame(
        {
            "avg_quiz_score": np.round(avg_quiz_score, 2),
            "recent_score_trend": np.round(recent_score_trend, 2),
            "score_consistency": np.round(score_consistency, 3),
            "attempts_count": attempts_count,
            "avg_time_per_question_sec": np.round(avg_time_per_question_sec, 2),
            "time_efficiency_ratio": np.round(time_efficiency_ratio, 3),
            "repeat_mistake_rate": np.round(repeat_mistake_rate, 3),
            "task_completion_rate": np.round(task_completion_rate, 3),
            "days_since_last_study": days_since_last_study,
            "education_level_code": education_level_code,
            "subject_domain_code": subject_domain_code,
            "mastery_status": labels,
            "next_quiz_score": np.round(next_score, 2),
        }
    )


def train_and_evaluate() -> dict:
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)

    df = generate_dataset()
    df.to_csv(DATASET_PATH, index=False)

    X = df[FEATURE_COLUMNS]
    y_cls = df["mastery_status"]
    y_reg = df["next_quiz_score"]

    X_train, X_test, y_cls_train, y_cls_test, y_reg_train, y_reg_test = train_test_split(
        X, y_cls, y_reg, test_size=0.2, random_state=42, stratify=y_cls
    )

    clf_pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", RandomForestClassifier(n_estimators=200, max_depth=10, random_state=42)),
        ]
    )
    clf_pipeline.fit(X_train, y_cls_train)
    y_cls_pred = clf_pipeline.predict(X_test)

    reg_pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("reg", GradientBoostingRegressor(n_estimators=150, max_depth=4, learning_rate=0.06, random_state=42)),
        ]
    )
    reg_pipeline.fit(X_train, y_reg_train)
    y_reg_pred = np.clip(reg_pipeline.predict(X_test), 0, 100)

    class_order = ["At Risk", "Needs Revision", "On Track"]
    cm = confusion_matrix(y_cls_test, y_cls_pred, labels=class_order).tolist()

    metrics = {
        "dataset_rows": len(df),
        "train_rows": len(X_train),
        "test_rows": len(X_test),
        "education_levels": list(EDUCATION_LEVEL_MAP.keys()),
        "features": FEATURE_COLUMNS,
        "classifier": {
            "algorithm": "RandomForestClassifier (n_estimators=200, max_depth=10)",
            "accuracy": round(float(accuracy_score(y_cls_test, y_cls_pred)), 4),
            "precision_macro": round(float(precision_score(y_cls_test, y_cls_pred, average="macro")), 4),
            "recall_macro": round(float(recall_score(y_cls_test, y_cls_pred, average="macro")), 4),
            "f1_macro": round(float(f1_score(y_cls_test, y_cls_pred, average="macro")), 4),
            "class_labels": class_order,
            "confusion_matrix": cm,
            "classification_report": classification_report(y_cls_test, y_cls_pred, output_dict=True),
        },
        "regressor": {
            "algorithm": "GradientBoostingRegressor (n_estimators=150, max_depth=4)",
            "r2_score": round(float(r2_score(y_reg_test, y_reg_pred)), 4),
            "mae": round(float(mean_absolute_error(y_reg_test, y_reg_pred)), 4),
        },
        "limitations": [
            "Trained on synthetic educational telemetry spanning Std 1st through PhD across 10 subject domains; real-world calibration improves as genuine quiz logs accumulate.",
            "Predictions from 1-2 quiz attempts carry Low confidence; 3-5 attempts carry Medium confidence; 6+ attempts carry High confidence.",
            "Does not account for external factors such as exam anxiety, sleep, or syllabus changes.",
        ],
    }

    joblib.dump(clf_pipeline, SAVED_MODELS_DIR / "mastery_classifier.joblib")
    joblib.dump(reg_pipeline, SAVED_MODELS_DIR / "score_regressor.joblib")
    (SAVED_MODELS_DIR / "evaluation_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    return metrics


if __name__ == "__main__":
    result = train_and_evaluate()
    print("Training complete!")
    print(f"Classifier Accuracy: {result['classifier']['accuracy']}")
    print(f"Classifier F1 Macro: {result['classifier']['f1_macro']}")
    print(f"Regressor R2: {result['regressor']['r2_score']}, MAE: {result['regressor']['mae']}")
