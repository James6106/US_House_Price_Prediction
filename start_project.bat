@echo off
title US HomeValue AI - Full Stack Launcher
echo ============================================================
echo   US HomeValue AI - Real Estate Market Explorer ^& Valuation
echo ============================================================
echo.

echo Starting FastAPI Backend (http://localhost:8000)...
start "US HomeValue AI - Backend" cmd /k "cd /d %~dp0backend && uvicorn main:app --reload"

echo Starting React Vite Frontend (http://localhost:5173)...
start "US HomeValue AI - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Both servers are starting in separate windows!
echo Open your browser to: http://localhost:5173
echo API Docs available at: http://localhost:8000/docs
pause
