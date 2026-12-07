"""FastAPI application entry point for US HomeValue AI."""

from __future__ import annotations

import os
from pathlib import Path
import sys

# Ensure project root is on sys.path whether invoked from backend/ or project root
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import router

load_dotenv(ROOT_DIR / ".env")

app = FastAPI(
    title="US HomeValue AI API",
    description="Real Estate Market Explorer & AI Property Valuation Backend",
    version="2.0.0",
)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
allowed_origins = [
    frontend_origin,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(allowed_origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/")
def root() -> dict:
    return {
        "service": "US HomeValue AI Backend",
        "docs": "/docs",
        "health": "/api/health",
    }
