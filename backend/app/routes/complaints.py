"""
Hardened Complaint CRUD, tracking, analytics, audit logging, and CSV export routes.
"""
from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status as http_status
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import (
    get_current_admin,
    get_optional_admin,
    mask_phone,
    rate_limit_complaint_submission,
    sanitize_csv_cell,
    sanitize_text,
)
from app.database import get_db
from app.models import AuditLog, Complaint
from app.schemas import (
    AnalyticsSummaryResponse,
    CategoryCount,
    ComplaintCreate,
    ComplaintResponse,
    ComplaintStatusUpdate,
    DemoSeedResponse,
    StatsResponse,
    WardCount,
    WardResolutionProgress,
)
from app.services import geo_service, storage_service, tracking_service
from app.services.yolo_service import detect_waste
from app.utils.cache import app_cache, invalidate_complaint_caches
from app.utils.file_security import read_and_sanitize_image

router = APIRouter(prefix="/complaints", tags=["Complaints"])

SLA_HOURS = 48


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Normalize naive datetimes from DB/SQLite to UTC-aware."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _compute_is_sla_breached(complaint: Complaint, now: Optional[datetime] = None) -> bool:
    """Return True if an unresolved complaint (Pending / In Progress) is older than 48 hours."""
    if complaint.status in ("Resolved", "Rejected"):
        return False
    created = _ensure_utc(complaint.created_at)
    if created is None:
        return False
    ref_now = now or datetime.now(timezone.utc)
    return (ref_now - created) > timedelta(hours=SLA_HOURS)


def _serialize_complaint(
    complaint: Complaint,
    now: Optional[datetime] = None,
    mask_pii: bool = False,
) -> ComplaintResponse:
    """Serialize ORM Complaint to ComplaintResponse with SLA flag and optional PII masking."""
    resp = ComplaintResponse.model_validate(complaint)
    resp.is_sla_breached = _compute_is_sla_breached(complaint, now=now)
    if mask_pii:
        resp.reporter_phone = mask_phone(resp.reporter_phone)
    return resp


def _record_audit(
    db: Session,
    *,
    complaint_id: Optional[int],
    tracking_id: Optional[str],
    action: str,
    actor: str,
    old_status: Optional[str] = None,
    new_status: Optional[str] = None,
    details: Optional[str] = None,
) -> None:
    """Append an entry to the tamper-evident audit_logs table."""
    db.add(
        AuditLog(
            complaint_id=complaint_id,
            tracking_id=tracking_id,
            action=action,
            actor=actor,
            old_status=old_status,
            new_status=new_status,
            details=sanitize_text(details, max_length=500),
        )
    )


def _apply_complaint_filters(
    db: Session,
    status: Optional[str] = None,
    category: Optional[str] = None,
    ward: Optional[str] = None,
) -> List[Complaint]:
    """Query complaints ordered newest-first with sanitized optional filters."""
    query = db.query(Complaint)
    s_status = sanitize_text(status, max_length=30)
    s_cat = sanitize_text(category, max_length=50)
    s_ward = sanitize_text(ward, max_length=50)
    if s_status:
        query = query.filter(Complaint.status == s_status)
    if s_cat:
        query = query.filter(Complaint.category == s_cat)
    if s_ward:
        query = query.filter(Complaint.ward == s_ward)
    return query.order_by(Complaint.created_at.desc()).all()


# ── POST / — Create complaint with strict validation, EXIF strip & audit ────

