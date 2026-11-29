"""
Geospatial helpers — Haversine distance and duplicate detection.
"""
from __future__ import annotations

import math
from typing import List, Optional

from app.models import Complaint


def haversine_distance_meters(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Return the great-circle distance in metres between two GPS points."""
    R = 6_371_000  # Earth radius in metres
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearby_duplicate(
    latitude: float,
    longitude: float,
    category: str,
    complaints: List[Complaint],
    radius_meters: float = 50.0,
) -> Optional[Complaint]:
    """Find the closest existing complaint of the **same category** within *radius_meters*.

    Returns ``None`` when no duplicate qualifies.
    """
    closest: Optional[Complaint] = None
    closest_dist: float = radius_meters  # acts as the initial threshold

    for c in complaints:
        if c.category != category:
            continue
        dist = haversine_distance_meters(latitude, longitude, c.latitude, c.longitude)
        if dist <= closest_dist:
            closest_dist = dist
            closest = c

    return closest
