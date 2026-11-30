"""
Complaint CRUD, tracking, analytics, and Before/After resolution routes.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status as http_status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Complaint
from app.routes.auth import get_current_admin
from app.schemas import (
    AnalyticsSummaryResponse,
    CategoryCount,
    ComplaintResponse,
    StatsResponse,
    WardCount,
)
from app.services import geo_service, storage_service, tracking_service
from app.services.yolo_service import detect_waste

router = APIRouter(prefix="/complaints", tags=["Complaints"])

ALLOWED_STATUSES = {"Pending", "In Progress", "Resolved", "Rejected"}


# ── POST / — Create complaint ────────────────────────────────────────────────

@router.post("/", response_model=ComplaintResponse, status_code=http_status.HTTP_201_CREATED)
async def create_complaint(
    reporter_name: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    reporter_phone: Optional[str] = Form(None),
    address: Optional[str] = Form(None),
    ward: Optional[str] = Form(None),
    category: Optional[str] = Form(None),
    landmark_notes: Optional[str] = Form(None),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Submit a new civic-damage complaint with an image."""

    image_bytes = await image.read()

    # ── AI analysis ───────────────────────────────────────────────────
    detection = detect_waste(image_bytes)
    ai_category = detection.get("category")
    ai_confidence = detection.get("confidence")
    ai_severity = detection.get("severity")
    bounding_boxes = detection.get("bounding_boxes")

    # Use user-supplied category if provided; otherwise fall back to AI
    resolved_category = category or ai_category or "Uncategorized"

    # ── Duplicate check ───────────────────────────────────────────────
    existing_complaints: list[Complaint] = (
        db.query(Complaint)
        .filter(Complaint.status != "Resolved", Complaint.status != "Rejected")
        .all()
    )
    duplicate = geo_service.find_nearby_duplicate(
        latitude, longitude, resolved_category, existing_complaints, radius_meters=50.0,
    )

    if duplicate is not None:
        duplicate.report_count += 1  # type: ignore[operator]
        severity_ladder = {"Low": "Medium", "Medium": "High", "High": "High"}
        duplicate.severity = severity_ladder.get(duplicate.severity or "Medium", "High")
        duplicate.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(duplicate)
        return duplicate

    # ── Upload image ──────────────────────────────────────────────────
    public_url = storage_service.upload_image(
        image_bytes,
        image.filename or "image.jpg",
        image.content_type or "image/jpeg",
    )

    # ── Create record ─────────────────────────────────────────────────
    tid = tracking_service.generate_tracking_id(db)

    complaint = Complaint(
        tracking_id=tid,
        reporter_name=reporter_name,
        reporter_phone=reporter_phone,
        category=resolved_category,
        confidence=ai_confidence,
        severity=ai_severity or "Medium",
        bounding_boxes=bounding_boxes,
        latitude=latitude,
        longitude=longitude,
        address=address,
        ward=ward,
        landmark_notes=landmark_notes,
        image_url=public_url,
        status="Pending",
        report_count=1,
        civic_points=50,
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return complaint


# ── GET / — List complaints ──────────────────────────────────────────────────

@router.get("/", response_model=List[ComplaintResponse])
def list_complaints(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    ward: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """List complaints with optional status, category, and ward filters."""
    query = db.query(Complaint)
    if status:
        query = query.filter(Complaint.status == status)
    if category:
        query = query.filter(Complaint.category == category)
    if ward:
        query = query.filter(Complaint.ward == ward)
    return query.order_by(Complaint.created_at.desc()).all()


# ── GET /track/{tracking_id} — Track complaint ──────────────────────────────

@router.get("/track/{tracking_id}", response_model=ComplaintResponse)
def track_complaint(tracking_id: str, db: Session = Depends(get_db)):
    """Look up a complaint by its tracking ID."""
    complaint = (
        db.query(Complaint).filter(Complaint.tracking_id == tracking_id).first()
    )
    if complaint is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"No complaint found with tracking ID {tracking_id}",
        )
    return complaint


# ── GET /stats — Aggregate statistics ────────────────────────────────────────

@router.get("/stats", response_model=StatsResponse)
def get_stats(db: Session = Depends(get_db)):
    """Return high-level dashboard statistics."""
    total_issues = db.query(func.count(Complaint.id)).scalar() or 0
    resolved = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.status == "Resolved")
        .scalar()
        or 0
    )
    pending = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.status == "Pending")
        .scalar()
        or 0
    )
    active_wards = (
        db.query(func.count(func.distinct(Complaint.ward)))
        .filter(Complaint.ward.isnot(None), Complaint.ward != "")
        .scalar()
        or 0
    )
    return StatsResponse(
        total_issues=total_issues,
        resolved=resolved,
        active_wards=active_wards,
        pending=pending,
    )


