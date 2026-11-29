"""
Complaint CRUD and tracking routes.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Complaint
from app.routes.auth import get_current_admin
from app.schemas import ComplaintResponse, ComplaintStatusUpdate, StatsResponse
from app.services import geo_service, storage_service, tracking_service
from app.services.yolo_service import detect_waste

router = APIRouter(prefix="/complaints", tags=["Complaints"])


# ── POST / — Create complaint ────────────────────────────────────────────────

@router.post("/", response_model=ComplaintResponse, status_code=status.HTTP_201_CREATED)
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
        # Escalate severity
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
    status_filter: Optional[str] = None,
    category: Optional[str] = None,
    ward: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """List complaints with optional filters."""
    query = db.query(Complaint)
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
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
            status_code=status.HTTP_404_NOT_FOUND,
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
        .filter(Complaint.ward.isnot(None))
        .scalar()
        or 0
    )
    return StatsResponse(
        total_issues=total_issues,
        resolved=resolved,
        active_wards=active_wards,
        pending=pending,
    )


# ── PATCH /{complaint_id}/status — Admin status update ───────────────────────

@router.patch("/{complaint_id}/status", response_model=ComplaintResponse)
def update_complaint_status(
    complaint_id: int,
    body: ComplaintStatusUpdate,
    db: Session = Depends(get_db),
    _admin: str = Depends(get_current_admin),
):
    """Admin-only: update the status of a complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Complaint not found",
        )
    complaint.status = body.status
    complaint.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(complaint)
    return complaint
