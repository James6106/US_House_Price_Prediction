"""Category B: SQLite persistence and query service for cleaned historical real estate records."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Dict, List, Optional

import pandas as pd

from backend.services.config import DATA_PROCESSED_DIR, SQLITE_DB_PATH


def get_connection(db_path: Path = SQLITE_DB_PATH) -> sqlite3.Connection:
    """Open a SQLite connection with row dictionary access."""
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def save_dataframe_to_sqlite(
    df: pd.DataFrame,
    metadata: Dict[str, object],
    db_path: Path = SQLITE_DB_PATH,
) -> Path:
    """Persist cleaned historical property records and dataset metadata to SQLite."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    DATA_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    store_df = df.copy()
    if "sold_date" in store_df.columns:
        store_df["sold_date"] = pd.to_datetime(store_df["sold_date"], errors="coerce").dt.strftime(
            "%Y-%m-%d"
        )

    expected_cols = [
        "price",
        "bedrooms",
        "bathrooms",
        "living_area_sqft",
        "lot_area_sqft",
        "year_built",
        "state",
        "city",
        "zip_code",
        "property_type",
        "sold_date",
        "status",
    ]
    for col in expected_cols:
        if col not in store_df.columns:
            store_df[col] = None

    store_df = store_df[expected_cols].copy()
    store_df.insert(0, "id", range(1, len(store_df) + 1))

    with sqlite3.connect(str(db_path)) as conn:
        store_df.to_sql("properties", conn, if_exists="replace", index=False)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_prop_state ON properties(state)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_prop_city ON properties(state, city)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_prop_zip ON properties(zip_code)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_prop_price ON properties(price)")

        conn.execute(
            "CREATE TABLE IF NOT EXISTS dataset_metadata (key TEXT PRIMARY KEY, value TEXT)"
        )
        conn.execute("DELETE FROM dataset_metadata")
        for k, v in metadata.items():
            conn.execute(
                "INSERT INTO dataset_metadata (key, value) VALUES (?, ?)",
                (str(k), json.dumps(v)),
            )
        conn.commit()

    return db_path


def database_is_ready(db_path: Path = SQLITE_DB_PATH) -> bool:
    """Check whether SQLite contains a populated properties table."""
    if not db_path.exists():
        return False
    try:
        with get_connection(db_path) as conn:
            row = conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='properties'"
            ).fetchone()
            if row is None:
                return False
            cnt = conn.execute("SELECT COUNT(*) AS cnt FROM properties").fetchone()
            return bool(cnt and cnt["cnt"] > 0)
    except sqlite3.Error:
        return False


def get_dataset_metadata(db_path: Path = SQLITE_DB_PATH) -> Dict[str, object]:
    """Read stored dataset metadata from SQLite."""
    if not database_is_ready(db_path):
        return {}
    with get_connection(db_path) as conn:
        rows = conn.execute("SELECT key, value FROM dataset_metadata").fetchall()
    return {row["key"]: json.loads(row["value"]) for row in rows}


def query_states(db_path: Path = SQLITE_DB_PATH) -> List[Dict[str, object]]:
    """Return distinct US states present in the historical dataset with counts."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT state, COUNT(*) AS property_count
            FROM properties
            WHERE state IS NOT NULL AND TRIM(state) != ''
            GROUP BY state
            ORDER BY state ASC
            """
        ).fetchall()
    return [dict(r) for r in rows]


