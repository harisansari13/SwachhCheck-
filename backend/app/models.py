"""
SQLAlchemy ORM models (Complaint, AuditLog, TaxAccount, TaxPayment).
"""
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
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


class AuditLog(Base):
    """Append-only municipal audit trail for complaint and tax payment lifecycle events."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    complaint_id = Column(Integer, nullable=True, index=True)
    tracking_id = Column(String(30), nullable=True, index=True)
    action = Column(String(40), nullable=False)
    actor = Column(String(100), nullable=False)
    old_status = Column(String(30), nullable=True)
    new_status = Column(String(30), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<AuditLog {self.action} {self.tracking_id} by {self.actor}>"


class TaxAccount(Base):
    """Municipal household account holding Ghar Patti (Property) & Nul Patti (Water) tax dues."""

    __tablename__ = "tax_accounts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    property_id = Column(String(30), unique=True, nullable=False, index=True)
    consumer_no = Column(String(30), unique=True, nullable=False, index=True)
    owner_name = Column(String(120), nullable=False)
    masked_phone = Column(String(20), nullable=True)
    ward = Column(String(50), nullable=False, index=True)
    address = Column(String(500), nullable=False)
    property_area_sqft = Column(Float, nullable=False, default=900.0)
    financial_year = Column(String(15), nullable=False, default="2026-27")

    ghar_patti_due = Column(Float, nullable=False, default=0.0)
    ghar_patti_penalty = Column(Float, nullable=False, default=0.0)
    ghar_patti_status = Column(String(20), nullable=False, default="Pending")

    nul_patti_due = Column(Float, nullable=False, default=0.0)
    nul_patti_penalty = Column(Float, nullable=False, default=0.0)
    nul_patti_status = Column(String(20), nullable=False, default="Pending")

    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<TaxAccount {self.property_id} / {self.consumer_no}>"


class TaxPayment(Base):
    """Verified, idempotent municipal tax payment ledger & official receipt record."""

    __tablename__ = "tax_payments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    receipt_no = Column(String(32), unique=True, nullable=False, index=True)
    order_id = Column(String(40), unique=True, nullable=False, index=True)
    idempotency_key = Column(String(80), unique=True, nullable=True, index=True)
    property_id = Column(
        String(30),
        ForeignKey("tax_accounts.property_id"),
        nullable=False,
        index=True,
    )
    tax_type = Column(String(25), nullable=False)  # Ghar Patti | Nul Patti | Both
    base_amount = Column(Float, nullable=False)
    penalty_amount = Column(Float, nullable=False, default=0.0)
    total_amount = Column(Float, nullable=False)
    payment_method = Column(String(30), nullable=False)
    gateway_txn_id = Column(String(80), nullable=False)
    signature_hash = Column(String(128), nullable=False)
    status = Column(String(20), nullable=False, default="SUCCESS")
    payer_name = Column(String(120), nullable=False)
    paid_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<TaxPayment {self.receipt_no} ₹{self.total_amount} ({self.status})>"
