"""
Reproducible PSO-XGBoost fraud-scoring training pipeline for CrossBorderPulse.
Uses public anonymized CSV datasets (e.g., PaySim or Credit Card Fraud CSV) — ZERO PII.

Usage:
    python ml/train_xgboost_pso.py --csv data/transactions.csv --target isFraud
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier


def evaluate_params(params, X_tr, y_tr, X_val, y_val, scale_pos_weight):
    model = XGBClassifier(
        n_estimators=int(round(params[0])),
        max_depth=int(round(params[1])),
        learning_rate=float(params[2]),
        subsample=float(params[3]),
        colsample_bytree=0.85,
        scale_pos_weight=scale_pos_weight,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_tr, y_tr)
    probs = model.predict_proba(X_val)[:, 1]
    return average_precision_score(y_val, probs), model


def pso_tune_xgb(X_tr, y_tr, X_val, y_val, n_particles=6, iterations=5):
    """Lightweight Particle Swarm Optimization over (n_estimators, max_depth, lr, subsample)."""
    rng = np.random.default_rng(42)
    bounds = np.array([[60, 260], [3, 8], [0.03, 0.25], [0.6, 1.0]], dtype=float)
    pos = rng.uniform(bounds[:, 0], bounds[:, 1], size=(n_particles, 4))
    vel = np.zeros_like(pos)

    pos_cnt = max(1, int(y_tr.sum()))
    neg_cnt = max(1, int((y_tr == 0).sum()))
    spw = neg_cnt / pos_cnt

    pbest_pos = pos.copy()
    pbest_score = np.full(n_particles, -1.0)
    gbest_pos, gbest_score, gbest_model = None, -1.0, None

    for step in range(iterations):
        for i in range(n_particles):
            score, model = evaluate_params(pos[i], X_tr, y_tr, X_val, y_val, spw)
            if score > pbest_score[i]:
                pbest_score[i] = score
                pbest_pos[i] = pos[i].copy()
            if score > gbest_score:
                gbest_score = score
                gbest_pos = pos[i].copy()
                gbest_model = model
        r1 = rng.random(pos.shape)
        r2 = rng.random(pos.shape)
        vel = 0.5 * vel + 1.4 * r1 * (pbest_pos - pos) + 1.4 * r2 * (gbest_pos - pos)
        pos = np.clip(pos + vel, bounds[:, 0], bounds[:, 1])
        print(f"[PSO iter {step + 1}/{iterations}] best PR-AUC = {gbest_score:.4f}")

    return gbest_model, gbest_pos.tolist(), float(gbest_score)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", required=True, help="Path to anonymized transaction CSV.")
    parser.add_argument("--target", default="isFraud", help="Binary fraud label column.")
    parser.add_argument("--out", default="artifacts/metrics.json", help="Metrics output JSON path.")
    args = parser.parse_args()

    df = pd.read_csv(args.csv)
    y = df[args.target].astype(int)
    X = df.drop(columns=[args.target]).select_dtypes(include=[np.number]).fillna(0)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
    X_tr, X_val, y_tr, y_val = train_test_split(X_train, y_train, test_size=0.2, stratify=y_train, random_state=42)

    model, best_params, val_pr_auc = pso_tune_xgb(X_tr, y_tr, X_val, y_val)
    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)

    metrics = {
        "best_params": {
            "n_estimators": int(round(best_params[0])),
            "max_depth": int(round(best_params[1])),
            "learning_rate": round(float(best_params[2]), 4),
            "subsample": round(float(best_params[3]), 3),
        },
        "val_pr_auc": round(val_pr_auc, 4),
        "test_roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
        "test_pr_auc": round(float(average_precision_score(y_test, probs)), 4),
        "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
