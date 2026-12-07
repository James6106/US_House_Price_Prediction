"""Automated tests for data loading, preprocessing, training, SQLite, and FastAPI routes."""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.services import config
from backend.services.data_loader import (
    DatasetNotFoundError,
    IncompatibleDatasetError,
    load_genuine_dataset,
)
from backend.services.database import (
    query_cities,
    query_market_summary,
    query_properties,
    query_states,
    save_dataframe_to_sqlite,
)
from backend.services.predict_service import ModelNotTrainedError, run_prediction
from backend.training.preprocessing import clean_real_estate_data
from backend.training.train import train_and_persist


def _create_sample_csv(path: Path, n_rows: int = 120) -> Path:
    rng = np.random.default_rng(42)
    states = ["California", "Texas", "Florida"]
    cities = {"California": "Los Angeles", "Texas": "Austin", "Florida": "Miami"}
    rows = []
    for i in range(n_rows):
        st = states[i % 3]
        sqft = float(1200 + (i % 10) * 180)
        bed = int(2 + (i % 4))
        bath = float(1.5 + (i % 3) * 0.5)
        base = 420 if st == "California" else (240 if st == "Texas" else 290)
        price = float(sqft * base + bed * 15000 + rng.normal(0, 12000))
        rows.append(
            {
                "price": round(price, 2),
                "bed": bed,
                "bath": bath,
                "house_size": sqft,
                "acre_lot": round(0.15 + (i % 5) * 0.05, 2),
                "state": st,
                "city": cities[st],
                "zip_code": "90001" if st == "California" else ("78701" if st == "Texas" else "33101"),
                "property_type": "Single Family" if i % 2 == 0 else "Condo",
                "prev_sold_date": f"2022-0{(i % 9) + 1}-15",
            }
        )
    # Add 1 duplicate + 1 invalid price + 1 luxury home
    rows.append(dict(rows[0]))
    rows.append({**rows[0], "price": 5.0})
    rows.append({**rows[0], "price": 7_500_000.0, "house_size": 7500.0})
    pd.DataFrame(rows).to_csv(path, index=False)
    return path


def test_missing_and_incompatible_csv_errors(tmp_path: Path) -> None:
    with pytest.raises(DatasetNotFoundError):
        load_genuine_dataset(csv_path=tmp_path / "missing.csv")

    bad_csv = tmp_path / "bad.csv"
    pd.DataFrame({"x": [1, 2], "y": ["a", "b"]}).to_csv(bad_csv, index=False)
    with pytest.raises(IncompatibleDatasetError):
        load_genuine_dataset(csv_path=bad_csv)


def test_preprocessing_sqlite_training_and_prediction_isolated(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    sample_csv = _create_sample_csv(tmp_path / "realtor-sample.csv")

    # Redirect processed outputs & model paths to tmp_path so workspace stays clean
    db_path = tmp_path / "real_estate.db"
    proc_csv = tmp_path / "cleaned.csv"
    prep_rep = tmp_path / "prep_report.json"
    bundle_path = tmp_path / "best_model.joblib"
    comp_path = tmp_path / "comparison.json"

    monkeypatch.setattr("backend.services.config.SQLITE_DB_PATH", db_path)
    monkeypatch.setattr("backend.services.database.SQLITE_DB_PATH", db_path)
    monkeypatch.setattr("backend.training.preprocessing.PROCESSED_CSV_PATH", proc_csv)
    monkeypatch.setattr("backend.training.preprocessing.PREPROCESSING_REPORT_PATH", prep_rep)
    monkeypatch.setattr("backend.training.train.MODEL_BUNDLE_PATH", bundle_path)
    monkeypatch.setattr("backend.training.train.MODEL_COMPARISON_PATH", comp_path)
    monkeypatch.setattr("backend.services.predict_service.MODEL_BUNDLE_PATH", bundle_path)

    load_res = load_genuine_dataset(csv_path=sample_csv)
    prep_res = clean_real_estate_data(load_res, save_outputs=False)
    # 1 duplicate removed, 1 invalid $5 price removed, $7.5M luxury home preserved
    assert len(prep_res.cleaned_df) == 121
    assert 7_500_000.0 in prep_res.cleaned_df["price"].values

    comparison = train_and_persist(csv_path=sample_csv, db_path=db_path)
    assert comparison["best_model"] in {
        "Linear Regression",
        "Random Forest Regressor",
        "Gradient Boosting Regressor",
    }
    assert bundle_path.exists()
    assert db_path.exists()

    # Verify SQLite queries
    states = query_states(db_path=db_path)
    assert len(states) == 3
    cities = query_cities(state="California", db_path=db_path)
    assert cities[0]["city"] == "Los Angeles"

    props = query_properties(state="Texas", page=1, page_size=5, db_path=db_path)
    assert props["total"] > 0
    assert len(props["items"]) <= 5

    summary = query_market_summary(state="California", db_path=db_path)
    assert summary["median_price"] > 0
    assert summary["median_price_per_sqft"] > 0

    # Verify ML prediction
    pred = run_prediction(
        {
            "state": "California",
            "city": "Los Angeles",
            "zip_code": "90001",
            "property_type": "Single Family",
            "bedrooms": 3,
            "bathrooms": 2.0,
            "living_area_sqft": 2000,
            "lot_area_sqft": 6000,
        },
        bundle_path=bundle_path,
    )
    assert pred["predicted_price_usd"] > 50_000
    assert pred["location_supported"] is True

    # Unsupported state triggers clear warning
    unsupported = run_prediction(
        {
            "state": "Alaska",
            "city": "Anchorage",
            "bedrooms": 3,
            "bathrooms": 2.0,
            "living_area_sqft": 2000,
            "lot_area_sqft": 6000,
        },
        bundle_path=bundle_path,
    )
    assert unsupported["location_supported"] is False
    assert any("Unsupported location" in w for w in unsupported["warnings"])


def test_fastapi_missing_dataset_and_model_responses(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("backend.api.routes.database_is_ready", lambda: False)
    monkeypatch.setattr("backend.api.routes.find_raw_dataset", lambda: None)
    monkeypatch.setattr("backend.api.routes.MODEL_BUNDLE_PATH", tmp_path / "no_model.joblib")
    monkeypatch.setattr("backend.services.predict_service.MODEL_BUNDLE_PATH", tmp_path / "no_model.joblib")

    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    body = health.json()
    assert body["dataset_available"] is False
    assert body["model_trained"] is False

    assert client.get("/api/states").status_code == 503
    assert client.get("/api/properties").status_code == 503
    assert client.get("/api/market-summary").status_code == 503

    pred = client.post(
        "/api/predict",
        json={"state": "California", "bedrooms": 3, "bathrooms": 2, "living_area_sqft": 2000},
    )
    assert pred.status_code == 503
