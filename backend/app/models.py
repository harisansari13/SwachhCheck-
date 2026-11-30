"""
SQLAlchemy ORM models.
"""
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, Integer, String, Text
from sqlalchemy.types import JSON

from app.database import Base

# Try to use PostgreSQL JSONB; fall back to generic JSON
try:
    from sqlalchemy.dialects.postgresql import JSONB as JsonColumn
except ImportError:
    JsonColumn = JSON


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, autoincrement=True)
    tracking_id = Column(String(20), unique=True, nullable=False, index=True)
    reporter_name = Column(String(100), nullable=False)
    reporter_phone = Column(String(15), nullable=True)
    category = Column(String(50), nullable=False)
    confidence = Column(Float, nullable=True)
    severity = Column(String(10), default="Medium")
    bounding_boxes = Column(JsonColumn, nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    address = Column(String(500), nullable=True)
    ward = Column(String(50), nullable=True)
    image_url = Column(String(500), nullable=True)
    after_image_url = Column(String(500), nullable=True)
    landmark_notes = Column(Text, nullable=True)
    admin_notes = Column(Text, nullable=True)
    status = Column(String(20), default="Pending", nullable=False)
    report_count = Column(Integer, default=1)
    civic_points = Column(Integer, default=50)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    def __repr__(self) -> str:
        return f"<Complaint {self.tracking_id} – {self.category} ({self.status})>"