@router.post(
    "/",
    response_model=ComplaintResponse,
    status_code=http_status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_complaint_submission)],
)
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
    """Submit a civic-damage complaint with binary validation, XSS sanitization & 50m dedup."""
    try:
        validated = ComplaintCreate(
            reporter_name=reporter_name,
            reporter_phone=reporter_phone,
            latitude=latitude,
            longitude=longitude,
            address=address,
            ward=ward,
            category=category,
            landmark_notes=landmark_notes,
        )
    except ValidationError as exc:
        raise HTTPException(
            status_code=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors()[0].get("msg", "Invalid complaint input."),
        ) from exc

    clean_bytes, safe_filename, safe_mime = await read_and_sanitize_image(image)

    # ── AI analysis ───────────────────────────────────────────────────
    detection = detect_waste(clean_bytes)
    ai_category = detection.get("category")
    ai_confidence = detection.get("confidence")
    ai_severity = detection.get("severity")
    bounding_boxes = detection.get("bounding_boxes")

    resolved_category = validated.category or ai_category or "Other"

    # ── Geo-duplicate detection within ~50 meters ─────────────────────
    active_complaints: list[Complaint] = (
        db.query(Complaint)
        .filter(Complaint.status.in_(["Pending", "In Progress"]))
        .all()
    )
    duplicate = geo_service.find_nearby_duplicate(
        validated.latitude,
        validated.longitude,
        resolved_category,
        active_complaints,
        radius_meters=50.0,
    )

    if duplicate is not None:
        old_sev = duplicate.severity
        new_count = (duplicate.report_count or 1) + 1
        duplicate.report_count = new_count
        if new_count >= 3:
            duplicate.severity = "High"
        elif duplicate.severity == "Low":
            duplicate.severity = "Medium"
        duplicate.updated_at = datetime.now(timezone.utc)

        _record_audit(
            db,
            complaint_id=duplicate.id,
            tracking_id=duplicate.tracking_id,
            action="DUPLICATE_MERGED",
            actor="citizen",
            old_status=duplicate.status,
            new_status=duplicate.status,
            details=f"Report count incremented to {new_count}; severity {old_sev} -> {duplicate.severity}",
        )
        db.commit()
        db.refresh(duplicate)
        invalidate_complaint_caches()
        return _serialize_complaint(duplicate, mask_pii=True)

    # ── Upload EXIF-stripped image ────────────────────────────────────
    public_url = storage_service.upload_image(
        clean_bytes,
        safe_filename,
        safe_mime,
    )

    # ── Create record + AuditLog ──────────────────────────────────────
    tid = tracking_service.generate_tracking_id(db)

    complaint = Complaint(
        tracking_id=tid,
        reporter_name=validated.reporter_name,
        reporter_phone=validated.reporter_phone,
        category=resolved_category,
        confidence=ai_confidence,
        severity=ai_severity or "Medium",
        bounding_boxes=bounding_boxes,
        latitude=validated.latitude,
        longitude=validated.longitude,
        address=validated.address,
        ward=validated.ward,
        landmark_notes=validated.landmark_notes,
        image_url=public_url,
        status="Pending",
        report_count=1,
        civic_points=50,
    )
    db.add(complaint)
    db.flush()

    _record_audit(
        db,
        complaint_id=complaint.id,
        tracking_id=complaint.tracking_id,
        action="CREATED",
        actor="citizen",
        old_status=None,
        new_status="Pending",
        details=f"Category={resolved_category}, Ward={validated.ward or 'N/A'}",
    )
    db.commit()
    db.refresh(complaint)
    invalidate_complaint_caches()
    return _serialize_complaint(complaint, mask_pii=True)


# ── GET / — List complaints (unmasked only for authenticated Admin JWT) ──────

@router.get("/", response_model=List[ComplaintResponse])
def list_complaints(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    ward: Optional[str] = Query(None),
    overdue_only: bool = Query(False),
    db: Session = Depends(get_db),
    admin_user: Optional[str] = Depends(get_optional_admin),
):
    """List complaints. Full PII is returned only to authenticated Admin JWT requests."""
    now = datetime.now(timezone.utc)
    rows = _apply_complaint_filters(db, status=status, category=category, ward=ward)
    mask_pii = admin_user is None
    serialized = [_serialize_complaint(c, now=now, mask_pii=mask_pii) for c in rows]
    if overdue_only:
        serialized = [item for item in serialized if item.is_sla_breached]
    return serialized


# ── GET /export/csv — Admin-protected CSV download with formula-injection guard

