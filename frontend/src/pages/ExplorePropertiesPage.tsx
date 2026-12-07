import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { fetchCities, fetchProperties, fetchStates, formatNum } from '../services/api';
import type { CityItem, HealthResponse, PropertyRecord, StateItem } from '../types';
import PropertyCard from '../components/PropertyCard';
import SetupNotice from '../components/SetupNotice';

interface ExplorePropertiesPageProps {
  health: HealthResponse | null;
}

export default function ExplorePropertiesPage({ health }: ExplorePropertiesPageProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [states, setStates] = useState<StateItem[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<string[]>([]);

  const [stateFilter, setStateFilter] = useState(searchParams.get('state') || '');
  const [cityFilter, setCityFilter] = useState(searchParams.get('city') || '');
  const [zipFilter, setZipFilter] = useState(searchParams.get('zip_code') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minBeds, setMinBeds] = useState('');
  const [minBaths, setMinBaths] = useState('');
  const [minArea, setMinArea] = useState('');
  const [propType, setPropType] = useState('');
  const [sortBy, setSortBy] = useState('price_asc');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PropertyRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [dataSource, setDataSource] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!health?.dataset_available) return;
    fetchStates()
      .then((res) => setStates(res.states))
      .catch(() => {});
  }, [health?.dataset_available]);

  useEffect(() => {
    if (!stateFilter || !health?.dataset_available) {
      setCities([]);
      return;
    }
    fetchCities(stateFilter)
      .then((res) => setCities(res.cities))
      .catch(() => setCities([]));
  }, [stateFilter, health?.dataset_available]);

  useEffect(() => {
    if (!health?.dataset_available) return;
    setLoading(true);
    setError(null);
    fetchProperties({
      state: stateFilter || undefined,
      city: cityFilter || undefined,
      zip_code: zipFilter.trim() || undefined,
      min_price: minPrice || undefined,
      max_price: maxPrice || undefined,
      min_bedrooms: minBeds || undefined,
      min_bathrooms: minBaths || undefined,
      min_living_area: minArea || undefined,
      property_type: propType || undefined,
      sort_by: sortBy,
      page,
      page_size: 12,
    })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setDataSource(res.data_source);
        setDateRange(res.date_range);
        if (res.available_property_types.length > 0) {
          setPropertyTypes(res.available_property_types);
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [
    health?.dataset_available,
    stateFilter,
    cityFilter,
    zipFilter,
    minPrice,
    maxPrice,
    minBeds,
    minBaths,
    minArea,
    propType,
    sortBy,
    page,
  ]);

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

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-700">
          {health?.live_listings.available ? 'Live Property Listings' : 'Historical Property Data'}
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          {health?.live_listings.available ? 'Explore Homes for Sale' : 'Historical Property Data Explorer'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {dataSource
            ? `Source: ${dataSource} • Date Range: ${dateRange}`
            : 'Search genuine US property records by state, city, ZIP code, and property size.'}
        </p>
      </div>

      {health && <SetupNotice health={health} />}

      {health?.dataset_available && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-teal-600" /> Filter Properties
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setCityFilter('');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All States</option>
                {states.map((s) => (
                  <option key={s.state} value={s.state}>
                    {s.state}
                  </option>
                ))}
              </select>

              <select
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setPage(1);
                }}
                disabled={!stateFilter || cities.length === 0}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">All Cities</option>
                {cities.map((c) => (
                  <option key={`${c.state}-${c.city}`} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={zipFilter}
                onChange={(e) => {
                  setZipFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="ZIP Code"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              <input
                type="number"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Min Price ($)"
                min={0}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              <input
                type="number"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Max Price ($)"
                min={0}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              <select
                value={minBeds}
                onChange={(e) => {
                  setMinBeds(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Any Bedrooms</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}+ Bedrooms
                  </option>
                ))}
              </select>

              <select
                value={minBaths}
                onChange={(e) => {
                  setMinBaths(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Any Bathrooms</option>
                {[1, 1.5, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}+ Bathrooms
                  </option>
                ))}
              </select>

              <input
                type="number"
                value={minArea}
                onChange={(e) => {
                  setMinArea(e.target.value);
                  setPage(1);
                }}
                placeholder="Min Sq. Ft."
                min={0}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              <select
                value={propType}
                onChange={(e) => {
                  setPropType(e.target.value);
                  setPage(1);
                }}
                disabled={propertyTypes.length === 0}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">All Property Types</option>
                {propertyTypes.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
              >
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="area_desc">Largest Living Area</option>
                <option value="date_desc">Most Recent Date</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>
              <strong>{formatNum(total)}</strong> matching historical property records
            </span>
            <span>
              Page {page} of {totalPages}
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading properties...</div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
              No property records match your filters. Try adjusting your price or location criteria.
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((prop) => (
                <PropertyCard
                  key={prop.id}
                  property={prop}
                  dataSource={dataSource}
                  onEstimateSimilar={handleEstimateSimilar}
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm font-semibold text-slate-700">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
