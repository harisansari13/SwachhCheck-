"""
AI analysis preview endpoint — rate-limited, binary-validated, EXIF-stripped.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, UploadFile

from app.core.security import rate_limit_ai_analysis
from app.schemas import AIAnalyzeResponse
from app.services.yolo_service import detect_waste
from app.utils.file_security import read_and_sanitize_image

router = APIRouter(prefix="/ai", tags=["AI"])


@router.post(
    "/analyze",
    response_model=AIAnalyzeResponse,
    dependencies=[Depends(rate_limit_ai_analysis)],
)
async def analyze_image(image: UploadFile = File(...)):
    """Validate uploaded image bytes, strip EXIF, and run YOLOv8 + ground-plane detection."""
    clean_bytes, _safe_name, _safe_mime = await read_and_sanitize_image(image)
    result = detect_waste(clean_bytes)
    return AIAnalyzeResponse(
        detected=result["detected"],
        category=result.get("category"),
        confidence=result.get("confidence"),
        severity=result.get("severity"),
        inference_time_ms=result.get("inference_time_ms"),
        image_width=result.get("image_width"),
        image_height=result.get("image_height"),
        detections=result.get("detections"),
        bounding_boxes=result.get("bounding_boxes"),
    )