@router.get("/export/csv")
def export_complaints_csv(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    ward: Optional[str] = Query(None),
    overdue_only: bool = Query(False),
    db: Session = Depends(get_db),
    _admin: str = Depends(get_current_admin),
):
    """Admin-only: stream a formula-safe downloadable CSV report of filtered complaints."""
    now = datetime.now(timezone.utc)
    rows = _apply_complaint_filters(db, status=status, category=category, ward=ward)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Tracking ID",
        "Category",
        "Severity",
        "Status",
        "Ward",
        "Address",
        "Latitude",
        "Longitude",
        "Report Count",
        "SLA Breached",
        "Created At",
        "Resolved At",
    ])

    for c in rows:
        is_breached = _compute_is_sla_breached(c, now=now)
        if overdue_only and not is_breached:
            continue
        created_str = c.created_at.strftime("%Y-%m-%d %H:%M UTC") if c.created_at else ""
        resolved_str = (
            c.updated_at.strftime("%Y-%m-%d %H:%M UTC")
            if c.status == "Resolved" and c.updated_at
            else ""
        )
        writer.writerow([
            sanitize_csv_cell(c.tracking_id),
            sanitize_csv_cell(c.category),
            sanitize_csv_cell(c.severity or "Medium"),
            sanitize_csv_cell(c.status),
            sanitize_csv_cell(c.ward or ""),
            sanitize_csv_cell(c.address or ""),
            sanitize_csv_cell(f"{c.latitude:.6f}"),
            sanitize_csv_cell(f"{c.longitude:.6f}"),
            sanitize_csv_cell(c.report_count or 1),
            sanitize_csv_cell("Yes" if is_breached else "No"),
            sanitize_csv_cell(created_str),
            sanitize_csv_cell(resolved_str),
        ])

    output.seek(0)
    headers = {
        "Content-Disposition": 'attachment; filename="swachhcheck_municipal_report.csv"'
    }
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv", headers=headers)


# ── GET /track/{tracking_id} — Public complaint tracking (PII masked) ────────