# ── GET /analytics/summary — Real-time Admin Command Center Analytics ───────

@router.get("/analytics/summary", response_model=AnalyticsSummaryResponse)
def get_analytics_summary(db: Session = Depends(get_db)):
    """Return detailed real-time counts, category breakdown, and ward distribution."""
    total_complaints = db.query(func.count(Complaint.id)).scalar() or 0

    status_rows = (
        db.query(Complaint.status, func.count(Complaint.id))
        .group_by(Complaint.status)
        .all()
    )
    status_counts = {row[0]: row[1] for row in status_rows}

    pending = status_counts.get("Pending", 0)
    in_progress = status_counts.get("In Progress", 0)
    resolved = status_counts.get("Resolved", 0)
    rejected = status_counts.get("Rejected", 0)
    resolved_rate = (
        round((resolved / total_complaints) * 100, 1) if total_complaints > 0 else 0.0
    )

    high_severity = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.severity == "High")
        .scalar()
        or 0
    )

    category_rows = (
        db.query(Complaint.category, func.count(Complaint.id))
        .group_by(Complaint.category)
        .order_by(func.count(Complaint.id).desc())
        .all()
    )
    category_breakdown = [
        CategoryCount(category=row[0] or "Uncategorized", count=row[1])
        for row in category_rows
    ]

    ward_rows = (
        db.query(Complaint.ward, func.count(Complaint.id))
        .filter(Complaint.ward.isnot(None), Complaint.ward != "")
        .group_by(Complaint.ward)
        .order_by(func.count(Complaint.id).desc())
        .all()
    )
    ward_distribution = [
        WardCount(ward=row[0], count=row[1]) for row in ward_rows
    ]

    return AnalyticsSummaryResponse(
        total_complaints=total_complaints,
        pending=pending,
        in_progress=in_progress,
        resolved=resolved,
        rejected=rejected,
        resolved_rate=resolved_rate,
        high_severity=high_severity,
        category_breakdown=category_breakdown,
        ward_distribution=ward_distribution,
    )


# ── PATCH /{complaint_id}/status — Admin status + Before/After upload ────────

@router.patch("/{complaint_id}/status", response_model=ComplaintResponse)
async def update_complaint_status(
    complaint_id: int,
    status: str = Form(...),
    admin_notes: Optional[str] = Form(None),
    after_image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    _admin: str = Depends(get_current_admin),
):
    """Admin-only: update complaint status, admin notes, and optional resolution proof photo."""
    if status not in ALLOWED_STATUSES:
        raise HTTPException(
            status_code=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid status '{status}'. Allowed: {', '.join(sorted(ALLOWED_STATUSES))}",
        )

    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="Complaint not found",
        )

    complaint.status = status
    if admin_notes is not None:
        complaint.admin_notes = admin_notes

    if after_image is not None and after_image.filename:
        after_bytes = await after_image.read()
        if after_bytes:
            complaint.after_image_url = storage_service.upload_image(
                after_bytes,
                after_image.filename,
                after_image.content_type or "image/jpeg",
            )

    complaint.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(complaint)
    return complaint
