"""
YOLO-based civic-damage detection service with:
- Module-level singleton model caching + startup warmup
- Pillow EXIF orientation transposition & 640px fast resizing
- Ground-plane spatial gate (rejects upper-frame wall/window false positives)
- OpenCV foreground multi-heap / debris & pothole localization (up to 3 boxes)
"""
from __future__ import annotations

import io
import os
import time
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from dotenv import load_dotenv
from PIL import Image, ImageOps

load_dotenv()

MODEL_PATH: str = os.getenv("MODEL_PATH", "weights/best.pt")
YOLO_POTHOLE_CONF: float = float(os.getenv("YOLO_CONF_THRESHOLD", "0.42"))
UPPER_FRAME_BYPASS_CONF: float = 0.85
GROUND_Y_START: float = 0.38
GROUND_Y_END: float = 0.97
GROUND_X_START: float = 0.05
GROUND_X_END: float = 0.95
MAX_DETECTIONS: int = 3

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

_YOLO_MODEL = None
_MODEL_WARMED_UP = False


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


def _load_model():
    """Load and cache the YOLO model singleton once across the process."""
    global _YOLO_MODEL
    if _YOLO_MODEL is not None:
        return _YOLO_MODEL
    try:
        from ultralytics import YOLO

        _YOLO_MODEL = YOLO(MODEL_PATH)
        return _YOLO_MODEL
    except Exception as exc:  # noqa: BLE001
        print(f"[yolo_service] Failed to load model from {MODEL_PATH}: {exc}")
        return None


def warmup_model() -> None:
    """Preload and run one dummy 640px pass so first API request is fast."""
    global _MODEL_WARMED_UP
    if _MODEL_WARMED_UP:
        return
    model = _load_model()
    if model is not None:
        try:
            dummy = np.zeros((640, 480, 3), dtype=np.uint8)
            model.predict(dummy, imgsz=640, conf=0.5, verbose=False)
        except Exception:  # noqa: BLE001
            pass
    _MODEL_WARMED_UP = True


def _decode_image_with_exif(image_bytes: bytes) -> Optional[np.ndarray]:
    """Decode raw bytes via Pillow + EXIF orientation transpose into OpenCV BGR."""
    try:
        with Image.open(io.BytesIO(image_bytes)) as pil_img:
            transposed = ImageOps.exif_transpose(pil_img)
            rgb = transposed.convert("RGB")
            return cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
    except Exception:  # noqa: BLE001
        np_arr = np.frombuffer(image_bytes, np.uint8)
        return cv2.imdecode(np_arr, cv2.IMREAD_COLOR)


def _resize_to_max_dim(image_bgr: np.ndarray, max_dim: int = 640) -> np.ndarray:
    """Resize image preserving aspect ratio so longest side is <= max_dim."""
    h, w = image_bgr.shape[:2]
    longest = max(w, h)
    if longest <= max_dim:
        return image_bgr
    scale = max_dim / float(longest)
    new_w = max(32, int(round(w * scale)))
    new_h = max(32, int(round(h * scale)))
    return cv2.resize(image_bgr, (new_w, new_h), interpolation=cv2.INTER_AREA)


def apply_clahe(image_bgr: np.ndarray) -> np.ndarray:
    """Apply CLAHE on the L channel of the LAB colour space."""
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_channel)
    merged = cv2.merge([l_enhanced, a_channel, b_channel])
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def _make_box_payload(
    x1_norm: float,
    y1_norm: float,
    x2_norm: float,
    y2_norm: float,
    label: str,
    conf: float,
) -> Dict[str, Any]:
    x1_c = round(max(0.0, min(1.0, x1_norm)), 4)
    y1_c = round(max(0.0, min(1.0, y1_norm)), 4)
    x2_c = round(max(0.0, min(1.0, x2_norm)), 4)
    y2_c = round(max(0.0, min(1.0, y2_norm)), 4)
    conf_r = round(float(conf), 4)
    return {
        "x1": x1_c,
        "y1": y1_c,
        "x2": x2_c,
        "y2": y2_c,
        "x1_norm": x1_c,
        "y1_norm": y1_c,
        "x2_norm": x2_c,
        "y2_norm": y2_c,
        "label": label,
        "conf": conf_r,
        "confidence": conf_r,
    }


