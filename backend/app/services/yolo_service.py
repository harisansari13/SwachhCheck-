"""OpenCV CLAHE preprocessing and YOLOv8 waste detection service."""

import os
from functools import lru_cache
from typing import Any, Dict

import cv2
import numpy as np
from ultralytics import YOLO

WEIGHTS_PATH = os.getenv("YOLO_WEIGHTS_PATH", "weights/best.pt")


@lru_cache(maxsize=1)
def _load_model() -> YOLO | None:
    """Load YOLOv8 weights once if present on disk."""
    if not os.path.exists(WEIGHTS_PATH):
        return None
    return YOLO(WEIGHTS_PATH)


def apply_clahe(image_bgr: np.ndarray) -> np.ndarray:
    """Enhance local contrast on the luminance channel using OpenCV CLAHE."""
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced_l = clahe.apply(l_channel)
    merged = cv2.merge((enhanced_l, a_channel, b_channel))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def detect_waste(image_bytes: bytes, conf_threshold: float = 0.25) -> Dict[str, Any]:
    """Decode image bytes, apply CLAHE, and run YOLOv8 inference."""
    np_buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    image_bgr = cv2.imdecode(np_buffer, cv2.IMREAD_COLOR)
    if image_bgr is None:
        return {"detected": False, "label": None, "confidence": None}

    enhanced = apply_clahe(image_bgr)
    model = _load_model()
    if model is None:
        return {"detected": False, "label": "model_not_loaded", "confidence": 0.0}

    results = model.predict(enhanced, conf=conf_threshold, verbose=False)
    if not results or len(results[0].boxes) == 0:
        return {"detected": False, "label": None, "confidence": 0.0}

    top_box = max(results[0].boxes, key=lambda box: float(box.conf[0]))
    class_id = int(top_box.cls[0])
    return {
        "detected": True,
        "label": results[0].names.get(class_id, str(class_id)),
        "confidence": round(float(top_box.conf[0]), 4),
    }
