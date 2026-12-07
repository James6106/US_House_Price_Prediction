"""Regression evaluation metrics and feature importance aggregation."""

from __future__ import annotations

from typing import Dict, List

import numpy as np
from sklearn.inspection import permutation_importance
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.pipeline import Pipeline


def compute_regression_metrics(
    y_true: np.ndarray, y_pred: np.ndarray
) -> Dict[str, float]:
    """Compute MAE, RMSE, and R^2 on held-out test predictions."""
    return {
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 2),
        "rmse": round(float(root_mean_squared_error(y_true, y_pred)), 2),
        "r2": round(float(r2_score(y_true, y_pred)), 4),
    }


def aggregate_feature_importances(
    pipeline: Pipeline,
    numeric_features: List[str],
    categorical_features: List[str],
    X_sample=None,
    y_sample=None,
) -> List[Dict[str, float]]:
    """
    Extract normalized feature importances mapped back to original human-readable
    property attributes. Falls back to permutation importance if the estimator
    (e.g., HistGradientBoostingRegressor) does not expose feature_importances_.
    """
    preprocessor = pipeline.named_steps["preprocessor"]
    regressor = pipeline.named_steps["regressor"]
    all_original = numeric_features + categorical_features

    if hasattr(regressor, "feature_importances_"):
        raw_weights = np.asarray(regressor.feature_importances_, dtype=float)
    elif hasattr(regressor, "coef_"):
        raw_weights = np.abs(np.asarray(regressor.coef_, dtype=float).ravel())
    elif X_sample is not None and y_sample is not None:
        perm = permutation_importance(
            pipeline,
            X_sample,
            y_sample,
            n_repeats=5,
            random_state=42,
            n_jobs=-1,
        )
        imp = np.maximum(0.0, perm.importances_mean)
        total = float(imp.sum())
        if total <= 0:
            return []
        results = [
            {"feature": feat, "importance": round(float(val) / total, 4)}
            for feat, val in zip(all_original, imp)
            if val > 0
        ]
        results.sort(key=lambda item: item["importance"], reverse=True)
        return results
    else:
        return []

    try:
        transformed_names = list(preprocessor.get_feature_names_out())
    except Exception:
        return []

    if len(transformed_names) != len(raw_weights):
        return []

    grouped: Dict[str, float] = {feat: 0.0 for feat in all_original}
    for trans_name, weight in zip(transformed_names, raw_weights):
        clean_name = trans_name.split("__", 1)[-1]
        for orig in sorted(all_original, key=len, reverse=True):
            if clean_name == orig or clean_name.startswith(f"{orig}_"):
                grouped[orig] += float(weight)
                break

    total_weight = sum(grouped.values())
    if total_weight <= 0:
        return []

    results = [
        {"feature": feat, "importance": round(val / total_weight, 4)}
        for feat, val in grouped.items()
        if val > 0
    ]
    results.sort(key=lambda item: item["importance"], reverse=True)
    return results
