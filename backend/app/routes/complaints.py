"""Complaint reporting, listing, and status update routes."""

from typing import List
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Complaint
from app.routes.auth import get_current_admin
from app.schemas import ComplaintResponse, ComplaintStatusUpdate
from app.services.geo_service import find_nearby_duplicate
from app.services.yolo_service import detect_waste

router = APIRouter(prefix="/complaints", tags=["Complaints"])


@router.post("/", response_model=ComplaintResponse, status_code=status.HTTP_201_CREATED)
async def create_complaint(
    title: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    description: str | None = Form(None),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Submit a new waste complaint after duplicate geo-check and YOLOv8 verification."""
    existing = db.query(Complaint).filter(Complaint.status != "resolved").all()
    duplicate = find_nearby_duplicate(latitude, longitude, existing)
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A similar complaint (#{duplicate.id}) is already reported nearby.",
        )

    image_bytes = await image.read()
    detection = detect_waste(image_bytes)

    complaint = Complaint(
        title=title,
        description=description,
        latitude=latitude,
        longitude=longitude,
        detected_class=detection.get("label"),
        confidence=detection.get("confidence"),
        status="pending",
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return complaint


@router.get("/", response_model=List[ComplaintResponse])
def list_complaints(db: Session = Depends(get_db)):
    """Return all complaints ordered by newest first."""
    return db.query(Complaint).order_by(Complaint.created_at.desc()).all()


@router.patch("/{complaint_id}/status", response_model=ComplaintResponse)
def update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdate,
    db: Session = Depends(get_db),
    _admin: str = Depends(get_current_admin),
):
    """Update complaint status (admin only)."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Complaint not found.",
        )

    complaint.status = payload.status
    db.commit()
    db.refresh(complaint)
    return complaint
