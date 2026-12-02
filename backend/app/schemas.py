"""
Pydantic v2 request / response schemas.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field


# ── Request schemas ───────────────────────────────────────────────────────────

class ComplaintCreate(BaseModel):
    reporter_name: str
    reporter_phone: Optional[str] = None
    latitude: float
    longitude: float
    address: Optional[str] = None
    ward: Optional[str] = None
    category: Optional[str] = None  # AI fills it if absent
    landmark_notes: Optional[str] = None


class ComplaintStatusUpdate(BaseModel):
    status: str = Field(..., pattern=r"^(Pending|In Progress|Resolved|Rejected)$")


class AdminLoginRequest(BaseModel):
    username: str
    password: str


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
