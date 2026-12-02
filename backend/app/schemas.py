"""
Pydantic v2 request / response schemas with strict bounds, whitelists, and XSS sanitization.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field, field_validator

from app.core.security import sanitize_text

ALLOWED_CATEGORIES = {
    "Pothole",
    "Garbage",
    "Road Crack",
    "Streetlight",
    "Street Light",
    "Broken Drain",
    "Water Logging",
    "Other",
}

ALLOWED_STATUSES = {"Pending", "In Progress", "Resolved", "Rejected"}


# ── Request schemas ───────────────────────────────────────────────────────────

class ComplaintCreate(BaseModel):
    reporter_name: str = Field(..., min_length=1, max_length=100)
    reporter_phone: Optional[str] = Field(None, max_length=15)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    address: Optional[str] = Field(None, max_length=500)
    ward: Optional[str] = Field(None, max_length=50)
    category: Optional[str] = Field(None, max_length=50)
    landmark_notes: Optional[str] = Field(None, max_length=500)

    @field_validator("reporter_name")
    @classmethod
    def clean_reporter_name(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_length=100)
        if not cleaned:
            raise ValueError("Reporter name is required.")
        return cleaned

    @field_validator("reporter_phone")
    @classmethod
    def clean_phone(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_length=15)

    @field_validator("address")
    @classmethod
    def clean_address(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_length=500)

    @field_validator("ward")
    @classmethod
    def clean_ward(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_length=50)

    @field_validator("landmark_notes")
    @classmethod
    def clean_notes(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_length=500)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: Optional[str]) -> Optional[str]:
        cleaned = sanitize_text(v, max_length=50)
        if cleaned is None:
            return None
        if cleaned not in ALLOWED_CATEGORIES:
            raise ValueError(
                f"Invalid category '{cleaned}'. Allowed: {', '.join(sorted(ALLOWED_CATEGORIES))}"
            )
        return cleaned


class ComplaintStatusUpdate(BaseModel):
    status: str = Field(..., pattern=r"^(Pending|In Progress|Resolved|Rejected)$")
    admin_notes: Optional[str] = Field(None, max_length=500)

    @field_validator("admin_notes")
    @classmethod
    def clean_admin_notes(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_length=500)


class AdminLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1, max_length=200)


# ── Response schemas ──────────────────────────────────────────────────────────

class ComplaintResponse(BaseModel):
    id: int
    tracking_id: str
    reporter_name: str
    reporter_phone: Optional[str] = None
    category: str
    confidence: Optional[float] = None
    severity: Optional[str] = None
    bounding_boxes: Optional[Any] = None
    latitude: float
    longitude: float
    address: Optional[str] = None
    ward: Optional[str] = None
    image_url: Optional[str] = None
    after_image_url: Optional[str] = None
    landmark_notes: Optional[str] = None
    admin_notes: Optional[str] = None
    status: str
    report_count: int
    civic_points: int
    is_sla_breached: bool = False
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class TrackingResponse(ComplaintResponse):
    """Alias kept for the tracking endpoint — identical shape."""
    pass


class AIAnalyzeResponse(BaseModel):
    detected: bool
    category: Optional[str] = None
    confidence: Optional[float] = None
    severity: Optional[str] = None
    inference_time_ms: Optional[float] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    detections: Optional[List[Any]] = None
    bounding_boxes: Optional[List[Any]] = None


class StatsResponse(BaseModel):
    total_issues: int
    resolved: int
    active_wards: int
    pending: int


class CategoryCount(BaseModel):
    category: str
    count: int


class WardCount(BaseModel):
    ward: str
    count: int


class WardResolutionProgress(BaseModel):
    ward: str
    pending: int
    in_progress: int
    resolved: int
    unresolved: int = 0
    total: int


class AnalyticsSummaryResponse(BaseModel):
    total_complaints: int
    pending: int
    in_progress: int
    resolved: int
    rejected: int
    pending_count: int = 0
    in_progress_count: int = 0
    resolved_count: int = 0
    resolved_rate: float
    high_severity: int
    high_severity_count: int = 0
    sla_breached_count: int = 0
    avg_resolution_hours: float = 0.0
    category_breakdown: List[CategoryCount]
    by_category: List[CategoryCount] = []
    ward_distribution: List[WardCount]
    ward_resolution_breakdown: List[WardResolutionProgress] = []
    by_ward: List[WardResolutionProgress] = []


class DemoSeedResponse(BaseModel):
    inserted: int
    skipped: int
    message: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