def query_cities(state: Optional[str] = None, db_path: Path = SQLITE_DB_PATH) -> List[Dict[str, object]]:
    """Return distinct cities (optionally filtered by state) with counts."""
    with get_connection(db_path) as conn:
        if state:
            rows = conn.execute(
                """
                SELECT city, state, COUNT(*) AS property_count
                FROM properties
                WHERE state = ? AND city IS NOT NULL AND TRIM(city) != ''
                GROUP BY state, city
                ORDER BY city ASC
                """,
                (state,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT city, state, COUNT(*) AS property_count
                FROM properties
                WHERE city IS NOT NULL AND TRIM(city) != ''
                GROUP BY state, city
                ORDER BY property_count DESC, city ASC
                LIMIT 200
                """
            ).fetchall()
    return [dict(r) for r in rows]


def query_properties(
    state: Optional[str] = None,
    city: Optional[str] = None,
    zip_code: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    min_bedrooms: Optional[float] = None,
    min_bathrooms: Optional[float] = None,
    property_type: Optional[str] = None,
    min_living_area: Optional[float] = None,
    sort_by: str = "price_asc",
    page: int = 1,
    page_size: int = 12,
    db_path: Path = SQLITE_DB_PATH,
) -> Dict[str, object]:
    """Filter, sort, and paginate genuine historical property records from SQLite."""
    clauses = ["1=1"]
    params: List[object] = []

    if state:
        clauses.append("state = ?")
        params.append(state)
    if city:
        clauses.append("city = ?")
        params.append(city)
    if zip_code:
        clauses.append("zip_code LIKE ?")
        params.append(f"{zip_code.strip()}%")
    if min_price is not None:
        clauses.append("price >= ?")
        params.append(min_price)
    if max_price is not None:
        clauses.append("price <= ?")
        params.append(max_price)
    if min_bedrooms is not None and min_bedrooms > 0:
        clauses.append("bedrooms >= ?")
        params.append(min_bedrooms)
    if min_bathrooms is not None and min_bathrooms > 0:
        clauses.append("bathrooms >= ?")
        params.append(min_bathrooms)
    if property_type:
        clauses.append("property_type = ?")
        params.append(property_type)
    if min_living_area is not None and min_living_area > 0:
        clauses.append("living_area_sqft >= ?")
        params.append(min_living_area)

    where_sql = " AND ".join(clauses)
    order_map = {
        "price_asc": "price ASC",
        "price_desc": "price DESC",
        "area_desc": "COALESCE(living_area_sqft, 0) DESC",
        "date_desc": "COALESCE(sold_date, '') DESC",
    }
    order_sql = order_map.get(sort_by, "price ASC")

    offset = max(0, (page - 1) * page_size)

    with get_connection(db_path) as conn:
        total_row = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM properties WHERE {where_sql}", params
        ).fetchone()
        total = int(total_row["cnt"]) if total_row else 0

        rows = conn.execute(
            f"""
            SELECT id, price, bedrooms, bathrooms, living_area_sqft, lot_area_sqft,
                   year_built, state, city, zip_code, property_type, sold_date, status
            FROM properties
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            params + [page_size, offset],
        ).fetchall()

        prop_types_rows = conn.execute(
            "SELECT DISTINCT property_type FROM properties WHERE property_type IS NOT NULL ORDER BY property_type"
        ).fetchall()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "available_property_types": [r["property_type"] for r in prop_types_rows],
        "items": [dict(r) for r in rows],
    }


