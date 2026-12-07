# US Real Estate Dataset — Data Dictionary

This document describes the expected columns from the **USA Real Estate Dataset** (Kaggle: `ahmedshahriarsakib/usa-real-estate-dataset`) and how the **US Real Estate Valuation & House Price Prediction System** maps, cleans, and uses them.

---

## 1. Price Definitions (Important Distinction)

Real estate datasets and valuation workflows involve four distinct price concepts that must **not** be confused:

| Term | Definition | Used in This System? |
| :--- | :--- | :--- |
| **Estimated Market Value** | A statistical/ML model estimate of what a residential property might list or trade for given similar properties in the dataset. **Not** a certified appraisal or guaranteed selling price. | **Yes (Model Output)** |
| **Listed Asking Price** | The price a seller asks for when listing a property on a marketplace (e.g., Realtor.com). | **Yes (Primary target in Kaggle `realtor-data.csv` for active listings)** |
| **Actual Historical Sale Price** | The final closed transaction price recorded after buyer and seller negotiation. | **Only when `status == "sold"` or historical sale records are provided** |
| **Property Tax Assessed Value** | A municipal government valuation used solely to calculate property taxes; often lags market prices and follows county-specific assessment ratios. | **No (Not included in dataset; not modeled)** |

---

## 2. Raw Dataset Columns (`realtor-data.csv` / `realtor-data.zip.csv`)

| Raw Column | Canonical Internal Name | Data Type | Unit / Format | Role in Pipeline | Notes & Cleaning Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `price` | `price` | Float | USD ($) | **Target (`y`)** | Must be > $10,000 and <= $100,000,000. High-value luxury homes are **not** arbitrarily removed. |
| `bed` (or `bedrooms`) | `bedrooms` | Float / Int | Count | **Feature (`X`)** | Validated to `0` to `20`. Missing values imputed with training median inside pipeline. |
| `bath` (or `bathrooms`) | `bathrooms` | Float | Count | **Feature (`X`)** | Validated to `0.5` to `20`. Missing values imputed with training median inside pipeline. |
| `house_size` (or `living_area`, `sqft_living`) | `living_area_sqft` | Float | Square Feet | **Feature (`X`)** | Validated to `150` to `30,000` sq. ft. Missing values imputed with training median inside pipeline. |
| `acre_lot` | `lot_area_sqft` (converted) | Float | Acres → Sq. Ft. | **Feature (`X`)** | Converted via `acre_lot * 43,560`. Extreme non-residential values (> 500 acres) filtered. |
| `lot_area` / `lot_size` | `lot_area_sqft` | Float | Square Feet | **Feature (`X`)** | Used directly if provided in sq. ft. instead of `acre_lot`. |
| `state` | `state` | String | US State Name | **Feature (`X`)** | Stripped and title-cased. Rows without a valid state are dropped. |
| `city` | `city` | String | City Name | **Feature (`X`)** | Stripped and title-cased. High-cardinality categories encoded inside pipeline (`OneHotEncoder` with frequency cap). |
| `zip_code` (or `zipcode`, `zip`) | `zip_code` | String | 5-Digit ZIP | **Feature (`X`)** | Normalized to zero-padded 5-character string if available. |
| `property_type` (or `home_type`) | `property_type` | String | Category | **Feature (`X`)** | Included automatically **only if present** in the uploaded CSV. |
| `prev_sold_date` / `sold_date` | `sold_date` | Date | YYYY-MM-DD | **Split Key Only** | Used strictly for chronological time-based train/test splitting when sufficient valid dates exist; **excluded** as a direct model feature to prevent temporal leakage. |
| `status` | `status` | String | Category | **Metadata Only** | Excluded from model features to prevent target/listing leakage. |
| `brokered_by` | — | ID / String | Broker ID | **Dropped** | Excluded to avoid identifier leakage. |
| `street` / `full_address` | — | String | Street Address | **Dropped** | High-uniqueness PII/identifier excluded from generalization features. |

---

## 3. Where to Place Your Real Dataset

1. Download `realtor-data.zip.csv` (or `realtor-data.csv`) from Kaggle:  
   `https://www.kaggle.com/datasets/ahmedshahriarsakib/usa-real-estate-dataset`
2. Unzip it if needed so you have a `.csv` file.
3. Place the `.csv` file inside:  
   `data/raw/`
4. Run preprocessing & training:  
   `python -m src.train_model`
