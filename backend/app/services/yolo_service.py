"""
YOLO-based waste / civic-damage detection service with CLAHE enhancement
and environmental heuristic fallback for Indian street scenes.
"""
from __future__ import annotations

import os
import time
from functools import lru_cache
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from dotenv import load_dotenv

load_dotenv()

MODEL_PATH: str = os.getenv("MODEL_PATH", "weights/best.pt")
DEFAULT_CONF_THRESHOLD: float = float(os.getenv("YOLO_CONF_THRESHOLD", "0.15"))

CATEGORY_MAP: Dict[str, str] = {
    "pothole": "Pothole",
    "potholes": "Pothole",
    "road_crack": "Road Crack",
    "road crack": "Road Crack",
    "crack": "Road Crack",
    "cracks": "Road Crack",
    "garbage": "Garbage",
    "trash": "Garbage",
    "waste": "Garbage",
    "litter": "Garbage",
    "debris": "Garbage",
    "rubble": "Garbage",
    "dump": "Garbage",
    "broken_drain": "Broken Drain",
    "broken drain": "Broken Drain",
    "drain": "Broken Drain",
    "street_light": "Street Light",
    "street light": "Street Light",
    "streetlight": "Street Light",
    "water_logging": "Water Logging",
    "water logging": "Water Logging",
    "waterlogging": "Water Logging",
}


def normalize_category(raw_label: Optional[str]) -> str:
    """Normalize raw model/heuristic labels into standardized Title-Case categories."""
    if not raw_label:
        return "Garbage"
    cleaned = raw_label.strip().lower().replace("-", "_")
    if cleaned in CATEGORY_MAP:
        return CATEGORY_MAP[cleaned]
    for key, mapped in CATEGORY_MAP.items():
        if key in cleaned:
            return mapped
    return cleaned.replace("_", " ").title()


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


def _severity_from_confidence(conf: float) -> str:
    if conf < 0.45:
        return "Low"
    if conf < 0.72:
        return "Medium"
    return "High"


def _heuristic_environmental_fallback(image_bgr: np.ndarray) -> Dict[str, Any]:
    """Classify outdoor clutter/debris vs. road surface damage when ML returns 0 boxes."""
    h, w = image_bgr.shape[:2]
    resized = cv2.resize(image_bgr, (320, 240))
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    # Texture, edge density, and colour variation metrics
    edges = cv2.Canny(gray, 60, 160)
    edge_density = float(np.mean(edges > 0))
    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    sat_mean = float(np.mean(hsv[:, :, 1]))
    sat_std = float(np.std(hsv[:, :, 1]))
    val_std = float(np.std(hsv[:, :, 2]))

    # Detect largest high-contrast foreground region for bounding-box highlight
    blurred = cv2.GaussianBlur(gray, (7, 7), 0)
    thresh = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 21, 5
    )
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    significant_contours = [c for c in contours if cv2.contourArea(c) > 80]

    # Default ROI box covering central foreground region
    rx1, ry1, rx2, ry2 = 0.14, 0.22, 0.86, 0.86
    if significant_contours:
        largest = max(significant_contours, key=cv2.contourArea)
        bx, by, bw, bh = cv2.boundingRect(largest)
        if bw * bh > (320 * 240 * 0.04):
            rx1 = round(max(0.05, bx / 320.0), 4)
            ry1 = round(max(0.05, by / 240.0), 4)
            rx2 = round(min(0.95, (bx + bw) / 320.0), 4)
            ry2 = round(min(0.95, (by + bh) / 240.0), 4)

    # Heuristic decision:
    # - Warm / colourful / cluttered scenes (construction debris, gravel, garbage heaps) -> Garbage
    # - Low-saturation asphalt with sharp linear edges -> Road Crack
    # - Low-saturation asphalt with strong dark pit contrast -> Pothole
    is_asphalt_gray = sat_mean < 42.0 and sat_std < 30.0
    if not is_asphalt_gray or len(significant_contours) >= 18:
        category = "Garbage"
        conf = round(min(0.68, 0.44 + min(edge_density, 0.25) * 0.8), 4)
    elif edge_density > 0.11 and lap_var > 220:
        category = "Road Crack"
        conf = round(min(0.64, 0.42 + edge_density * 0.6), 4)
    elif val_std > 45:
        category = "Pothole"
        conf = round(min(0.62, 0.40 + (val_std / 255.0) * 0.4), 4)
    else:
        category = "Garbage"
        conf = 0.45

    return {
        "detected": True,
        "category": category,
        "confidence": conf,
        "severity": _severity_from_confidence(conf),
        "bounding_boxes": [
            {
                "x1": rx1,
                "y1": ry1,
                "x2": rx2,
                "y2": ry2,
                "label": category,
                "conf": conf,
            }
        ],
    }


def detect_waste(
    image_bytes: bytes,
    conf_threshold: float = DEFAULT_CONF_THRESHOLD,
) -> Dict[str, Any]:
    """Run CLAHE + YOLOv8 inference with environmental heuristic fallback."""
    t_start = time.perf_counter()

    # Decode image bytes → BGR numpy array
    np_arr = np.frombuffer(image_bytes, np.uint8)
    image_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if image_bgr is None:
        return {
            "detected": False,
            "category": "Garbage",
            "confidence": 0.0,
            "severity": "Low",
            "inference_time_ms": 0.0,
            "bounding_boxes": [],
        }

    # Pre-process with OpenCV CLAHE for low-light & street-clutter clarity
    enhanced = apply_clahe(image_bgr)

    model = _load_model()
    boxes = None
    if model is not None:
        results = model.predict(enhanced, imgsz=640, conf=conf_threshold, verbose=False)
        if results:
            boxes = results[0].boxes

    if boxes is None or len(boxes) == 0:
        fallback = _heuristic_environmental_fallback(enhanced)
        inference_ms = round((time.perf_counter() - t_start) * 1000, 1)
        fallback["inference_time_ms"] = inference_ms
        return fallback

    h, w = enhanced.shape[:2]
    bounding_boxes: List[Dict[str, Any]] = []
    best_conf: float = 0.0
    best_category: str = "Garbage"

    for box in boxes:
        conf_val = float(box.conf[0])
        cls_id = int(box.cls[0])
        raw_label = model.names.get(cls_id, f"class_{cls_id}")
        normalized_label = normalize_category(raw_label)
        x1, y1, x2, y2 = box.xyxy[0].tolist()
        bounding_boxes.append(
            {
                "x1": round(x1 / w, 4),
                "y1": round(y1 / h, 4),
                "x2": round(x2 / w, 4),
                "y2": round(y2 / h, 4),
                "label": normalized_label,
                "conf": round(conf_val, 4),
            }
        )
        if conf_val > best_conf:
            best_conf = conf_val
            best_category = normalized_label

    inference_ms = round((time.perf_counter() - t_start) * 1000, 1)
    return {
        "detected": True,
        "category": best_category,
        "confidence": round(best_conf, 4),
        "severity": _severity_from_confidence(best_conf),
        "inference_time_ms": inference_ms,
        "bounding_boxes": bounding_boxes,
    }
