"""Category C: ML inference service loading the genuinely trained Joblib pipeline."""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Optional

import joblib
import pandas as pd

from backend.services.config import (
    LOW_LOCATION_SAMPLE_THRESHOLD,
    MODEL_BUNDLE_PATH,
)


class ModelNotTrainedError(FileNotFoundError):
    """Raised when no genuine trained model exists yet."""


def load_model_bundle(bundle_path: Optional[Path] = None) -> Dict[str, object]:
    target_path = bundle_path if bundle_path is not None else MODEL_BUNDLE_PATH
    if not target_path.exists():
        raise ModelNotTrainedError(
            "The machine learning model has not been trained yet. "
            "Place a genuine US real estate CSV in backend/data/raw/ and run "
            "'python -m backend.training.train' from the project root."
        )
    return joblib.load(target_path)


def _format_label(feat: str) -> str:
    labels = {
        "living_area_sqft": "Living Area (sq. ft.)",
        "lot_area_sqft": "Lot Area (sq. ft.)",
        "bedrooms": "Bedrooms",
        "bathrooms": "Bathrooms",
        "year_built": "Year Built",
        "state": "US State",
        "city": "City",
        "zip_code": "ZIP Code",
        "property_type": "Property Type",
    }
    return labels.get(feat, feat.replace("_", " ").title())


def run_prediction(
    payload: Dict[str, object],
    bundle_path: Optional[Path] = None,
) -> Dict[str, object]:
    """Validate input payload, check training coverage, and run trained model inference."""
    bundle = load_model_bundle(bundle_path)
    pipeline = bundle["pipeline"]
    numeric_features: List[str] = bundle["numeric_features"]
    categorical_features: List[str] = bundle["categorical_features"]
    all_features = numeric_features + categorical_features
    feature_ranges: Dict[str, Dict[str, float]] = bundle.get("feature_ranges", {})
    trained_states: List[str] = bundle.get("states", [])

    warnings: List[str] = []
    model_row: Dict[str, object] = {}

    state_val = str(payload.get("state", "")).strip().title()
    if not state_val:
        raise ValueError("A valid US state is required.")

    location_supported = state_val in trained_states
    if not location_supported:
        warnings.append(
            f"Unsupported location: '{state_val}' was NOT present in the model's training coverage "
            f"({bundle.get('geographic_coverage', '')}). Prediction is unreliable."
        )

    for col in numeric_features:
        raw = payload.get(col)
        if raw is None:
            # Use training median if optional numeric feature was omitted by caller
            if col in feature_ranges:
                val = float(feature_ranges[col]["median"])
                warnings.append(
                    f"'{_format_label(col)}' was omitted; substituted training median ({val:,.1f})."
                )
            else:
                raise ValueError(f"'{_format_label(col)}' is required by the trained model.")
        else:
            val = float(raw)
            if val < 0:
                raise ValueError(f"'{_format_label(col)}' cannot be negative.")
            bounds = feature_ranges.get(col)
            if bounds and (val < bounds["min"] or val > bounds["max"]):
                warnings.append(
                    f"{_format_label(col)} ({val:,.1f}) is outside observed training range "
                    f"({bounds['min']:,.1f} – {bounds['max']:,.1f})."
                )
        model_row[col] = val

    for col in categorical_features:
        if col == "state":
            model_row[col] = state_val
        else:
            raw = payload.get(col)
            model_row[col] = str(raw).strip().title() if raw else "Unknown"

    city_val = str(model_row.get("city", "")) if "city" in model_row else ""
    state_stats = bundle.get("state_stats", {}).get(state_val)
    state_count = int(state_stats["count"]) if state_stats else 0
    state_median = float(state_stats["median_price"]) if state_stats else None

    if location_supported and state_count < LOW_LOCATION_SAMPLE_THRESHOLD:
        warnings.append(
            f"Limited training data for {state_val} ({state_count} records). Estimate may have higher variance."
        )

    city_median: Optional[float] = None
    city_count = 0
    if "city" in categorical_features and city_val and city_val != "Unknown":
        c_stats = bundle.get("city_stats", {}).get(f"{state_val}||{city_val}")
        if c_stats:
            city_count = int(c_stats["count"])
            city_median = float(c_stats["median_price"])
            if city_count < LOW_LOCATION_SAMPLE_THRESHOLD:
                warnings.append(
                    f"Only {city_count} training records exist for {city_val}, {state_val}."
                )
        else:
            warnings.append(
                f"City '{city_val}' in {state_val} was not sufficiently represented in training data."
            )

    input_df = pd.DataFrame([model_row])[all_features]
    predicted_price = max(0.0, round(float(pipeline.predict(input_df)[0]), 2))

    # Local sensitivity explanation against training baseline
    baseline_row = bundle.get("baseline_row", model_row)
    base_df = pd.DataFrame([baseline_row])[all_features]
    base_pred = float(pipeline.predict(base_df)[0])
    local_factors = []
    for feat in all_features:
        pert = dict(baseline_row)
        pert[feat] = model_row[feat]
        pert_pred = float(pipeline.predict(pd.DataFrame([pert])[all_features])[0])
        delta = round(pert_pred - base_pred, 2)
        local_factors.append(
            {
                "feature": feat,
                "label": _format_label(feat),
                "input_value": model_row[feat],
                "delta_usd": delta,
            }
        )
    local_factors.sort(key=lambda x: abs(x["delta_usd"]), reverse=True)

    best_name = str(bundle["model_name"])
    return {
        "predicted_price_usd": predicted_price,
        "data_category": "machine_learning_prediction",
        "model_name": best_name,
        "model_metrics": bundle["metrics"][best_name],
        "all_model_metrics": bundle["metrics"],
        "data_source": bundle["source_name"],
        "date_range": bundle["date_range"],
        "geographic_coverage": bundle["geographic_coverage"],
        "location_supported": location_supported,
        "state_median_price": state_median,
        "state_sample_count": state_count,
        "city_median_price": city_median,
        "city_sample_count": city_count,
        "supported_features": all_features,
        "feature_importances": bundle.get("feature_importances", []),
        "local_factors": local_factors,
        "warnings": warnings,
        "limitations": (
            "This valuation is an analytical Machine Learning estimate derived from historical real estate data. "
            "It is NOT a certified appraisal, property tax assessment, or guaranteed selling price. "
            "Feature importance reflects statistical association, not causation."
        ),
    }
