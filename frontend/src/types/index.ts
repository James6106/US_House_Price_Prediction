export interface HealthResponse {
  status: 'ok' | 'setup_required';
  dataset_available: boolean;
  raw_csv_detected: string | null;
  model_trained: boolean;
  live_listings: {
    available: boolean;
    provider: string | null;
    message: string;
  };
  data_source: string | null;
  date_range: string | null;
  geographic_coverage: string | null;
  record_count: number;
  kaggle_dataset_url: string;
  raw_data_directory: string;
}

export interface StateItem {
  state: string;
  property_count: number;
}

export interface CityItem {
  city: string;
  state: string;
  property_count: number;
}

export interface PropertyRecord {
  id: number;
  price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  living_area_sqft: number | null;
  lot_area_sqft: number | null;
  year_built: number | null;
  state: string;
  city: string | null;
  zip_code: string | null;
  property_type: string | null;
  sold_date: string | null;
  status: string | null;
}

export interface PropertiesResponse {
  data_category: 'historical';
  data_source: string;
  date_range: string;
  geographic_coverage: string;
  total: number;
  page: number;
  page_size: number;
  available_property_types: string[];
  items: PropertyRecord[];
}

export interface MarketSummaryResponse {
  data_category: 'historical';
  data_source: string;
  date_range: string;
  geographic_coverage: string;
  state_filter: string | null;
  city_filter: string | null;
  property_count: number;
  median_price: number | null;
  average_price: number | null;
  median_price_per_sqft: number | null;
  state_comparison: Array<{
    state: string;
    property_count: number;
    median_price: number;
    average_price: number;
  }>;
  city_comparison: Array<{
    city: string;
    state: string;
    property_count: number;
    median_price: number;
    average_price: number;
  }>;
  affordable_markets: Array<{
    state: string;
    property_count: number;
    median_price: number;
  }>;
  expensive_markets: Array<{
    state: string;
    property_count: number;
    median_price: number;
  }>;
  historical_trends: Array<{
    period: string;
    median_price: number;
    average_price: number;
    count: number;
  }>;
}

export interface ModelMetrics {
  mae: number;
  rmse: number;
  r2: number;
}

export interface ModelInfoResponse {
  model_name: string;
  numeric_features: string[];
  categorical_features: string[];
  feature_ranges: Record<string, { min: number; max: number; median: number }>;
  property_types: string[];
  states: string[];
  data_source: string;
  date_range: string;
  geographic_coverage: string;
  train_size: number;
  test_size: number;
  split_method: string;
  split_note: string;
  models: Record<string, ModelMetrics>;
  feature_importances: Array<{ feature: string; importance: number }>;
}

export interface PredictRequestPayload {
  state: string;
  city?: string;
  zip_code?: string;
  property_type?: string;
  bedrooms?: number;
  bathrooms?: number;
  living_area_sqft?: number;
  lot_area_sqft?: number;
  year_built?: number;
}

export interface PredictResponse {
  predicted_price_usd: number;
  data_category: 'machine_learning_prediction';
  model_name: string;
  model_metrics: ModelMetrics;
  all_model_metrics: Record<string, ModelMetrics>;
  data_source: string;
  date_range: string;
  geographic_coverage: string;
  location_supported: boolean;
  state_median_price: number | null;
  state_sample_count: number;
  city_median_price: number | null;
  city_sample_count: number;
  supported_features: string[];
  feature_importances: Array<{ feature: string; importance: number }>;
  local_factors: Array<{
    feature: string;
    label: string;
    input_value: string | number;
    delta_usd: number;
  }>;
  warnings: string[];
  limitations: string;
}
