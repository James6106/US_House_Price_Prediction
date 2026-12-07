import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchCities, fetchMarketSummary, fetchStates, formatNum, formatUSD } from '../services/api';
import type { CityItem, HealthResponse, MarketSummaryResponse, StateItem } from '../types';
import SetupNotice from '../components/SetupNotice';

interface MarketInsightsPageProps {
  health: HealthResponse | null;
}

export default function MarketInsightsPage({ health }: MarketInsightsPageProps) {
  const [states, setStates] = useState<StateItem[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [summary, setSummary] = useState<MarketSummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!health?.dataset_available) return;
    fetchStates()
      .then((res) => setStates(res.states))
      .catch(() => {});
  }, [health?.dataset_available]);

  useEffect(() => {
    if (!selectedState || !health?.dataset_available) {
      setCities([]);
      setSelectedCity('');
      return;
    }
    fetchCities(selectedState)
      .then((res) => setCities(res.cities))
      .catch(() => setCities([]));
  }, [selectedState, health?.dataset_available]);

  useEffect(() => {
    if (!health?.dataset_available) return;
    setError(null);
    fetchMarketSummary(selectedState || undefined, selectedCity || undefined)
      .then((res) => setSummary(res))
      .catch((err: Error) => setError(err.message));
  }, [health?.dataset_available, selectedState, selectedCity]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-teal-700">
          Historical Market Insights
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          US Housing Market Insights &amp; Price Benchmarks
        </h1>
        {summary && (
          <p className="mt-1 text-sm text-slate-600">
            Data Source: <strong>{summary.data_source}</strong> • Period:{' '}
            <strong>{summary.date_range}</strong> • Coverage:{' '}
            <strong>{summary.geographic_coverage}</strong> (Historical statistics, not live market prices).
          </p>
        )}
      </div>

      {health && <SetupNotice health={health} />}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {health?.dataset_available && summary && (
        <>
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                Filter by US State
              </label>
              <select
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setSelectedCity('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium"
              >
                <option value="">All Available States</option>
                {states.map((s) => (
                  <option key={s.state} value={s.state}>
                    {s.state} ({formatNum(s.property_count)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                Filter by City (Optional)
              </label>
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                disabled={!selectedState || cities.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium disabled:bg-slate-100"
              >
                <option value="">All Cities in State</option>
                {cities.map((c) => (
                  <option key={`${c.state}-${c.city}`} value={c.city}>
                    {c.city} ({formatNum(c.property_count)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-500">Median Property Price</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatUSD(summary.median_price)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Historical 50th percentile</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-500">Average Property Price</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatUSD(summary.average_price)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Arithmetic mean</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-500">Median Price / Sq. Ft.</p>
              <p className="mt-2 text-2xl font-extrabold text-teal-700">
                {summary.median_price_per_sqft
                  ? `$${summary.median_price_per_sqft.toFixed(0)}/sq. ft.`
                  : 'N/A'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Where living area is available</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-slate-500">Properties in Scope</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatNum(summary.property_count)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {selectedCity || selectedState || 'All dataset states'}
              </p>
            </div>
          </div>

          {/* Historical Price Trends */}
          {summary.historical_trends.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-extrabold text-slate-900">
                Historical Quarterly Median Price Trend
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                Based on available historical transaction/listing dates ({summary.date_range}).
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={summary.historical_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                    <YAxis
                      tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                      tick={{ fontSize: 12 }}
                    />
                    <Tooltip formatter={(val: number) => formatUSD(val)} />
                    <Line
                      type="monotone"
                      dataKey="median_price"
                      name="Median Price"
                      stroke="#0d9488"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* State & City Comparisons */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-extrabold text-slate-900">
                State-Wise Median Price Comparison (Top 15)
              </h2>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.state_comparison.slice(0, 15)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="state" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
                    <YAxis tickFormatter={(v) => `$${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: number) => formatUSD(val)} />
                    <Bar dataKey="median_price" name="Median Price" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-extrabold text-slate-900">
                City-Wise Median Price Comparison
              </h2>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.city_comparison.slice(0, 12)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="city" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
                    <YAxis tickFormatter={(v) => `$${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: number) => formatUSD(val)} />
                    <Bar dataKey="median_price" name="Median Price" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Affordable vs Expensive Tables */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">Affordable Housing Markets</h3>
              <p className="mb-3 text-xs text-slate-500">Lowest historical median prices</p>
              <div className="space-y-2.5 text-sm">
                {summary.affordable_markets.map((m) => (
                  <div
                    key={m.state}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5"
                  >
                    <span className="font-semibold text-slate-900">
                      {m.state}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({formatNum(m.property_count)} records)
                      </span>
                    </span>
                    <span className="font-bold text-teal-700">{formatUSD(m.median_price)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">Expensive Housing Markets</h3>
              <p className="mb-3 text-xs text-slate-500">Highest historical median prices</p>
              <div className="space-y-2.5 text-sm">
                {summary.expensive_markets.map((m) => (
                  <div
                    key={m.state}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5"
                  >
                    <span className="font-semibold text-slate-900">
                      {m.state}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({formatNum(m.property_count)} records)
                      </span>
                    </span>
                    <span className="font-bold text-slate-900">{formatUSD(m.median_price)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
