"""
SwachhCheck — AI-Powered Civic Damage Detection & Reporting System.

Hardened FastAPI application entry point with security headers, global
sanitized exception handler, CORS configuration, and deep health check.
"""
from __future__ import annotations

import logging
import os
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

load_dotenv()

logger = logging.getLogger("swachhcheck.security")
if not logger.handlers:
    logging.basicConfig(level=logging.INFO)


# ── Lifespan ──────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown lifecycle hook."""
    # Validate security settings early on startup
    from app.core import security  # noqa: F401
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
app.add_middleware(GZipMiddleware, minimum_size=500)


# ── Security Headers Middleware ───────────────────────────────────────────────

@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    """Inject standard HTTP security headers and prevent caching of sensitive endpoints."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=()"

    path = request.url.path
    if (
        path.startswith("/api/auth")
        or path.startswith("/api/complaints/export")
        or path.startswith("/api/tax/admin")
        or path.startswith("/api/tax/verify-payment")
    ):
        response.headers["Cache-Control"] = "no-store"

    return response


# ── Global Exception Handler (Zero Info Leakage) ──────────────────────────────

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Log traceback server-side with a trace ID; never expose SQL, DB URLs, or paths."""
    error_id = uuid.uuid4().hex[:12]
    logger.exception(
        "Unhandled server error [error_id=%s path=%s method=%s]",
        error_id,
        request.url.path,
        request.method,
    )
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected server error occurred.",
            "error_id": error_id,
        },
    )


# ── Static files (uploaded images fallback) ───────────────────────────────────

UPLOADS_DIR = Path("uploads")
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# ── Routers ───────────────────────────────────────────────────────────────────

from app.routes import ai, auth, complaints, tax  # noqa: E402

app.include_router(auth.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(tax.router, prefix="/api")


# ── Deep Health Check ─────────────────────────────────────────────────────────

from app.database import get_db  # noqa: E402
from app.services.yolo_service import _load_model  # noqa: E402


@app.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    """Deep health probe verifying PostgreSQL connectivity and YOLOv8 readiness."""
    db_status = "connected"
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        db_status = "unavailable"

    model_ready = _load_model() is not None
    overall = "healthy" if db_status == "connected" else "degraded"

    return {
        "status": overall,
        "service": "SwachhCheck API",
        "database": db_status,
        "ai_model": "ready" if model_ready else "fallback",
    }
