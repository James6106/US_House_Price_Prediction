import { AlertTriangle, Database, Terminal } from 'lucide-react';
import type { HealthResponse } from '../types';

interface SetupNoticeProps {
  health: HealthResponse;
}

export default function SetupNotice({ health }: SetupNoticeProps) {
  if (health.dataset_available && health.model_trained) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-slate-800 shadow-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
        <div className="space-y-3">
          <h3 className="text-lg font-bold text-slate-900">
            Genuine US Real Estate Dataset Required
          </h3>
          <p className="text-sm leading-relaxed text-slate-700">
            This application strictly uses <strong>genuine US real estate data</strong> and never
            generates synthetic listings or fake predictions.{' '}
            {health.raw_csv_detected
              ? `A CSV (${health.raw_csv_detected}) was detected, but the SQLite database and ML model have not been built yet.`
              : 'No genuine CSV dataset has been placed in backend/data/raw/ yet.'}
          </p>
          <div className="grid gap-3 rounded-xl border border-amber-200 bg-white p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="flex items-center gap-1.5 font-bold text-slate-900">
                <Database className="h-4 w-4 text-teal-600" /> 1. Download Real Dataset
              </p>
              <p className="mt-1 text-slate-600">
                Download <code>realtor-data.csv</code> from{' '}
                <a
                  href={health.kaggle_dataset_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-teal-700 underline"
                >
                  Kaggle USA Real Estate Dataset
                </a>{' '}
                and place the extracted CSV inside <code>backend/data/raw/</code>.
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 font-bold text-slate-900">
                <Terminal className="h-4 w-4 text-teal-600" /> 2. Train Model &amp; Build Database
              </p>
              <p className="mt-1 text-slate-600">Run from the project root in VS Code:</p>
              <code className="mt-1 block rounded bg-slate-900 px-2.5 py-1.5 text-emerald-300">
                python -m backend.training.train
              </code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