def query_market_summary(
    state: Optional[str] = None,
    city: Optional[str] = None,
    db_path: Path = SQLITE_DB_PATH,
) -> Dict[str, object]:
    """Compute genuine historical market statistics from SQLite."""
    clauses = ["1=1"]
    params: List[object] = []
    if state:
        clauses.append("state = ?")
        params.append(state)
    if city:
        clauses.append("city = ?")
        params.append(city)
    where_sql = " AND ".join(clauses)

    with get_connection(db_path) as conn:
        df = pd.read_sql_query(
            f"""
            SELECT price, living_area_sqft, state, city, sold_date
            FROM properties
            WHERE {where_sql}
            """,
            conn,
            params=params,
        )
        all_states_df = pd.read_sql_query(
            "SELECT price, living_area_sqft, state, city FROM properties",
            conn,
        )

    if df.empty:
        return {
            "property_count": 0,
            "median_price": None,
            "average_price": None,
            "median_price_per_sqft": None,
            "state_comparison": [],
            "city_comparison": [],
            "affordable_markets": [],
            "expensive_markets": [],
            "historical_trends": [],
        }

    valid_psf = df.dropna(subset=["living_area_sqft"])
    valid_psf = valid_psf[valid_psf["living_area_sqft"] > 0]
    median_psf = (
        round(float((valid_psf["price"] / valid_psf["living_area_sqft"]).median()), 2)
        if not valid_psf.empty
        else None
    )

    state_grp = (
        all_states_df.groupby("state", dropna=True)["price"]
        .agg(property_count="count", median_price="median", average_price="mean")
        .reset_index()
        .sort_values("median_price", ascending=False)
    )
    state_comparison = [
        {
            "state": str(r["state"]),
            "property_count": int(r["property_count"]),
            "median_price": round(float(r["median_price"]), 2),
            "average_price": round(float(r["average_price"]), 2),
        }
        for _, r in state_grp.iterrows()
    ]

    # Markets with at least 10 records for affordable/expensive comparison
    qualified_states = state_grp[state_grp["property_count"] >= 10]
    if qualified_states.empty:
        qualified_states = state_grp

    affordable_markets = [
        {
            "state": str(r["state"]),
            "property_count": int(r["property_count"]),
            "median_price": round(float(r["median_price"]), 2),
        }
        for _, r in qualified_states.sort_values("median_price", ascending=True).head(5).iterrows()
    ]
    expensive_markets = [
        {
            "state": str(r["state"]),
            "property_count": int(r["property_count"]),
            "median_price": round(float(r["median_price"]), 2),
        }
        for _, r in qualified_states.sort_values("median_price", ascending=False).head(5).iterrows()
    ]

    city_source = df if state else all_states_df
    city_sub = city_source.dropna(subset=["city"])
    city_comparison: List[Dict[str, object]] = []
    if not city_sub.empty:
        city_grp = (
            city_sub.groupby(["state", "city"])["price"]
            .agg(property_count="count", median_price="median", average_price="mean")
            .reset_index()
            .sort_values("property_count", ascending=False)
            .head(15)
        )
        city_comparison = [
            {
                "city": str(r["city"]),
                "state": str(r["state"]),
                "property_count": int(r["property_count"]),
                "median_price": round(float(r["median_price"]), 2),
                "average_price": round(float(r["average_price"]), 2),
            }
            for _, r in city_grp.iterrows()
        ]

    # Historical trends by year/quarter if sold_date is populated
    historical_trends: List[Dict[str, object]] = []
    if "sold_date" in df.columns:
        dated = df.dropna(subset=["sold_date"]).copy()
        dated["dt"] = pd.to_datetime(dated["sold_date"], errors="coerce")
        dated = dated.dropna(subset=["dt"])
        if len(dated) >= 20:
            dated["period"] = dated["dt"].dt.to_period("Q").astype(str)
            t_grp = (
                dated.groupby("period")["price"]
                .agg(median_price="median", average_price="mean", count="count")
                .reset_index()
                .sort_values("period")
            )
            if len(t_grp) >= 2:
                historical_trends = [
                    {
                        "period": str(r["period"]),
                        "median_price": round(float(r["median_price"]), 2),
                        "average_price": round(float(r["average_price"]), 2),
                        "count": int(r["count"]),
                    }
                    for _, r in t_grp.tail(24).iterrows()
                ]

    return {
        "property_count": int(len(df)),
        "median_price": round(float(df["price"].median()), 2),
        "average_price": round(float(df["price"].mean()), 2),
        "median_price_per_sqft": median_psf,
        "state_comparison": state_comparison,
        "city_comparison": city_comparison,
        "affordable_markets": affordable_markets,
        "expensive_markets": expensive_markets,
        "historical_trends": historical_trends,
    }
