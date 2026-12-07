"""Genuine US real estate CSV discovery, schema inspection, and validation."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import re

import pandas as pd

from backend.services.config import (
    DATA_RAW_DIR,
    KAGGLE_DATASET_URL,
    LEGACY_RAW_DIR,
    RANDOM_SEED,
    SQFT_PER_ACRE,
)


class DatasetNotFoundError(FileNotFoundError):
    """Raised when no genuine CSV dataset is present in backend/data/raw/."""


class IncompatibleDatasetError(ValueError):
    """Raised when a CSV is missing required US real estate columns."""


COLUMN_ALIASES: Dict[str, List[str]] = {
    "price": [
        "price",
        "sale_price",
        "list_price",
        "asking_price",
        "house_price",
        "median_house_value",
    ],
    "bedrooms": ["bed", "beds", "bedrooms", "num_bedrooms", "bedroom"],
    "bathrooms": ["bath", "baths", "bathrooms", "num_bathrooms", "bathroom"],
    "living_area_sqft": [
        "house_size",
        "living_area_sqft",
        "living_area",
        "sqft_living",
        "sqft",
        "square_feet",
        "area_sqft",
    ],
    "acre_lot": ["acre_lot", "lot_acres", "acres"],
    "lot_area_sqft": [
        "lot_area_sqft",
        "lot_area",
        "lot_size",
        "sqft_lot",
        "lot_sqft",
    ],
    "state": ["state", "us_state", "state_name", "state_code"],
    "city": ["city", "town", "municipality"],
    "zip_code": ["zip_code", "zipcode", "zip", "postal_code"],
    "property_type": ["property_type", "home_type", "house_type", "building_type"],
    "year_built": ["year_built", "yr_built", "built_year"],
    "sold_date": ["prev_sold_date", "sold_date", "sale_date", "date_sold", "listing_date"],
    "status": ["status", "listing_status"],
}


@dataclass
class DatasetLoadResult:
    """Container holding the inspected genuine DataFrame and schema metadata."""

    df: pd.DataFrame
    source_path: Path
    source_name: str
    raw_columns: List[str]
    column_mapping: Dict[str, str]
    missing_summary: List[Dict[str, object]] = field(default_factory=list)


def _normalize_col_name(col: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(col).strip().lower()).strip("_")


def find_raw_dataset(
    primary_dir: Path = DATA_RAW_DIR,
    secondary_dir: Optional[Path] = LEGACY_RAW_DIR,
) -> Optional[Path]:
    """Locate a genuine user-provided CSV inside backend/data/raw/ (or data/raw/)."""
    candidate_dirs = [primary_dir]
    if secondary_dir is not None and secondary_dir != primary_dir:
        candidate_dirs.append(secondary_dir)

    csv_files: List[Path] = []
    for folder in candidate_dirs:
        if folder.exists():
            csv_files.extend(
                p for p in folder.iterdir() if p.is_file() and p.suffix.lower() == ".csv"
            )

    if not csv_files:
        return None

    preferred_names = ["realtor-data.csv", "realtor-data.zip.csv"]
    for name in preferred_names:
        for file_path in csv_files:
            if file_path.name.lower() == name:
                return file_path

    csv_files.sort(key=lambda p: p.stat().st_size, reverse=True)
    return csv_files[0]


def inspect_and_map_columns(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, str]]:
    """Inspect actual CSV columns and map known aliases without inventing columns."""
    if df is None or df.empty:
        raise IncompatibleDatasetError(
            "The CSV file contains 0 rows. Please provide a genuine US real estate dataset."
        )

    normalized_to_original: Dict[str, str] = {}
    for orig_col in df.columns:
        norm = _normalize_col_name(orig_col)
        if norm not in normalized_to_original:
            normalized_to_original[norm] = str(orig_col)

    mapping: Dict[str, str] = {}
    used_originals = set()

    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in normalized_to_original:
                orig_col = normalized_to_original[alias]
                if orig_col not in used_originals:
                    mapping[orig_col] = canonical
                    used_originals.add(orig_col)
                    break

    mapped_df = df.rename(columns=mapping).copy()
    actual_cols = [str(c) for c in df.columns]

    if "price" not in mapped_df.columns:
        raise IncompatibleDatasetError(
            f"Incompatible dataset: no price column found. Actual columns: {actual_cols}."
        )
    if "state" not in mapped_df.columns:
        raise IncompatibleDatasetError(
            f"Incompatible dataset: no state column found. Actual columns: {actual_cols}."
        )

    structural_cols = {
        "bedrooms",
        "bathrooms",
        "living_area_sqft",
        "lot_area_sqft",
        "acre_lot",
    }
    if not any(col in mapped_df.columns for col in structural_cols):
        raise IncompatibleDatasetError(
            f"Incompatible dataset: no property characteristic columns found. Actual columns: {actual_cols}."
        )

    if "acre_lot" in mapped_df.columns and "lot_area_sqft" not in mapped_df.columns:
        acre_numeric = pd.to_numeric(mapped_df["acre_lot"], errors="coerce")
        mapped_df["lot_area_sqft"] = acre_numeric * SQFT_PER_ACRE

    return mapped_df, mapping


def build_missing_summary(df: pd.DataFrame) -> List[Dict[str, object]]:
    """Compute column-level non-null and missingness counts for the raw CSV."""
    total = len(df)
    summary = []
    for col in df.columns:
        missing_count = int(df[col].isna().sum())
        missing_pct = round((missing_count / total) * 100.0, 2) if total > 0 else 0.0
        summary.append(
            {
                "column": str(col),
                "dtype": str(df[col].dtype),
                "non_null_count": int(total - missing_count),
                "missing_count": missing_count,
                "missing_pct": missing_pct,
            }
        )
    return summary


def load_genuine_dataset(
    csv_path: Optional[Path] = None,
    max_rows: Optional[int] = None,
) -> DatasetLoadResult:
    """
    Load a genuine US real estate CSV file.
    Raises DatasetNotFoundError if no real CSV is present — never generates synthetic data.
    """
    if csv_path is not None:
        target_path = Path(csv_path)
        if not target_path.exists():
            raise DatasetNotFoundError(
                f"Dataset file not found at: {target_path}. "
                f"Download the genuine USA Real Estate Dataset from {KAGGLE_DATASET_URL} "
                f"and place the CSV inside {DATA_RAW_DIR}."
            )
    else:
        found = find_raw_dataset()
        if found is None:
            raise DatasetNotFoundError(
                f"No genuine real estate CSV found in {DATA_RAW_DIR} or {LEGACY_RAW_DIR}. "
                f"Download the USA Real Estate Dataset from {KAGGLE_DATASET_URL}, "
                f"extract the CSV, and place it in {DATA_RAW_DIR}."
            )
        target_path = found

    try:
        raw_df = pd.read_csv(target_path, low_memory=False)
    except UnicodeDecodeError:
        raw_df = pd.read_csv(target_path, encoding="latin1", low_memory=False)

    if max_rows is not None and len(raw_df) > max_rows:
        raw_df = raw_df.sample(n=max_rows, random_state=RANDOM_SEED).reset_index(drop=True)

    raw_columns = [str(c) for c in raw_df.columns]
    missing_summary = build_missing_summary(raw_df)
    mapped_df, column_mapping = inspect_and_map_columns(raw_df)

    return DatasetLoadResult(
        df=mapped_df,
        source_path=target_path,
        source_name=f"Genuine US Real Estate CSV ({target_path.name})",
        raw_columns=raw_columns,
        column_mapping=column_mapping,
        missing_summary=missing_summary,
    )
