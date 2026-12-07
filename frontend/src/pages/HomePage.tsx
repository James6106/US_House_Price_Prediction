import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import {
  fetchCities,
  fetchMarketSummary,
  fetchProperties,
  fetchStates,
  formatNum,
  formatUSD,
} from '../services/api';
import type {
  CityItem,
  HealthResponse,
  MarketSummaryResponse,
  PropertyRecord,
  StateItem,
} from '../types';
import PropertyCard from '../components/PropertyCard';
import SetupNotice from '../components/SetupNotice';

interface HomePageProps {
  health: HealthResponse | null;
}

export default function HomePage({ health }: HomePageProps) {
  const navigate = useNavigate();

  const [states, setStates] = useState<StateItem[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [zipCode, setZipCode] = useState('');

  const [featured, setFeatured] = useState<PropertyRecord[]>([]);
  const [summary, setSummary] = useState<MarketSummaryResponse | null>(null);
  const [dataSource, setDataSource] = useState('');
  const [dateRange, setDateRange] = useState('');

  useEffect(() => {
    if (!health?.dataset_available) return;

    fetchStates()
      .then((res) => {
        setStates(res.states);
        setDataSource(res.data_source);
        setDateRange(res.date_range);
      })
      .catch(() => {});

    fetchProperties({ page: 1, page_size: 6, sort_by: 'price_desc' })
      .then((res) => setFeatured(res.items))
      .catch(() => {});

    fetchMarketSummary()
      .then((res) => setSummary(res))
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

  const handleExplore = () => {
    const params = new URLSearchParams();
    if (selectedState) params.set('state', selectedState);
    if (selectedCity) params.set('city', selectedCity);
    if (zipCode.trim()) params.set('zip_code', zipCode.trim());
    navigate(`/explore?${params.toString()}`);
  };

  const handleEstimate = () => {
    const params = new URLSearchParams();
    if (selectedState) params.set('state', selectedState);
    if (selectedCity) params.set('city', selectedCity);
    if (zipCode.trim()) params.set('zip_code', zipCode.trim());
    navigate(`/predict?${params.toString()}`);
  };

  const handleEstimateSimilar = (prop: PropertyRecord) => {
    const params = new URLSearchParams();
    if (prop.state) params.set('state', prop.state);
    if (prop.city) params.set('city', prop.city);
    if (prop.zip_code) params.set('zip_code', prop.zip_code);
    if (prop.bedrooms !== null) params.set('bedrooms', String(prop.bedrooms));
    if (prop.bathrooms !== null) params.set('bathrooms', String(prop.bathrooms));
    if (prop.living_area_sqft !== null) params.set('living_area_sqft', String(prop.living_area_sqft));
    if (prop.lot_area_sqft !== null) params.set('lot_area_sqft', String(Math.round(prop.lot_area_sqft)));
    if (prop.property_type) params.set('property_type', prop.property_type);
    navigate(`/predict?${params.toString()}`);
  };

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-900">
        <img
          src="/images/hero_home.jpg"
          alt="Modern residential house in the United States"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/75 to-slate-900/40" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600/90 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
              US Real Estate Market Explorer &amp; AI Valuation
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Find Your Home in the United States
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-200">
              Explore real estate markets, discover properties, and estimate home values with AI.
            </p>
          </div>

          {/* Search & Valuation Action Bar */}
          <div className="mt-8 rounded-2xl bg-white p-4 shadow-xl sm:p-5">
            <div className="grid gap-3 md:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  State
                </label>
                <select
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  disabled={!health?.dataset_available}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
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
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  City
                </label>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  disabled={!selectedState || cities.length === 0}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
                >
                  <option value="">All Cities</option>
                  {cities.map((c) => (
                    <option key={`${c.state}-${c.city}`} value={c.city}>
                      {c.city} ({formatNum(c.property_count)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  ZIP Code
                </label>
                <input
                  type="text"
                  value={zipCode}
                  onChange={(e) => setZipCode(e.target.value)}
                  placeholder="e.g. 90001"
                  maxLength={10}
                  disabled={!health?.dataset_available}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleExplore}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700"
                >
                  <Search className="h-4 w-4" />
                  Explore Homes
                </button>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleEstimate}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800"
                >
                  Estimate My Home&apos;s Value
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 sm:px-6 lg:px-8">
        {health && <SetupNotice health={health} />}

        {/* Historical Market Context Banner when dataset is loaded */}
        {health?.dataset_available && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm">
            <div>
              <span className="font-bold text-slate-900">Historical Market Snapshot:</span>{' '}
              <span className="text-slate-600">
                Displaying verified historical records from{' '}
                <strong>{health.data_source}</strong> ({health.date_range}).{' '}
                {!health.live_listings.available &&
                  'Live listing API is not connected; prices shown are historical, not live asking prices.'}
              </span>
            </div>
            <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
              {formatNum(health.record_count)} Verified Records
            </span>
          </div>
        )}

        {/* Featured Properties from Actual Dataset */}
        {featured.length > 0 && (
          <section>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Featured Historical Properties
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Real residential records from {dataSource} ({dateRange}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/explore')}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-700 hover:text-teal-800"
              >
                Browse all records <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((prop) => (
                <PropertyCard
                  key={prop.id}
                  property={prop}
                  dataSource={dataSource}
                  onEstimateSimilar={handleEstimateSimilar}
                />
              ))}
            </div>
          </section>
        )}

        {/* Market Highlights: Popular, Affordable & Expensive Markets */}
        {summary && summary.property_count > 0 && (
          <section className="space-y-8">
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Dataset Median Price (Historical)
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">
                  {formatUSD(summary.median_price)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Average: {formatUSD(summary.average_price)} •{' '}
                  {summary.median_price_per_sqft
                    ? `$${summary.median_price_per_sqft.toFixed(0)}/sq. ft. median`
                    : 'Price/sq. ft. N/A'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700">
                  <TrendingUp className="h-4 w-4" /> Affordable Markets (Historical Median)
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  {summary.affordable_markets.slice(0, 4).map((m) => (
                    <li key={m.state} className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{m.state}</span>
                      <span className="font-bold text-teal-700">{formatUSD(m.median_price)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <MapPin className="h-4 w-4 text-slate-900" /> Higher-Priced Markets (Historical Median)
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  {summary.expensive_markets.slice(0, 4).map((m) => (
                    <li key={m.state} className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{m.state}</span>
                      <span className="font-bold text-slate-900">{formatUSD(m.median_price)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {summary.city_comparison.length > 0 && (
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Popular Locations in Dataset
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Historical median prices across cities with the highest record volume.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {summary.city_comparison.slice(0, 4).map((c) => (
                    <button
                      type="button"
                      key={`${c.state}-${c.city}`}
                      onClick={() =>
                        navigate(
                          `/explore?state=${encodeURIComponent(c.state)}&city=${encodeURIComponent(c.city)}`
                        )
                      }
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-teal-600 hover:bg-white hover:shadow-sm"
                    >
                      <p className="font-bold text-slate-900">
                        {c.city}, {c.state}
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-teal-700">
                        {formatUSD(c.median_price)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatNum(c.property_count)} historical records
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Three-Category Transparency */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="h-5 w-5 text-teal-600" />
            <h2 className="text-xl font-extrabold">Transparent Real Estate Data Architecture</h2>
          </div>
          <div className="mt-4 grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                A. Real Property Listings
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Live properties currently advertised for sale when an authorized real estate listing
                API key is configured via environment variables.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                B. Historical Real Estate Data
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Genuine public listing/sale records stored in SQLite with explicit source and date
                range metadata — never presented as live asking prices.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900">
                C. Machine Learning Predictions
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Analytical property estimates generated by our trained Scikit-learn model — not a
                certified appraisal or guaranteed sale price.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
