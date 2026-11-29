"""FastAPI entry point and CORS configuration for SwachhCheck."""

import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import auth, complaints

load_dotenv()

app = FastAPI(
    title="SwachhCheck API",
    description="AI-verified civic waste reporting backend",
    version="0.1.0",
)

origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")


@app.get("/health", tags=["Health"])
def health_check():
    """Verify API server availability."""
    return {"status": "ok", "service": "SwachhCheck"}
