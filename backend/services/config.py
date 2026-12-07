"""Centralized backend paths, validation bounds, and data source constants."""

from pathlib import Path

BACKEND_DIR: Path = Path(__file__).resolve().parent.parent
ROOT_DIR: Path = BACKEND_DIR.parent

# Data paths (support both backend/data/raw and legacy root data/raw)
DATA_DIR: Path = BACKEND_DIR / "data"
DATA_RAW_DIR: Path = DATA_DIR / "raw"
LEGACY_RAW_DIR: Path = ROOT_DIR / "data" / "raw"
DATA_PROCESSED_DIR: Path = DATA_DIR / "processed"

SQLITE_DB_PATH: Path = DATA_PROCESSED_DIR / "real_estate.db"
PROCESSED_CSV_PATH: Path = DATA_PROCESSED_DIR / "cleaned_real_estate.csv"
PREPROCESSING_REPORT_PATH: Path = DATA_PROCESSED_DIR / "preprocessing_report.json"

MODELS_DIR: Path = BACKEND_DIR / "models"
MODEL_BUNDLE_PATH: Path = MODELS_DIR / "best_model_pipeline.joblib"
MODEL_COMPARISON_PATH: Path = MODELS_DIR / "model_comparison.json"

KAGGLE_DATASET_URL: str = (
    "https://www.kaggle.com/datasets/ahmedshahriarsakib/usa-real-estate-dataset"
)

# Domain validation bounds (legitimate luxury homes are preserved)
MIN_VALID_PRICE: float = 10_000.0
MAX_VALID_PRICE: float = 100_000_000.0
MIN_BEDROOMS: float = 0.0
MAX_BEDROOMS: float = 20.0
MIN_BATHROOMS: float = 0.5
MAX_BATHROOMS: float = 20.0
MIN_LIVING_AREA_SQFT: float = 150.0
MAX_LIVING_AREA_SQFT: float = 30_000.0
MIN_LOT_AREA_SQFT: float = 0.0
MAX_LOT_AREA_SQFT: float = 21_780_000.0  # 500 acres
MIN_YEAR_BUILT: int = 1800
MAX_YEAR_BUILT: int = 2030

SQFT_PER_ACRE: float = 43_560.0
DEFAULT_MAX_TRAINING_ROWS: int = 100_000
RANDOM_SEED: int = 42
LOW_LOCATION_SAMPLE_THRESHOLD: int = 20

CANDIDATE_NUMERIC_FEATURES = [
    "bedrooms",
    "bathrooms",
    "living_area_sqft",
    "lot_area_sqft",
    "year_built",
]

CANDIDATE_CATEGORICAL_FEATURES = [
    "state",
    "city",
    "zip_code",
    "property_type",
]
