import { FormEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import {
  fetchCities,
  fetchModelInfo,
  formatNum,
  formatUSD,
  predictHousePrice,
} from '../services/api';
import type {
  CityItem,
  HealthResponse,
  ModelInfoResponse,
  PredictResponse,
} from '../types';
import SetupNotice from '../components/SetupNotice';

interface PredictPageProps {
  health: HealthResponse | null;
}

export default function PredictPage({ health }: PredictPageProps) {
  const [searchParams] = useSearchParams();

  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [stateVal, setStateVal] = useState(searchParams.get('state') || '');
  const [cityVal, setCityVal] = useState(searchParams.get('city') || '');
  const [zipVal, setZipVal] = useState(searchParams.get('zip_code') || '');
  const [propType, setPropType] = useState(searchParams.get('property_type') || '');
  const [bedrooms, setBedrooms] = useState(searchParams.get('bedrooms') || '3');
  const [bathrooms, setBathrooms] = useState(searchParams.get('bathrooms') || '2');
  const [livingArea, setLivingArea] = useState(searchParams.get('living_area_sqft') || '2000');
  const [lotArea, setLotArea] = useState(searchParams.get('lot_area_sqft') || '5000');
  const [yearBuilt, setYearBuilt] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);

  useEffect(() => {
    if (!health?.model_trained) return;
    fetchModelInfo()
      .then((info) => {
        setModelInfo(info);
        if (!stateVal && info.states.length > 0) {
          setStateVal(info.states[0]);
        }
        if (!propType && info.property_types.length > 0) {
          setPropType(info.property_types[0]);
        }
        if (info.feature_ranges.bedrooms && !searchParams.get('bedrooms')) {
          setBedrooms(String(Math.round(info.feature_ranges.bedrooms.median)));
        }
        if (info.feature_ranges.bathrooms && !searchParams.get('bathrooms')) {
          setBathrooms(String(info.feature_ranges.bathrooms.median));
        }
        if (info.feature_ranges.living_area_sqft && !searchParams.get('living_area_sqft')) {
          setLivingArea(String(Math.round(info.feature_ranges.living_area_sqft.median)));
        }
        if (info.feature_ranges.lot_area_sqft && !searchParams.get('lot_area_sqft')) {
          setLotArea(String(Math.round(info.feature_ranges.lot_area_sqft.median)));
        }
        if (info.feature_ranges.year_built) {
          setYearBuilt(String(Math.round(info.feature_ranges.year_built.median)));
        }
      })
      .catch((err: Error) => setLoadError(err.message));
  }, [health?.model_trained]);

  useEffect(() => {
    if (!stateVal || !health?.dataset_available) {
      setCities([]);
      return;
    }
    fetchCities(stateVal)
      .then((res) => {
        setCities(res.cities);
        if (res.cities.length > 0 && !res.cities.some((c) => c.city === cityVal)) {
          setCityVal(res.cities[0].city);
        }
      })
      .catch(() => setCities([]));
  }, [stateVal, health?.dataset_available]);

  const supportsFeature = (name: string) =>
    modelInfo
      ? modelInfo.numeric_features.includes(name) || modelInfo.categorical_features.includes(name)
      : false;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setPredictError(null);
    try {
      const payload = {
        state: stateVal,
        city: supportsFeature('city') ? cityVal || undefined : undefined,
        zip_code: supportsFeature('zip_code') ? zipVal.trim() || undefined : undefined,
        property_type: supportsFeature('property_type') ? propType || undefined : undefined,
        bedrooms: supportsFeature('bedrooms') ? Number(bedrooms) : undefined,
        bathrooms: supportsFeature('bathrooms') ? Number(bathrooms) : undefined,
        living_area_sqft: supportsFeature('living_area_sqft') ? Number(livingArea) : undefined,
        lot_area_sqft: supportsFeature('lot_area_sqft') ? Number(lotArea) : undefined,
        year_built: supportsFeature('year_built') && yearBuilt ? Number(yearBuilt) : undefined,
      };
      const res = await predictHousePrice(payload);
      setResult(res);
    } catch (err) {
      setPredictError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const benchmarkChartData = result
    ? [
        { name: 'AI Estimate', price: result.predicted_price_usd, color: '#0d9488' },
        ...(result.state_median_price !== null
          ? [{ name: `${stateVal} Median`, price: result.state_median_price, color: '#0f172a' }]
          : []),
        ...(result.city_median_price !== null && result.city_sample_count >= 5
          ? [{ name: `${cityVal} Median`, price: result.city_median_price, color: '#2563eb' }]
          : []),
      ]
    : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-teal-700">
          Machine Learning Property Valuation
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          AI House Price Prediction
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter property details to generate an estimate from our trained Scikit-learn model.
        </p>
      </div>

      {health && <SetupNotice health={health} />}
      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {health?.model_trained && modelInfo && (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Prediction Input Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5"
          >
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">1. Property Location</h2>
              <div className="mt-3 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    US State *
                  </label>
                  <select
                    required
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                  >
                    {modelInfo.states.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {supportsFeature('city') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      City
                    </label>
                    {cities.length > 0 ? (
                      <select
                        value={cityVal}
                        onChange={(e) => setCityVal(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                      >
                        {cities.map((c) => (
                          <option key={`${c.state}-${c.city}`} value={c.city}>
                            {c.city}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={cityVal}
                        onChange={(e) => setCityVal(e.target.value)}
                        placeholder="Enter city"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                      />
                    )}
                  </div>
                )}

                {supportsFeature('zip_code') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      ZIP Code
                    </label>
                    <input
                      type="text"
                      value={zipVal}
                      onChange={(e) => setZipVal(e.target.value)}
                      placeholder="e.g. 90001"
                      maxLength={10}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                )}

                {supportsFeature('property_type') && modelInfo.property_types.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Property Type
                    </label>
                    <select
                      value={propType}
                      onChange={(e) => setPropType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                    >
                      {modelInfo.property_types.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-lg font-extrabold text-slate-900">2. Property Characteristics</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {supportsFeature('bedrooms') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Bedrooms
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={1}
                      required
                      value={bedrooms}
                      onChange={(e) => setBedrooms(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {supportsFeature('bathrooms') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Bathrooms
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={20}
                      step={0.5}
                      required
                      value={bathrooms}
                      onChange={(e) => setBathrooms(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {supportsFeature('living_area_sqft') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Living Area (sq. ft.)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={50000}
                      step={50}
                      required
                      value={livingArea}
                      onChange={(e) => setLivingArea(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {supportsFeature('lot_area_sqft') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Lot Area (sq. ft.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={25000000}
                      step={250}
                      required
                      value={lotArea}
                      onChange={(e) => setLotArea(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {supportsFeature('year_built') && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                      Year Built
                    </label>
                    <input
                      type="number"
                      min={1800}
                      max={2030}
                      step={1}
                      value={yearBuilt}
                      onChange={(e) => setYearBuilt(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            {predictError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {predictError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-600 px-5 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? 'CALCULATING ESTIMATE...' : 'PREDICT HOUSE PRICE'}
            </button>
          </form>

          {/* Valuation Result & Explanations */}
          <div className="space-y-6 lg:col-span-7">
            {!result ? (
              <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-7">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Trained Model Ready for Valuation
                  </h2>
                  <p className="mt-2 text-sm text-slate-600">
                    Fill out the property form and click <strong>PREDICT HOUSE PRICE</strong> to
                    run real-time inference using <strong>{modelInfo.model_name}</strong>.
                  </p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {Object.entries(modelInfo.models).map(([name, m]) => (
                      <div
                        key={name}
                        className={`rounded-xl border p-4 ${
                          name === modelInfo.model_name
                            ? 'border-teal-600 bg-white shadow-sm'
                            : 'border-slate-200 bg-white/70'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">{name}</p>
                        <p className="mt-1 text-xs text-slate-600">MAE: {formatUSD(m.mae)}</p>
                        <p className="text-xs text-slate-600">RMSE: {formatUSD(m.rmse)}</p>
                        <p className="text-xs text-slate-600">R²: {m.r2.toFixed(4)}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="mt-6 text-xs text-slate-500">
                  Source: {modelInfo.data_source} • {modelInfo.date_range} •{' '}
                  {modelInfo.geographic_coverage}
                </p>
              </div>
            ) : (
              <>
                {result.warnings.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
                    {result.warnings.map((w, idx) => (
                      <p key={idx} className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                )}

                {/* Result Card */}
                <div className="rounded-2xl border-l-8 border-teal-500 bg-slate-900 p-7 text-white shadow-lg">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-widest text-teal-300">
                      Estimated House Value (ML Prediction)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" /> {result.model_name}
                    </span>
                  </div>
                  <p className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
                    {formatUSD(result.predicted_price_usd)}
                  </p>

                  <div className="mt-5 grid gap-4 border-t border-slate-700 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="uppercase text-slate-400">Location</p>
                      <p className="mt-0.5 font-semibold text-white">
                        {cityVal ? `${cityVal}, ` : ''}
                        {stateVal}
                      </p>
                    </div>
                    <div>
                      <p className="uppercase text-slate-400">Property Summary</p>
                      <p className="mt-0.5 font-semibold text-white">
                        {bedrooms} bd • {bathrooms} ba • {formatNum(Number(livingArea))} sq. ft.
                      </p>
                    </div>
                    <div>
                      <p className="uppercase text-slate-400">Validation Metrics</p>
                      <p className="mt-0.5 font-semibold text-white">
                        MAE {formatUSD(result.model_metrics.mae)} | R²{' '}
                        {result.model_metrics.r2.toFixed(4)}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-[11px] text-slate-300">
                    Data Source: {result.data_source} • Period: {result.date_range} • Coverage:{' '}
                    {result.geographic_coverage}
                  </p>
                </div>

                {/* Benchmark Comparison */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-3 text-base font-extrabold text-slate-900">
                    Compare Estimate vs. Historical Market Medians
                  </h3>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={benchmarkChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tickFormatter={(v) => `$${Math.round(v / 1000)}k`} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(val: number) => formatUSD(val)} />
                        <Bar dataKey="price" radius={[8, 8, 0, 0]}>
                          {benchmarkChartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Property Valuation Explanation */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Property Valuation Explanation
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Based on the trained model&apos;s feature importance and local sensitivity around
                    your property inputs. Statistical importance does not prove causation.
                  </p>

                  <div className="mt-4 grid gap-6 md:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase text-slate-600">
                        Global Model Feature Importance (%)
                      </p>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            layout="vertical"
                            data={result.feature_importances.map((f) => ({
                              feature: f.feature.replace(/_/g, ' '),
                              pct: Math.round(f.importance * 1000) / 10,
                            }))}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis type="number" unit="%" tick={{ fontSize: 11 }} />
                            <YAxis type="category" dataKey="feature" width={110} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={(v: number) => `${v}%`} />
                            <Bar dataKey="pct" fill="#0f172a" radius={[0, 6, 6, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-bold uppercase text-slate-600">
                        Input Sensitivity vs. Baseline (USD)
                      </p>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart layout="vertical" data={result.local_factors}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              type="number"
                              tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                              tick={{ fontSize: 11 }}
                            />
                            <YAxis type="category" dataKey="label" width={115} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={(v: number) => formatUSD(v)} />
                            <Bar dataKey="delta_usd" radius={[0, 6, 6, 0]}>
                              {result.local_factors.map((f, idx) => (
                                <Cell key={idx} fill={f.delta_usd >= 0 ? '#0d9488' : '#ef4444'} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                    <span>{result.limitations}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
