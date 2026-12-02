"""
AI analysis preview endpoint — no database interaction.
"""
from __future__ import annotations

from fastapi import APIRouter, File, UploadFile

from app.schemas import AIAnalyzeResponse
from app.services.yolo_service import detect_waste

router = APIRouter(prefix="/ai", tags=["AI"])


@router.post("/analyze", response_model=AIAnalyzeResponse)
async def analyze_image(image: UploadFile = File(...)):
    """Run YOLO detection on the uploaded image and return the results.

    This is a stateless preview — nothing is saved to the database.
    """
    image_bytes = await image.read()
    result = detect_waste(image_bytes)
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
