"""Leak-free data cleaning and Scikit-learn preprocessing pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List
import json

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from backend.services.config import (
    CANDIDATE_CATEGORICAL_FEATURES,
    CANDIDATE_NUMERIC_FEATURES,
    DATA_PROCESSED_DIR,
    MAX_BATHROOMS,
    MAX_BEDROOMS,
    MAX_LIVING_AREA_SQFT,
    MAX_LOT_AREA_SQFT,
    MAX_VALID_PRICE,
    MAX_YEAR_BUILT,
    MIN_BATHROOMS,
    MIN_BEDROOMS,
    MIN_LIVING_AREA_SQFT,
    MIN_LOT_AREA_SQFT,
    MIN_VALID_PRICE,
    MIN_YEAR_BUILT,
    PREPROCESSING_REPORT_PATH,
    PROCESSED_CSV_PATH,
)
from backend.services.data_loader import DatasetLoadResult


@dataclass
class PreprocessingResult:
    """Cleaned DataFrame plus verified dataset metadata."""

    cleaned_df: pd.DataFrame
    numeric_features: List[str]
    categorical_features: List[str]
    has_valid_sold_date: bool
    source_name: str
    date_range: str
    geographic_coverage: str
    report: Dict[str, object] = field(default_factory=dict)


def _clean_numeric_series(series: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce").astype(float)
    cleaned = (
        series.astype(str)
        .str.replace(r"[$,\s]", "", regex=True)
        .replace({"": np.nan, "nan": np.nan, "None": np.nan, "null": np.nan})
    )
    return pd.to_numeric(cleaned, errors="coerce").astype(float)


def _clean_zip_series(series: pd.Series) -> pd.Series:
    def _fmt(val: object) -> object:
        if pd.isna(val):
            return np.nan
        s = str(val).strip()
        if not s or s.lower() in {"nan", "none", "null"}:
            return np.nan
        if s.endswith(".0"):
            s = s[:-2]
        digits = "".join(ch for ch in s if ch.isdigit())
        return digits[:5].zfill(5) if digits else np.nan

    return series.apply(_fmt)


def _clean_text_series(series: pd.Series) -> pd.Series:
    def _fmt(val: object) -> object:
        if pd.isna(val):
            return np.nan
        s = " ".join(str(val).strip().split())
        if not s or s.lower() in {"nan", "none", "null", "na"}:
            return np.nan
        return s.title()

    return series.apply(_fmt)


def clean_real_estate_data(
    load_result: DatasetLoadResult,
    save_outputs: bool = True,
) -> PreprocessingResult:
    """
    Clean genuine US real estate records without data leakage and without
    deleting legitimate expensive properties solely because of high prices.
    """
    df = load_result.df.copy()
    initial_rows = len(df)
    steps_log: List[Dict[str, object]] = []

    df = df.drop_duplicates().reset_index(drop=True)
    steps_log.append(
        {
            "step": "Remove exact duplicates",
            "rows_removed": initial_rows - len(df),
            "rows_remaining": len(df),
        }
    )

    df["price"] = _clean_numeric_series(df["price"])
    for col in CANDIDATE_NUMERIC_FEATURES:
        if col in df.columns:
            df[col] = _clean_numeric_series(df[col])

    df["state"] = _clean_text_series(df["state"])
    if "city" in df.columns:
        df["city"] = _clean_text_series(df["city"])
    if "property_type" in df.columns:
        df["property_type"] = _clean_text_series(df["property_type"])
    if "zip_code" in df.columns:
        df["zip_code"] = _clean_zip_series(df["zip_code"])
    if "status" in df.columns:
        df["status"] = _clean_text_series(df["status"])

    before = len(df)
    df = df.dropna(subset=["price", "state"]).reset_index(drop=True)
    steps_log.append(
        {
            "step": "Drop records missing price or state",
            "rows_removed": before - len(df),
            "rows_remaining": len(df),
        }
    )

    before = len(df)
    df = df[
        (df["price"] >= MIN_VALID_PRICE) & (df["price"] <= MAX_VALID_PRICE)
    ].reset_index(drop=True)
    steps_log.append(
        {
            "step": f"Filter invalid prices (< ${MIN_VALID_PRICE:,.0f} or > ${MAX_VALID_PRICE:,.0f})",
            "rows_removed": before - len(df),
            "rows_remaining": len(df),
        }
    )

    bounds_checks = [
        ("bedrooms", MIN_BEDROOMS, MAX_BEDROOMS),
        ("bathrooms", MIN_BATHROOMS, MAX_BATHROOMS),
        ("living_area_sqft", MIN_LIVING_AREA_SQFT, MAX_LIVING_AREA_SQFT),
        ("lot_area_sqft", MIN_LOT_AREA_SQFT, MAX_LOT_AREA_SQFT),
        ("year_built", MIN_YEAR_BUILT, MAX_YEAR_BUILT),
    ]
    for col, low, high in bounds_checks:
        if col in df.columns:
            before = len(df)
            valid = df[col].isna() | ((df[col] >= low) & (df[col] <= high))
            df = df[valid].reset_index(drop=True)
            steps_log.append(
                {
                    "step": f"Validate {col} ({low} to {high}, preserving NaN for pipeline imputation)",
                    "rows_removed": before - len(df),
                    "rows_remaining": len(df),
                }
            )

    has_valid_sold_date = False
    date_range = "Dates not available in dataset"
    if "sold_date" in df.columns:
        df["sold_date"] = pd.to_datetime(df["sold_date"], errors="coerce")
        valid_dates = df["sold_date"].dropna()
        if not valid_dates.empty:
            date_range = (
                f"{valid_dates.min().strftime('%Y-%m-%d')} to "
                f"{valid_dates.max().strftime('%Y-%m-%d')}"
            )
            valid_ratio = float(df["sold_date"].notna().mean()) if len(df) > 0 else 0.0
            if valid_ratio >= 0.70 and int(valid_dates.nunique()) >= 10:
                has_valid_sold_date = True

    numeric_features = [
        c for c in CANDIDATE_NUMERIC_FEATURES if c in df.columns and df[c].notna().any()
    ]
    categorical_features = [
        c for c in CANDIDATE_CATEGORICAL_FEATURES if c in df.columns and df[c].notna().any()
    ]

    keep_cols = ["price"] + numeric_features + categorical_features
    for meta_col in ["sold_date", "status"]:
        if meta_col in df.columns:
            keep_cols.append(meta_col)
    cleaned_df = df[keep_cols].copy()

    n_states = int(cleaned_df["state"].nunique()) if not cleaned_df.empty else 0
    n_cities = (
        int(cleaned_df["city"].nunique())
        if "city" in cleaned_df.columns and not cleaned_df.empty
        else 0
    )
    geographic_coverage = f"{n_states} US state(s) / {n_cities:,} city/cities in dataset"

    report = {
        "source_name": load_result.source_name,
        "source_file": load_result.source_path.name,
        "initial_rows": initial_rows,
        "final_rows": len(cleaned_df),
        "total_rows_removed": initial_rows - len(cleaned_df),
        "numeric_features": numeric_features,
        "categorical_features": categorical_features,
        "has_valid_sold_date": has_valid_sold_date,
        "date_range": date_range,
        "geographic_coverage": geographic_coverage,
        "column_mapping": load_result.column_mapping,
        "missing_summary": load_result.missing_summary,
        "steps": steps_log,
    }

    if save_outputs:
        DATA_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
        cleaned_df.to_csv(PROCESSED_CSV_PATH, index=False)
        with open(PREPROCESSING_REPORT_PATH, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)

    return PreprocessingResult(
        cleaned_df=cleaned_df,
        numeric_features=numeric_features,
        categorical_features=categorical_features,
        has_valid_sold_date=has_valid_sold_date,
        source_name=load_result.source_name,
        date_range=date_range,
        geographic_coverage=geographic_coverage,
        report=report,
    )


def build_sklearn_preprocessor(
    numeric_features: List[str],
    categorical_features: List[str],
) -> ColumnTransformer:
    """Build a leak-free ColumnTransformer fit strictly on training data."""
    transformers = []

    if numeric_features:
        numeric_pipe = Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]
        )
        transformers.append(("num", numeric_pipe, numeric_features))

    low_card_cats = [c for c in categorical_features if c in {"state", "property_type"}]
    high_card_cats = [c for c in categorical_features if c in {"city", "zip_code"}]

    if low_card_cats:
        low_cat_pipe = Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
                (
                    "encoder",
                    OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                ),
            ]
        )
        transformers.append(("cat_low", low_cat_pipe, low_card_cats))

    if high_card_cats:
        high_cat_pipe = Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
                (
                    "encoder",
                    OneHotEncoder(
                        handle_unknown="infrequent_if_exist",
                        max_categories=80,
                        min_frequency=5,
                        sparse_output=False,
                    ),
                ),
            ]
        )
        transformers.append(("cat_high", high_cat_pipe, high_card_cats))

    return ColumnTransformer(transformers=transformers, remainder="drop")
