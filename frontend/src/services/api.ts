import type {
  CityItem,
  HealthResponse,
  MarketSummaryResponse,
  ModelInfoResponse,
  PredictRequestPayload,
  PredictResponse,
  PropertiesResponse,
  StateItem,
} from '../types';

const API_BASE = '/api';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>(`${API_BASE}/health`);
}

export function fetchStates(): Promise<{ states: StateItem[]; data_source: string; date_range: string }> {
  return requestJson(`${API_BASE}/states`);
}

export function fetchCities(state?: string): Promise<{ cities: CityItem[] }> {
  const qs = state ? `?state=${encodeURIComponent(state)}` : '';
  return requestJson(`${API_BASE}/cities${qs}`);
}

export function fetchProperties(params: Record<string, string | number | undefined>): Promise<PropertiesResponse> {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== null) {
      search.set(key, String(value));
    }
  });
  return requestJson<PropertiesResponse>(`${API_BASE}/properties?${search.toString()}`);
}

export function fetchMarketSummary(state?: string, city?: string): Promise<MarketSummaryResponse> {
  const search = new URLSearchParams();
  if (state) search.set('state', state);
  if (city) search.set('city', city);
  const qs = search.toString();
  return requestJson<MarketSummaryResponse>(`${API_BASE}/market-summary${qs ? `?${qs}` : ''}`);
}

export function fetchModelInfo(): Promise<ModelInfoResponse> {
  return requestJson<ModelInfoResponse>(`${API_BASE}/model-info`);
}

export function predictHousePrice(payload: PredictRequestPayload): Promise<PredictResponse> {
  return requestJson<PredictResponse>(`${API_BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function formatUSD(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'N/A';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNum(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'N/A';
  return new Intl.NumberFormat('en-US').format(value);
}
