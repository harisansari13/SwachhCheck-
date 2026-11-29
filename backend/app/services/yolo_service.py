"""
YOLO-based waste / civic-damage detection service.
"""
from __future__ import annotations

import os
import time
from functools import lru_cache
from typing import Any, Dict, Optional

import cv2
import numpy as np
from dotenv import load_dotenv

load_dotenv()

MODEL_PATH: str = os.getenv("MODEL_PATH", "weights/best.pt")


@lru_cache(maxsize=1)
def _load_model():
    """Load and cache the YOLO model. Returns None if loading fails."""
    try:
        from ultralytics import YOLO

        model = YOLO(MODEL_PATH)
        return model
    except Exception as exc:  # noqa: BLE001
        print(f"[yolo_service] Failed to load model from {MODEL_PATH}: {exc}")
        return None


def apply_clahe(image_bgr: np.ndarray) -> np.ndarray:
    """Apply CLAHE on the L channel of the LAB colour space."""
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_channel)
    merged = cv2.merge([l_enhanced, a_channel, b_channel])
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def detect_waste(
    image_bytes: bytes,
    conf_threshold: float = 0.25,
) -> Dict[str, Any]:
    """Run YOLO inference on raw image bytes and return detection results."""
    model = _load_model()
    if model is None:
        return {
            "detected": False,
            "category": None,
            "confidence": None,
            "severity": None,
            "inference_time_ms": 0.0,
            "bounding_boxes": [],
        }

    # Decode image bytes → BGR numpy array
    np_arr = np.frombuffer(image_bytes, np.uint8)
    image_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if image_bgr is None:
        return {
            "detected": False,
            "category": None,
            "confidence": None,
            "severity": None,
            "inference_time_ms": 0.0,
            "bounding_boxes": [],
        }

    # Pre-process
    enhanced = apply_clahe(image_bgr)

    # Inference
    t_start = time.perf_counter()
    results = model.predict(enhanced, imgsz=640, conf=conf_threshold, verbose=False)
    t_end = time.perf_counter()
    inference_ms = round((t_end - t_start) * 1000, 1)

    # Parse results
    boxes = results[0].boxes
    if boxes is None or len(boxes) == 0:
        return {
            "detected": False,
            "category": None,
            "confidence": None,
            "severity": None,
            "inference_time_ms": inference_ms,
            "bounding_boxes": [],
        }

    h, w = enhanced.shape[:2]
    bounding_boxes = []
    best_conf: float = 0.0
    best_category: Optional[str] = None

    for box in boxes:
        conf_val = float(box.conf[0])
        cls_id = int(box.cls[0])
        label = model.names.get(cls_id, f"class_{cls_id}")
        x1, y1, x2, y2 = box.xyxy[0].tolist()
        bounding_boxes.append(
            {
                "x1": round(x1 / w, 4),
                "y1": round(y1 / h, 4),
                "x2": round(x2 / w, 4),
                "y2": round(y2 / h, 4),
                "label": label,
                "conf": round(conf_val, 4),
            }
        )
        if conf_val > best_conf:
            best_conf = conf_val
            best_category = label

    # Determine severity based on highest confidence
    if best_conf < 0.5:
        severity = "Low"
    elif best_conf < 0.75:
        severity = "Medium"
    else:
        severity = "High"

    return {
        "detected": True,
        "category": best_category,
        "confidence": round(best_conf, 4),
        "severity": severity,
        "inference_time_ms": inference_ms,
        "bounding_boxes": bounding_boxes,
    }
