"""
SwachhCheck — AI-Powered Civic Damage Detection & Reporting System.

FastAPI application entry point.
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

load_dotenv()

# ── Lifespan ──────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle hook."""
    from app.database import init_db
    from app.services.yolo_service import warmup_model

    init_db()
    warmup_model()
    yield


# ── App instance ──────────────────────────────────────────────────────────────

app = FastAPI(
    title="SwachhCheck API",
    description="AI-Powered Civic Damage Detection & Reporting System",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────

DEFAULT_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://lurk-outsmart-uplifted.ngrok-free.dev",
]

cors_env_raw = ",".join(
    filter(None, [os.getenv("CORS_ORIGINS", ""), os.getenv("ALLOWED_ORIGINS", "")])
)
env_origins: list[str] = [
    origin.strip()
    for origin in cors_env_raw.split(",")
    if origin.strip()
]

ALLOWED_ORIGINS: list[str] = list(dict.fromkeys([*DEFAULT_ORIGINS, *env_origins]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Static files (uploaded images fallback) ───────────────────────────────────

UPLOADS_DIR = Path("uploads")
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# ── Routers ───────────────────────────────────────────────────────────────────

from app.routes import ai, auth, complaints  # noqa: E402

app.include_router(auth.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")
app.include_router(ai.router, prefix="/api")


# ── Health check ──────────────────────────────────────────────────────────────

@app.get("/health", tags=["Health"])
def health_check():
    """Simple liveness probe."""
    return {"status": "healthy", "service": "SwachhCheck API"}
