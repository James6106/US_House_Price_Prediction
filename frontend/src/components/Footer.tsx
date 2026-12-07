import type { HealthResponse } from '../types';

interface FooterProps {
  health: HealthResponse | null;
}

export default function Footer({ health }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 py-10 text-sm text-slate-600">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <p className="text-base font-extrabold text-slate-900">
              US Home<span className="text-teal-600">Value</span> AI
            </p>
            <p className="mt-2 leading-relaxed text-slate-600">
              US Real Estate Market Explorer &amp; AI Property Valuation built with React,
              TypeScript, FastAPI, SQLite, and Scikit-learn.
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-900">Data Source Separation</p>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-600">
              <li>
                <strong>Category A (Live Listings):</strong>{' '}
                {health?.live_listings.available ? 'Configured via API' : 'Not configured'}
              </li>
              <li>
                <strong>Category B (Historical Data):</strong>{' '}
                {health?.data_source || 'Awaiting genuine CSV in backend/data/raw/'}
              </li>
              <li>
                <strong>Category C (ML Predictions):</strong>{' '}
                {health?.model_trained ? 'Trained on genuine historical data' : 'Not yet trained'}
              </li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-slate-900">Valuation Disclaimer</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              AI property valuations are statistical estimates derived from historical real estate
              data. They are <strong>not</strong> certified appraisals, property tax assessments,
              or guaranteed selling prices.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