@router.get("/track/{tracking_id}", response_model=ComplaintResponse)
def track_complaint(tracking_id: str, db: Session = Depends(get_db)):
    """Public tracking lookup by tracking ID — always masks reporter_phone."""
    clean_tid = sanitize_text(tracking_id, max_length=30)
    if not clean_tid:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Invalid tracking ID.",
        )
    complaint = (
        db.query(Complaint).filter(Complaint.tracking_id == clean_tid).first()
    )
    if complaint is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"No complaint found with tracking ID {clean_tid}",
        )
    return _serialize_complaint(complaint, mask_pii=True)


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
    """Return cached real-time counts, SLA metrics, avg resolution hours, and breakdowns."""
    cache_key = "complaints:analytics:summary"
    cached = app_cache.get(cache_key)
    if cached is not None:
        return cached

    now = datetime.now(timezone.utc)
    all_complaints: list[Complaint] = db.query(Complaint).all()
    total_complaints = len(all_complaints)

    pending = 0
    in_progress = 0
    resolved = 0
    rejected = 0
    high_severity = 0
    sla_breached_count = 0
    resolution_durations: list[float] = []

    category_counts: dict[str, int] = defaultdict(int)
    ward_counts: dict[str, int] = defaultdict(int)
    ward_status: dict[str, dict[str, int]] = defaultdict(
        lambda: {"pending": 0, "in_progress": 0, "resolved": 0, "total": 0}
    )

    for c in all_complaints:
        if c.status == "Pending":
            pending += 1
        elif c.status == "In Progress":
            in_progress += 1
        elif c.status == "Resolved":
            resolved += 1
            created = _ensure_utc(c.created_at)
            updated = _ensure_utc(c.updated_at)
            if created and updated and updated >= created:
                resolution_durations.append((updated - created).total_seconds() / 3600.0)
        elif c.status == "Rejected":
            rejected += 1

        if c.severity == "High":
            high_severity += 1

        if _compute_is_sla_breached(c, now=now):
            sla_breached_count += 1

        cat_label = c.category or "Other"
        category_counts[cat_label] += 1

        if c.ward:
            ward_counts[c.ward] += 1
            ws = ward_status[c.ward]
            ws["total"] += 1
            if c.status == "Pending":
                ws["pending"] += 1
            elif c.status == "In Progress":
                ws["in_progress"] += 1
            elif c.status == "Resolved":
                ws["resolved"] += 1

    resolved_rate = (
        round((resolved / total_complaints) * 100, 1) if total_complaints > 0 else 0.0
    )
    avg_resolution_hours = (
        round(sum(resolution_durations) / len(resolution_durations), 1)
        if resolution_durations
        else 0.0
    )

    category_breakdown = [
        CategoryCount(category=cat, count=cnt)
        for cat, cnt in sorted(category_counts.items(), key=lambda x: x[1], reverse=True)
    ]
    ward_distribution = [
        WardCount(ward=w, count=cnt)
        for w, cnt in sorted(ward_counts.items(), key=lambda x: x[1], reverse=True)
    ]
    ward_resolution_breakdown = [
        WardResolutionProgress(
            ward=w,
            pending=vals["pending"],
            in_progress=vals["in_progress"],
            resolved=vals["resolved"],
            unresolved=vals["pending"] + vals["in_progress"],
            total=vals["total"],
        )
        for w, vals in sorted(ward_status.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    summary_resp = AnalyticsSummaryResponse(
        total_complaints=total_complaints,
        pending=pending,
        in_progress=in_progress,
        resolved=resolved,
        rejected=rejected,
        pending_count=pending,
        in_progress_count=in_progress,
        resolved_count=resolved,
        resolved_rate=resolved_rate,
        high_severity=high_severity,
        high_severity_count=high_severity,
        sla_breached_count=sla_breached_count,
        avg_resolution_hours=avg_resolution_hours,
        category_breakdown=category_breakdown,
        by_category=category_breakdown,
        ward_distribution=ward_distribution,
        ward_resolution_breakdown=ward_resolution_breakdown,
        by_ward=ward_resolution_breakdown,
    )
    app_cache.set(cache_key, summary_resp, ttl_seconds=20.0)
    return summary_resp


# ── POST /seed-demo — Idempotent Demo Data Seeder (Admin only) ───────────────

@router.post("/seed-demo", response_model=DemoSeedResponse)
def seed_demo_complaints(
    db: Session = Depends(get_db),
    admin_user: str = Depends(get_current_admin),
):
    """Admin-only: insert 6 realistic sample civic complaints idempotently for live demos."""
    now = datetime.now(timezone.utc)
    demo_records = [
        {
            "tracking_id": "SWC-DEMO-0001",
            "reporter_name": "Aarav Sharma",
            "reporter_phone": "+91 98110 22301",
            "category": "Pothole",
            "confidence": 0.91,
            "severity": "High",
            "latitude": 28.6315,
            "longitude": 77.2167,
            "address": "Outer Circle, Block B, Connaught Place",
            "ward": "Ward 14",
            "status": "Pending",
            "report_count": 4,
            "civic_points": 50,
            "landmark_notes": "Deep crater near bus bay causing traffic slowdown.",
            "created_at": now - timedelta(hours=62),
            "updated_at": now - timedelta(hours=12),
        },
        {
            "tracking_id": "SWC-DEMO-0002",
            "reporter_name": "Priya Nair",
            "reporter_phone": "+91 98201 44512",
            "category": "Garbage",
            "confidence": 0.88,
            "severity": "High",
            "latitude": 28.6519,
            "longitude": 77.1905,
            "address": "Ajmal Khan Road Market Corner, Karol Bagh",
            "ward": "Ward 7",
            "status": "In Progress",
            "report_count": 3,
            "civic_points": 50,
            "landmark_notes": "Overflowing construction debris and mixed waste heap.",
            "admin_notes": "Sanitation crew dispatched with tipper truck.",
            "created_at": now - timedelta(hours=54),
            "updated_at": now - timedelta(hours=3),
        },
        {
            "tracking_id": "SWC-DEMO-0003",
            "reporter_name": "Rohan Verma",
            "reporter_phone": "+91 98730 11904",
            "category": "Road Crack",
            "confidence": 0.84,
            "severity": "Medium",
            "latitude": 28.5245,
            "longitude": 77.2066,
            "address": "Press Enclave Marg, Saket",
            "ward": "Ward 22",
            "status": "Resolved",
            "report_count": 1,
            "civic_points": 50,
            "landmark_notes": "Longitudinal asphalt fissure near metro gate 2.",
            "admin_notes": "Bitumen crack sealing completed and verified.",
            "created_at": now - timedelta(hours=36),
            "updated_at": now - timedelta(hours=18),
        },
        {
            "tracking_id": "SWC-DEMO-0004",
            "reporter_name": "Sneha Kulkarni",
            "reporter_phone": "+91 98182 77823",
            "category": "Streetlight",
            "confidence": 0.82,
            "severity": "Medium",
            "latitude": 28.5677,
            "longitude": 77.2433,
            "address": "Central Market Lane 4, Lajpat Nagar II",
            "ward": "Ward 11",
            "status": "Pending",
            "report_count": 2,
            "civic_points": 50,
            "landmark_notes": "Two consecutive LED poles flickering/unlit at night.",
            "created_at": now - timedelta(hours=20),
            "updated_at": now - timedelta(hours=20),
        },
        {
            "tracking_id": "SWC-DEMO-0005",
            "reporter_name": "Vikramjeet Singh",
            "reporter_phone": "+91 98991 33490",
            "category": "Garbage",
            "confidence": 0.89,
            "severity": "Medium",
            "latitude": 28.6289,
            "longitude": 77.2191,
            "address": "Janpath Service Lane, New Delhi",
            "ward": "Ward 14",
            "status": "Resolved",
            "report_count": 2,
            "civic_points": 50,
            "landmark_notes": "Plastic litter and dry leaf pile cleared.",
            "admin_notes": "Area swept clean and bin emptied.",
            "created_at": now - timedelta(hours=28),
            "updated_at": now - timedelta(hours=16),
        },
        {
            "tracking_id": "SWC-DEMO-0006",
            "reporter_name": "Ananya Gupta",
            "reporter_phone": "+91 98104 66218",
            "category": "Pothole",
            "confidence": 0.86,
            "severity": "High",
            "latitude": 28.5701,
            "longitude": 77.2408,
            "address": "Ring Road Approach, Lajpat Nagar",
            "ward": "Ward 11",
            "status": "In Progress",
            "report_count": 3,
            "civic_points": 50,
            "landmark_notes": "Water-filled road depression near pedestrian crossing.",
            "admin_notes": "Cold-mix asphalt patching team en route.",
            "created_at": now - timedelta(hours=14),
            "updated_at": now - timedelta(hours=2),
        },
    ]

    existing_ids = {
        row[0]
        for row in db.query(Complaint.tracking_id)
        .filter(Complaint.tracking_id.in_([r["tracking_id"] for r in demo_records]))
        .all()
    }

    inserted = 0
    skipped = 0
    for rec in demo_records:
        if rec["tracking_id"] in existing_ids:
            skipped += 1
            continue
        c = Complaint(**rec)
        db.add(c)
        db.flush()
        _record_audit(
            db,
            complaint_id=c.id,
            tracking_id=c.tracking_id,
            action="DEMO_SEEDED",
            actor=admin_user,
            old_status=None,
            new_status=c.status,
            details=f"Seeded demo {c.category} in {c.ward}",
        )
        inserted += 1

    if inserted > 0:
        db.commit()
        invalidate_complaint_caches()

    return DemoSeedResponse(
        inserted=inserted,
        skipped=skipped,
        message=f"Loaded {inserted} demo complaint(s) ({skipped} already present).",
    )


# ── PATCH /{complaint_id}/status — Admin status + EXIF-stripped After photo ──

@router.patch("/{complaint_id}/status", response_model=ComplaintResponse)
async def update_complaint_status(
    complaint_id: int,
    status: str = Form(...),
    admin_notes: Optional[str] = Form(None),
    after_image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    admin_user: str = Depends(get_current_admin),
):
    """Admin-only: update complaint status, sanitized admin notes, and optional cleanup proof."""
    try:
        validated = ComplaintStatusUpdate(status=status, admin_notes=admin_notes)
    except ValidationError as exc:
        raise HTTPException(
            status_code=http_status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors()[0].get("msg", "Invalid status update payload."),
        ) from exc

    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="Complaint not found",
        )

    old_status = complaint.status
    complaint.status = validated.status
    if admin_notes is not None:
        complaint.admin_notes = validated.admin_notes

    after_uploaded = False
    if after_image is not None and after_image.filename:
        clean_bytes, safe_name, safe_mime = await read_and_sanitize_image(after_image)
        complaint.after_image_url = storage_service.upload_image(
            clean_bytes,
            safe_name,
            safe_mime,
        )
        after_uploaded = True

    complaint.updated_at = datetime.now(timezone.utc)

    _record_audit(
        db,
        complaint_id=complaint.id,
        tracking_id=complaint.tracking_id,
        action="STATUS_UPDATED",
        actor=admin_user,
        old_status=old_status,
        new_status=validated.status,
        details=f"after_image_uploaded={after_uploaded}",
    )

    db.commit()
    db.refresh(complaint)
    invalidate_complaint_caches()
    return _serialize_complaint(complaint, mask_pii=False)
