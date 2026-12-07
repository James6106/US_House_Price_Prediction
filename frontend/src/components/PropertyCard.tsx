import { BedDouble, Bath, Maximize2, MapPin, Calendar } from 'lucide-react';
import type { PropertyRecord } from '../types';
import { formatNum, formatUSD } from '../services/api';

interface PropertyCardProps {
  property: PropertyRecord;
  dataSource: string;
  onEstimateSimilar?: (property: PropertyRecord) => void;
}

function selectPropertyPhoto(propertyType: string | null): string {
  const pt = (propertyType || '').toLowerCase();
  if (pt.includes('condo') || pt.includes('apartment')) return '/images/condo.jpg';
  if (pt.includes('townhouse') || pt.includes('multi')) return '/images/townhouse.jpg';
  if (pt.includes('single')) return '/images/single_family.jpg';
  return '/images/hero_home.jpg';
}

export default function PropertyCard({
  property,
  dataSource,
  onEstimateSimilar,
}: PropertyCardProps) {
  const photoUrl = selectPropertyPhoto(property.property_type);
  const locationParts = [property.city, property.state, property.zip_code].filter(Boolean);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative h-48 w-full overflow-hidden bg-slate-100">
        <img
          src={photoUrl}
          alt={`${property.property_type || 'Residential'} property illustration`}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span className="absolute left-3 top-3 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-semibold text-white">
          {property.property_type || 'Residential'}
        </span>
        <span className="absolute bottom-3 right-3 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
          Historical Record
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-2xl font-extrabold tracking-tight text-slate-900">
            {formatUSD(property.price)}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-sm font-medium text-slate-700">
            <span className="inline-flex items-center gap-1">
              <BedDouble className="h-4 w-4 text-teal-600" />
              {property.bedrooms !== null ? `${property.bedrooms} bd` : '— bd'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Bath className="h-4 w-4 text-teal-600" />
              {property.bathrooms !== null ? `${property.bathrooms} ba` : '— ba'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Maximize2 className="h-4 w-4 text-teal-600" />
              {property.living_area_sqft !== null
                ? `${formatNum(property.living_area_sqft)} sq. ft.`
                : '— sq. ft.'}
            </span>
          </div>

          {property.lot_area_sqft !== null && property.lot_area_sqft > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              Lot Area: {formatNum(Math.round(property.lot_area_sqft))} sq. ft.
            </p>
          )}

          <p className="mt-2.5 flex items-center gap-1.5 text-sm text-slate-600">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{locationParts.join(', ') || 'Location N/A'}</span>
          </p>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {property.sold_date ? `Date: ${property.sold_date}` : 'Date: Not listed'}
            </span>
            <span className="truncate max-w-[140px]" title={dataSource}>
              {dataSource}
            </span>
          </div>

          {onEstimateSimilar && (
            <button
              type="button"
              onClick={() => onEstimateSimilar(property)}
              className="mt-3 w-full rounded-xl border border-teal-600 bg-teal-50/70 px-3 py-2 text-xs font-bold text-teal-800 transition hover:bg-teal-600 hover:text-white"
            >
              Estimate Similar Property Value
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
