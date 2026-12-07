"""Train and compare ML models on genuine US real estate data, then save to SQLite + Joblib."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from backend.services.config import (
    DEFAULT_MAX_TRAINING_ROWS,
    MODEL_BUNDLE_PATH,
    MODEL_COMPARISON_PATH,
    MODELS_DIR,
    RANDOM_SEED,
)
from backend.services.data_loader import load_genuine_dataset
from backend.services.database import save_dataframe_to_sqlite
from backend.training.evaluate import (
    aggregate_feature_importances,
    compute_regression_metrics,
)
from backend.training.preprocessing import (
    build_sklearn_preprocessor,
    clean_real_estate_data,
)


def _split_train_test(
    df: pd.DataFrame,
    features: List[str],
    has_valid_sold_date: bool,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.Series, pd.Series, str, str]:
    """Use chronological splitting when reliable dates exist; otherwise reproducible 80/20 split."""
    if has_valid_sold_date and "sold_date" in df.columns:
        dated_df = df.dropna(subset=["sold_date"]).sort_values("sold_date").reset_index(drop=True)
        if len(dated_df) >= 100:
            split_idx = int(len(dated_df) * 0.8)
            train_df = dated_df.iloc[:split_idx]
            test_df = dated_df.iloc[split_idx:]
            return (
                train_df[features],
                test_df[features],
                train_df["price"],
                test_df["price"],
                "Chronological Time-Based Split (80% earliest / 20% latest)",
                (
                    f"Trained on {train_df['sold_date'].min().strftime('%Y-%m-%d')} to "
                    f"{train_df['sold_date'].max().strftime('%Y-%m-%d')} and evaluated on "
                    f"{test_df['sold_date'].min().strftime('%Y-%m-%d')} to "
                    f"{test_df['sold_date'].max().strftime('%Y-%m-%d')}."
                ),
            )

    state_counts = df["state"].value_counts()
    can_stratify = (len(state_counts) > 1) and bool((state_counts >= 5).all())
    X_train, X_test, y_train, y_test = train_test_split(
        df[features],
        df["price"],
        test_size=0.2,
        random_state=RANDOM_SEED,
        stratify=df["state"] if can_stratify else None,
    )
    return (
        X_train,
        X_test,
        y_train,
        y_test,
        "Reproducible Random Holdout Split (80/20, random_state=42)",
        "Dataset lacks sufficient transaction dates for chronological splitting; used stratified 80/20 holdout.",
    )


def _compute_location_lookups(df: pd.DataFrame) -> Dict[str, object]:
    states = sorted(df["state"].dropna().unique().tolist())

    state_stats = {}
    for state, grp in df.groupby("state"):
        state_stats[str(state)] = {
            "count": int(len(grp)),
            "median_price": round(float(grp["price"].median()), 2),
            "mean_price": round(float(grp["price"].mean()), 2),
        }

    city_stats = {}
    if "city" in df.columns:
        for (state, city), grp in df.groupby(["state", "city"]):
            city_stats[f"{state}||{city}"] = {
                "count": int(len(grp)),
                "median_price": round(float(grp["price"].median()), 2),
                "mean_price": round(float(grp["price"].mean()), 2),
            }

    property_types = (
        sorted(df["property_type"].dropna().unique().tolist())
        if "property_type" in df.columns
        else []
    )

    return {
        "states": states,
        "state_stats": state_stats,
        "city_stats": city_stats,
        "property_types": property_types,
        "global_stats": {
            "count": int(len(df)),
            "median_price": round(float(df["price"].median()), 2),
            "mean_price": round(float(df["price"].mean()), 2),
        },
    }


def _compute_feature_ranges(
    X_train: pd.DataFrame, numeric_features: List[str]
) -> Dict[str, Dict[str, float]]:
    ranges = {}
    for col in numeric_features:
        s = X_train[col].dropna()
        if s.empty:
            continue
        ranges[col] = {
            "min": round(float(s.min()), 2),
            "max": round(float(s.max()), 2),
            "median": round(float(s.median()), 2),
        }
    return ranges


def train_and_persist(
    csv_path: Optional[Path] = None,
    max_rows: Optional[int] = DEFAULT_MAX_TRAINING_ROWS,
    db_path: Optional[Path] = None,
) -> Dict[str, object]:
    """
    Load genuine US real estate CSV, clean records, populate SQLite,
    train & compare Linear Regression, Random Forest, and HistGradientBoosting,
    and persist the winning model pipeline with Joblib.
    """
    load_result = load_genuine_dataset(csv_path=csv_path, max_rows=max_rows)
    prep_result = clean_real_estate_data(load_result, save_outputs=True)
    df = prep_result.cleaned_df

    numeric_features = prep_result.numeric_features
    categorical_features = prep_result.categorical_features
    all_features = numeric_features + categorical_features

    if len(df) < 50:
        raise ValueError(
            f"Not enough valid rows after cleaning ({len(df)} rows) to train ML models."
        )

    # Save cleaned historical records to SQLite (Category B)
    db_metadata = {
        "source_name": prep_result.source_name,
        "date_range": prep_result.date_range,
        "geographic_coverage": prep_result.geographic_coverage,
        "record_count": len(df),
        "numeric_features": numeric_features,
        "categorical_features": categorical_features,
    }
    if db_path is not None:
        save_dataframe_to_sqlite(df, db_metadata, db_path=db_path)
    else:
        save_dataframe_to_sqlite(df, db_metadata)

    X_train, X_test, y_train, y_test, split_method, split_note = _split_train_test(
        df=df,
        features=all_features,
        has_valid_sold_date=prep_result.has_valid_sold_date,
    )

    candidates = {
        "Linear Regression": LinearRegression(),
        "Random Forest Regressor": RandomForestRegressor(
            n_estimators=120,
            max_depth=18,
            min_samples_leaf=3,
            random_state=RANDOM_SEED,
            n_jobs=-1,
        ),
        "Gradient Boosting Regressor": HistGradientBoostingRegressor(
            max_iter=200,
            max_depth=10,
            learning_rate=0.08,
            random_state=RANDOM_SEED,
        ),
    }

    trained_pipelines: Dict[str, Pipeline] = {}
    metrics_by_model: Dict[str, Dict[str, float]] = {}

    for name, estimator in candidates.items():
        pipe = Pipeline(
            steps=[
                (
                    "preprocessor",
                    build_sklearn_preprocessor(numeric_features, categorical_features),
                ),
                ("regressor", estimator),
            ]
        )
        pipe.fit(X_train, y_train)
        preds = np.maximum(0.0, pipe.predict(X_test))
        trained_pipelines[name] = pipe
        metrics_by_model[name] = compute_regression_metrics(y_test.to_numpy(), preds)

    best_model_name = min(
        metrics_by_model.keys(),
        key=lambda m: (metrics_by_model[m]["rmse"], metrics_by_model[m]["mae"]),
    )
    best_pipeline = trained_pipelines[best_model_name]

    sample_n = min(400, len(X_test))
    feature_importances = aggregate_feature_importances(
        best_pipeline,
        numeric_features,
        categorical_features,
        X_sample=X_test.iloc[:sample_n],
        y_sample=y_test.iloc[:sample_n],
    )

    lookups = _compute_location_lookups(df)
    feature_ranges = _compute_feature_ranges(X_train, numeric_features)

    baseline_row: Dict[str, object] = {}
    for col in numeric_features:
        baseline_row[col] = feature_ranges[col]["median"]
    for col in categorical_features:
        mode_vals = X_train[col].dropna().mode()
        baseline_row[col] = str(mode_vals.iloc[0]) if not mode_vals.empty else "Unknown"

    comparison = {
        "source_name": prep_result.source_name,
        "date_range": prep_result.date_range,
        "geographic_coverage": prep_result.geographic_coverage,
        "train_size": int(len(X_train)),
        "test_size": int(len(X_test)),
        "split_method": split_method,
        "split_note": split_note,
        "features_used": all_features,
        "numeric_features": numeric_features,
        "categorical_features": categorical_features,
        "best_model": best_model_name,
        "models": metrics_by_model,
        "feature_importances": feature_importances,
    }

    bundle = {
        "pipeline": best_pipeline,
        "model_name": best_model_name,
        "source_name": prep_result.source_name,
        "date_range": prep_result.date_range,
        "geographic_coverage": prep_result.geographic_coverage,
        "numeric_features": numeric_features,
        "categorical_features": categorical_features,
        "feature_ranges": feature_ranges,
        "baseline_row": baseline_row,
        "feature_importances": feature_importances,
        "metrics": metrics_by_model,
        "train_size": int(len(X_train)),
        "test_size": int(len(X_test)),
        "split_method": split_method,
        "split_note": split_note,
        **lookups,
    }

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, MODEL_BUNDLE_PATH, compress=3)
    with open(MODEL_COMPARISON_PATH, "w", encoding="utf-8") as f:
        json.dump(comparison, f, indent=2)

    return comparison


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train US HomeValue AI ML models on genuine US real estate CSV data."
    )
    parser.add_argument("--csv", type=str, default=None, help="Path to genuine CSV dataset.")
    parser.add_argument(
        "--max-rows",
        type=int,
        default=DEFAULT_MAX_TRAINING_ROWS,
        help=f"Maximum rows to load (default: {DEFAULT_MAX_TRAINING_ROWS}).",
    )
    args = parser.parse_args()

    res = train_and_persist(
        csv_path=Path(args.csv) if args.csv else None,
        max_rows=args.max_rows,
    )
    print("\n=== Genuine Model Training Complete ===")
    print(f"Data Source : {res['source_name']}")
    print(f"Date Range  : {res['date_range']}")
    print(f"Coverage    : {res['geographic_coverage']}")
    print(f"Best Model  : {res['best_model']}")
    for name, m in res["models"].items():
        print(f"  - {name}: MAE=${m['mae']:,.2f} | RMSE=${m['rmse']:,.2f} | R^2={m['r2']:.4f}")


if __name__ == "__main__":
    main()
