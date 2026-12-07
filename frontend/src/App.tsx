import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { fetchHealth } from './services/api';
import type { HealthResponse } from './types';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ExplorePropertiesPage from './pages/ExplorePropertiesPage';
import MarketInsightsPage from './pages/MarketInsightsPage';
import PredictPage from './pages/PredictPage';

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((res) => {
        setHealth(res);
        setBackendError(null);
      })
      .catch(() => {
        setBackendError(
          'Cannot reach the FastAPI backend on port 8000. Start it with: uvicorn main:app --reload inside backend/.'
        );
      });
  }, []);

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-white text-slate-900">
        <Navbar />
        {backendError && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-center text-xs font-semibold text-red-700">
            {backendError}
          </div>
        )}
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage health={health} />} />
            <Route path="/explore" element={<ExplorePropertiesPage health={health} />} />
            <Route path="/insights" element={<MarketInsightsPage health={health} />} />
            <Route path="/predict" element={<PredictPage health={health} />} />
          </Routes>
        </main>
        <Footer health={health} />
      </div>
    </BrowserRouter>
  );
}
