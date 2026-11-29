"""
Tracking-ID generator.
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Complaint


def generate_tracking_id(db: Session) -> str:
    """Return the next tracking ID in the format ``SWC-YYYY-XXXX``.

    Queries the highest existing tracking ID for the current year and
    increments the counter.  Starts at ``0001`` when no rows exist yet.
    """
    year = datetime.now(timezone.utc).year
    prefix = f"SWC-{year}-"

    # Find the maximum tracking_id for this year
    max_id: str | None = (
        db.query(func.max(Complaint.tracking_id))
        .filter(Complaint.tracking_id.like(f"{prefix}%"))
        .scalar()
    )

    if max_id is not None:
        last_seq = int(max_id.split("-")[-1])
        next_seq = last_seq + 1
    else:
        next_seq = 1

    return f"{prefix}{next_seq:04d}"
