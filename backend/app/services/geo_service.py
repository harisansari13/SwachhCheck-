"""Geospatial helpers using the Haversine formula for duplicate complaint detection."""

import math
from typing import Iterable, Optional

EARTH_RADIUS_METERS = 6_371_000.0


def haversine_distance_meters(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Return the great-circle distance in meters between two GPS coordinates."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * EARTH_RADIUS_METERS * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearby_duplicate(
    latitude: float,
    longitude: float,
    complaints: Iterable,
    radius_meters: float = 50.0,
) -> Optional[object]:
    """Return the first complaint within radius_meters of the given coordinates."""
    for complaint in complaints:
        distance = haversine_distance_meters(
            latitude,
            longitude,
            complaint.latitude,
            complaint.longitude,
        )
        if distance <= radius_meters:
            return complaint
    return None