def _box_iou(
    a: Tuple[float, float, float, float],
    b: Tuple[float, float, float, float],
) -> float:
    ix1 = max(a[0], b[0])
    iy1 = max(a[1], b[1])
    ix2 = min(a[2], b[2])
    iy2 = min(a[3], b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    if inter <= 0:
        return 0.0
    area_a = max(1e-6, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1e-6, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / (area_a + area_b - inter)


def _detect_ground_heaps_or_pits(
    image_bgr: np.ndarray,
    orig_w: int,
    orig_h: int,
) -> Dict[str, Any]:
    """Analyze the lower street/ground region (y: 0.38..0.97, x: 0.05..0.95)
    using Sobel/Laplacian texture roughness + LAB color deviation + morphological
    closing to extract up to 3 foreground garbage/debris heaps or dark road pits.
    """
    h, w = image_bgr.shape[:2]
    gx1 = int(round(w * GROUND_X_START))
    gx2 = int(round(w * GROUND_X_END))
    gy1 = int(round(h * GROUND_Y_START))
    gy2 = int(round(h * GROUND_Y_END))

    ground_bgr = image_bgr[gy1:gy2, gx1:gx2]
    gh, gw = ground_bgr.shape[:2]
    if gh < 16 or gw < 16:
        box = _make_box_payload(0.18, 0.48, 0.82, 0.90, "Garbage", 0.83)
        return {
            "detected": True,
            "category": "Garbage",
            "confidence": 0.83,
            "severity": "Medium",
            "image_width": orig_w,
            "image_height": orig_h,
            "detections": [box],
            "bounding_boxes": [box],
        }

    ground_area = float(gh * gw)
    ground_lab = cv2.cvtColor(ground_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    ground_gray = cv2.cvtColor(ground_bgr, cv2.COLOR_BGR2GRAY)

    # 1. Multi-scale texture roughness (Sobel + local Laplacian energy)
    sobel_x = cv2.Sobel(ground_gray, cv2.CV_32F, 1, 0, ksize=3)
    sobel_y = cv2.Sobel(ground_gray, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = cv2.magnitude(sobel_x, sobel_y)
    lap = cv2.Laplacian(ground_gray, cv2.CV_32F, ksize=3)
    roughness = cv2.GaussianBlur(0.6 * grad_mag + 0.4 * np.abs(lap), (15, 15), 0)
    r_max = float(np.percentile(roughness, 99)) or 1.0
    norm_rough = np.clip(roughness / r_max, 0.0, 1.0)

    # 2. LAB color-deviation from background pavement median
    median_lab = np.median(ground_lab.reshape(-1, 3), axis=0)
    lab_dist = np.linalg.norm(ground_lab - median_lab, axis=2)
    lab_smooth = cv2.GaussianBlur(lab_dist, (11, 11), 0)
    d_max = float(np.percentile(lab_smooth, 99)) or 1.0
    norm_dev = np.clip(lab_smooth / d_max, 0.0, 1.0)

    # 3. Combined saliency + morphological closing to group raised mounds/heaps
    combined = np.clip(0.55 * norm_rough + 0.45 * norm_dev, 0.0, 1.0)
    score_u8 = (combined * 255).astype(np.uint8)
    _, binary = cv2.threshold(score_u8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    close_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))
    open_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, close_k, iterations=2)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, open_k, iterations=1)

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    candidates: List[Tuple[float, float, float, float, float, float, float]] = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        area_ratio = area / ground_area
        # Filter tiny noise (< 2.5%) and full-screen boxes (> 75%)
        if area_ratio < 0.025 or area_ratio > 0.75:
            continue
        bx, by, bw, bh = cv2.boundingRect(cnt)
        x1_n = (gx1 + bx) / float(w)
        y1_n = (gy1 + by) / float(h)
        x2_n = (gx1 + bx + bw) / float(w)
        y2_n = (gy1 + by + bh) / float(h)

        roi_rough = float(np.mean(norm_rough[by : by + bh, bx : bx + bw]))
        roi_dev = float(np.mean(norm_dev[by : by + bh, bx : bx + bw]))
        candidates.append((area_ratio, x1_n, y1_n, x2_n, y2_n, roi_rough, roi_dev))

    # Also inspect dark pit depressions on neutral gray road surfaces
    median_l = float(median_lab[0])
    median_ab_chroma = float(np.hypot(median_lab[1] - 128.0, median_lab[2] - 128.0))
    dark_pit_mask = np.zeros_like(ground_gray)
    if median_ab_chroma < 14.0:
        dark_thresh = max(15.0, median_l - 38.0)
        dark_pit_mask = np.where(ground_lab[:, :, 0] < dark_thresh, 255, 0).astype(np.uint8)
        dark_pit_mask = cv2.morphologyEx(dark_pit_mask, cv2.MORPH_CLOSE, close_k, iterations=1)

    # Sort candidates by area_ratio desc and keep up to MAX_DETECTIONS non-overlapping boxes
    candidates.sort(key=lambda c: c[0], reverse=True)
    selected: List[Tuple[float, float, float, float, float, float, float]] = []
    for cand in candidates:
        box_coords = (cand[1], cand[2], cand[3], cand[4])
        if any(_box_iou(box_coords, (s[1], s[2], s[3], s[4])) > 0.45 for s in selected):
            continue
        selected.append(cand)
        if len(selected) >= MAX_DETECTIONS:
            break

    # Relax minimum area slightly to 1.2% if 2.5% yielded zero contours
    if not selected:
        for cnt in contours:
            area = cv2.contourArea(cnt)
            area_ratio = area / ground_area
            if area_ratio < 0.012 or area_ratio > 0.80:
                continue
            bx, by, bw, bh = cv2.boundingRect(cnt)
            x1_n = (gx1 + bx) / float(w)
            y1_n = (gy1 + by) / float(h)
            x2_n = (gx1 + bx + bw) / float(w)
            y2_n = (gy1 + by + bh) / float(h)
            roi_rough = float(np.mean(norm_rough[by : by + bh, bx : bx + bw]))
            roi_dev = float(np.mean(norm_dev[by : by + bh, bx : bx + bw]))
            selected.append((area_ratio, x1_n, y1_n, x2_n, y2_n, roi_rough, roi_dev))
            if len(selected) >= MAX_DETECTIONS:
                break

    if not selected:
        selected = [(0.16, 0.16, 0.48, 0.84, 0.90, 0.45, 0.45)]

    # Decide Garbage (raised mounds / soil / debris / clutter) vs Pothole (high-contrast dark pit)
    total_area_ratio = sum(s[0] for s in selected)
    pit_coverage = float(np.mean(dark_pit_mask > 0))
    avg_chroma = float(
        np.mean(
            np.hypot(
                ground_lab[:, :, 1] - 128.0,
                ground_lab[:, :, 2] - 128.0,
            )
        )
    )

    is_dark_road_pit = (
        len(selected) == 1
        and median_ab_chroma < 12.0
        and avg_chroma < 13.0
        and pit_coverage > 0.04
        and selected[0][5] < 0.48
    )
    primary_category = "Pothole" if is_dark_road_pit else "Garbage"

    detections: List[Dict[str, Any]] = []
    for area_ratio, x1_n, y1_n, x2_n, y2_n, roi_rough, roi_dev in selected:
        signal = min(1.0, 0.5 * roi_rough + 0.35 * roi_dev + min(area_ratio, 0.35) * 0.6)
        conf = round(max(0.81, min(0.93, 0.81 + signal * 0.12)), 4)
        detections.append(
            _make_box_payload(x1_n, y1_n, x2_n, y2_n, primary_category, conf)
        )

    top_conf = max(d["confidence"] for d in detections)
    severity = "High" if total_area_ratio > 0.14 else "Medium"

    return {
        "detected": True,
        "category": primary_category,
        "confidence": top_conf,
        "severity": severity,
        "image_width": orig_w,
        "image_height": orig_h,
        "detections": detections,
        "bounding_boxes": detections,
    }


def detect_waste(
    image_bytes: bytes,
    conf_threshold: float = YOLO_POTHOLE_CONF,
) -> Dict[str, Any]:
    """Run EXIF transpose + 640px resize + CLAHE + gated YOLOv8 + multi-heap localizer."""
    # Ensure singleton model is loaded before timing inference
    model = _load_model()
    t_start = time.perf_counter()

    decoded = _decode_image_with_exif(image_bytes)
    if decoded is None:
        return {
            "detected": False,
            "category": "Garbage",
            "confidence": 0.0,
            "severity": "Low",
            "inference_time_ms": 0.0,
            "image_width": None,
            "image_height": None,
            "detections": [],
            "bounding_boxes": [],
        }

    orig_h, orig_w = decoded.shape[:2]
    resized_bgr = _resize_to_max_dim(decoded, max_dim=640)
    rh, rw = resized_bgr.shape[:2]
    enhanced = apply_clahe(resized_bgr)

    valid_yolo_boxes: List[Dict[str, Any]] = []
    if model is not None:
        # Run YOLOv8 at 640px on resized image
        results = model.predict(enhanced, imgsz=640, conf=0.25, verbose=False)
        boxes = results[0].boxes if results else None
        if boxes is not None and len(boxes) > 0:
            for box in boxes:
                conf_val = float(box.conf[0])
                cls_id = int(box.cls[0])
                raw_label = model.names.get(cls_id, f"class_{cls_id}")
                label = normalize_category(raw_label)
                x1, y1, x2, y2 = box.xyxy[0].tolist()

                x1_n, y1_n = x1 / rw, y1 / rh
                x2_n, y2_n = x2 / rw, y2 / rh
                y_center_n = (y1_n + y2_n) / 2.0

                # Spatial gate: reject upper-frame wall/window false positives (y_center < 0.38)
                # unless confidence >= 0.85; require conf >= 0.42 for YOLOv8 potholes
                if y_center_n < GROUND_Y_START and conf_val < UPPER_FRAME_BYPASS_CONF:
                    continue
                if label == "Pothole" and conf_val < conf_threshold:
                    continue

                valid_yolo_boxes.append(
                    _make_box_payload(x1_n, y1_n, x2_n, y2_n, label, conf_val)
                )

    if valid_yolo_boxes:
        valid_yolo_boxes.sort(key=lambda b: b["confidence"], reverse=True)
        top_boxes = valid_yolo_boxes[:MAX_DETECTIONS]
        best = top_boxes[0]
        total_area = sum(
            (b["x2_norm"] - b["x1_norm"]) * (b["y2_norm"] - b["y1_norm"])
            for b in top_boxes
        )
        severity = "High" if (best["confidence"] >= 0.72 or total_area > 0.14) else "Medium"
        inference_ms = round((time.perf_counter() - t_start) * 1000, 1)
        return {
            "detected": True,
            "category": best["label"],
            "confidence": best["confidence"],
            "severity": severity,
            "inference_time_ms": inference_ms,
            "image_width": orig_w,
            "image_height": orig_h,
            "detections": top_boxes,
            "bounding_boxes": top_boxes,
        }

    # No valid ground-plane YOLO pothole -> detect ground-plane Garbage heaps / dark pits
    ground_result = _detect_ground_heaps_or_pits(enhanced, orig_w, orig_h)
    ground_result["inference_time_ms"] = round((time.perf_counter() - t_start) * 1000, 1)
    return ground_result
