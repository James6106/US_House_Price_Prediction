"""FastAPI route definitions for US HomeValue AI."""

from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from backend.services.config import (
    DATA_RAW_DIR,
    KAGGLE_DATASET_URL,
    MODEL_BUNDLE_PATH,
    MODEL_COMPARISON_PATH,
)
from backend.services.data_loader import find_raw_dataset
from backend.services.database import (
    database_is_ready,
    get_dataset_metadata,
    query_cities,
    query_market_summary,
    query_properties,
    query_states,
)
from backend.services.live_listings import get_live_listings_status
from backend.services.predict_service import ModelNotTrainedError, load_model_bundle, run_prediction

router = APIRouter(prefix="/api", tags=["US HomeValue AI"])


class PredictRequest(BaseModel):
    """Validated property valuation request payload."""

    state: str = Field(..., min_length=2, description="US state name")
    city: Optional[str] = Field(default=None, description="City name")
    zip_code: Optional[str] = Field(default=None, description="5-digit US ZIP code")
    property_type: Optional[str] = Field(default=None, description="Property type")
    bedrooms: Optional[float] = Field(default=None, ge=0, le=20)
    bathrooms: Optional[float] = Field(default=None, ge=0.5, le=20)
    living_area_sqft: Optional[float] = Field(default=None, ge=100, le=50000)
    lot_area_sqft: Optional[float] = Field(default=None, ge=0, le=25000000)
    year_built: Optional[int] = Field(default=None, ge=1800, le=2030)


def _require_dataset() -> dict:
    if not database_is_ready():
        found_csv = find_raw_dataset()
        if found_csv is not None:
            raise HTTPException(
                status_code=503,
                detail=(
                    f"Genuine CSV detected ({found_csv.name}), but the database and ML model "
                    "have not been built yet. Run 'python -m backend.training.train' from the project root."
                ),
            )
        raise HTTPException(
            status_code=503,
            detail=(
                f"No genuine US real estate dataset found in {DATA_RAW_DIR}. "
                f"Download the USA Real Estate Dataset from {KAGGLE_DATASET_URL}, "
                "place the CSV in backend/data/raw/, and run 'python -m backend.training.train'."
            ),
        )
    return get_dataset_metadata()


@router.get("/health")
def health_check() -> dict:
    """Report backend readiness, genuine dataset status, model status, and live API status."""
    raw_csv = find_raw_dataset()
    db_ready = database_is_ready()
    model_ready = MODEL_BUNDLE_PATH.exists()
    meta = get_dataset_metadata() if db_ready else {}
    live_status = get_live_listings_status()

    return {
        "status": "ok" if (db_ready and model_ready) else "setup_required",
        "dataset_available": db_ready,
        "raw_csv_detected": raw_csv.name if raw_csv else None,
        "model_trained": model_ready,
        "live_listings": live_status,
        "data_source": meta.get("source_name"),
        "date_range": meta.get("date_range"),
        "geographic_coverage": meta.get("geographic_coverage"),
        "record_count": meta.get("record_count", 0),
        "kaggle_dataset_url": KAGGLE_DATASET_URL,
        "raw_data_directory": str(DATA_RAW_DIR),
    }


@router.get("/states")
def list_states() -> dict:
    """Return all US states available in the genuine historical dataset."""
    meta = _require_dataset()
    return {
        "data_category": "historical",
        "data_source": meta.get("source_name"),
        "date_range": meta.get("date_range"),
        "states": query_states(),
    }


@router.get("/cities")
def list_cities(state: Optional[str] = Query(default=None)) -> dict:
    """Return cities available in the historical dataset (filtered by state if provided)."""
    meta = _require_dataset()
    return {
        "data_category": "historical",
        "data_source": meta.get("source_name"),
        "state": state,
        "cities": query_cities(state=state),
    }


@router.get("/properties")
def search_properties(
    state: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    zip_code: Optional[str] = Query(default=None),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    min_bedrooms: Optional[float] = Query(default=None, ge=0),
    min_bathrooms: Optional[float] = Query(default=None, ge=0),
    property_type: Optional[str] = Query(default=None),
    min_living_area: Optional[float] = Query(default=None, ge=0),
    sort_by: str = Query(default="price_asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
) -> dict:
    """Search and filter genuine historical property records stored in SQLite."""
    meta = _require_dataset()
    result = query_properties(
        state=state,
        city=city,
        zip_code=zip_code,
        min_price=min_price,
        max_price=max_price,
        min_bedrooms=min_bedrooms,
        min_bathrooms=min_bathrooms,
        property_type=property_type,
        min_living_area=min_living_area,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )
    return {
        "data_category": "historical",
        "data_source": meta.get("source_name"),
        "date_range": meta.get("date_range"),
        "geographic_coverage": meta.get("geographic_coverage"),
        **result,
    }


@router.get("/market-summary")
def market_summary(
    state: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
) -> dict:
    """Return historical market statistics, state/city comparisons, and trends."""
    meta = _require_dataset()
    summary = query_market_summary(state=state, city=city)
    return {
        "data_category": "historical",
        "data_source": meta.get("source_name"),
        "date_range": meta.get("date_range"),
        "geographic_coverage": meta.get("geographic_coverage"),
        "state_filter": state,
        "city_filter": city,
        **summary,
    }


@router.get("/model-info")
def model_info() -> dict:
    """Return trained model metadata, supported features, ranges, and evaluation comparison."""
    if not MODEL_BUNDLE_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail=(
                "Trained model not found. Place a genuine US real estate CSV in "
                "backend/data/raw/ and run 'python -m backend.training.train'."
            ),
        )
    bundle = load_model_bundle()
    comparison = {}
    if MODEL_COMPARISON_PATH.exists():
        comparison = json.loads(MODEL_COMPARISON_PATH.read_text(encoding="utf-8"))

    return {
        "model_name": bundle["model_name"],
        "numeric_features": bundle["numeric_features"],
        "categorical_features": bundle["categorical_features"],
        "feature_ranges": bundle.get("feature_ranges", {}),
        "property_types": bundle.get("property_types", []),
        "states": bundle.get("states", []),
        "data_source": bundle["source_name"],
        "date_range": bundle["date_range"],
        "geographic_coverage": bundle["geographic_coverage"],
        "train_size": bundle.get("train_size"),
        "test_size": bundle.get("test_size"),
        "split_method": bundle.get("split_method"),
        "split_note": bundle.get("split_note"),
        "models": comparison.get("models", bundle.get("metrics", {})),
        "feature_importances": bundle.get("feature_importances", []),
    }


@router.post("/predict")
def predict_price(request: PredictRequest) -> dict:
    """Generate a real estate market valuation using the trained ML pipeline."""
    try:
        return run_prediction(request.model_dump(), bundle_path=MODEL_BUNDLE_PATH)
    except ModelNotTrainedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
