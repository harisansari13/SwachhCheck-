"""
Municipal Tax ("Nul Patti" Water Tax & "Ghar Patti" Property Tax) domain services:
- Idempotent startup household seeding (8 realistic accounts)
- Authoritative server-side tax & penalty calculation
- HMAC-SHA256 order & payment signature generation/verification (+ optional Razorpay)
- Sequential SWC-TAX-YYYY-XXXX receipt generation
"""
from __future__ import annotations

import hashlib
import hmac
import os
from datetime import datetime, timezone
from typing import Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import JWT_SECRET_KEY, mask_phone
from app.models import TaxAccount, TaxPayment

RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "").strip()
RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "").strip()

DEMO_TAX_ACCOUNTS = [
    {
        "property_id": "PROP-2026-101",
        "consumer_no": "WTR-2026-501",
        "owner_name": "Rajeshwar Sharma",
        "masked_phone": mask_phone("+91 98112 34321"),
        "ward": "Ward 2",
        "address": "14-B, Shastri Nagar Main Road",
        "property_area_sqft": 1250.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 2450.0,
        "ghar_patti_penalty": 180.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 840.0,
        "nul_patti_penalty": 60.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-102",
        "consumer_no": "WTR-2026-502",
        "owner_name": "Meenakshi Deshmukh",
        "masked_phone": mask_phone("+91 98220 71842"),
        "ward": "Ward 5",
        "address": "Plot 22, Gulmohar Enclave",
        "property_area_sqft": 1680.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 3600.0,
        "ghar_patti_penalty": 0.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 1120.0,
        "nul_patti_penalty": 90.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-103",
        "consumer_no": "WTR-2026-503",
        "owner_name": "Harpreet Singh Gill",
        "masked_phone": mask_phone("+91 98714 55901"),
        "ward": "Ward 12",
        "address": "H.No. 88, Model Town Phase II",
        "property_area_sqft": 950.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 0.0,
        "ghar_patti_penalty": 0.0,
        "ghar_patti_status": "Paid",
        "nul_patti_due": 680.0,
        "nul_patti_penalty": 45.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-104",
        "consumer_no": "WTR-2026-504",
        "owner_name": "Fatima Begum Ansari",
        "masked_phone": mask_phone("+91 99104 62119"),
        "ward": "Ward 2",
        "address": "109, Noor Nagar Extension",
        "property_area_sqft": 1100.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 1980.0,
        "ghar_patti_penalty": 120.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 0.0,
        "nul_patti_penalty": 0.0,
        "nul_patti_status": "Paid",
    },
    {
        "property_id": "PROP-2026-105",
        "consumer_no": "WTR-2026-505",
        "owner_name": "Suresh Chandra Joshi",
        "masked_phone": mask_phone("+91 98188 40317"),
        "ward": "Ward 7",
        "address": "56, Rajendra Place Lane 3",
        "property_area_sqft": 1420.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 2890.0,
        "ghar_patti_penalty": 210.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 960.0,
        "nul_patti_penalty": 75.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-106",
        "consumer_no": "WTR-2026-506",
        "owner_name": "Kavita Raghavan",
        "masked_phone": mask_phone("+91 98450 88214"),
        "ward": "Ward 14",
        "address": "Flat 4C, Green Park Apartments",
        "property_area_sqft": 1320.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 2700.0,
        "ghar_patti_penalty": 0.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 790.0,
        "nul_patti_penalty": 0.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-107",
        "consumer_no": "WTR-2026-507",
        "owner_name": "Prakash Narayan Tiwari",
        "masked_phone": mask_phone("+91 97111 30985"),
        "ward": "Ward 12",
        "address": "31, Civil Lines Heritage Road",
        "property_area_sqft": 2100.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 4450.0,
        "ghar_patti_penalty": 350.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 1350.0,
        "nul_patti_penalty": 110.0,
        "nul_patti_status": "Pending",
    },
    {
        "property_id": "PROP-2026-108",
        "consumer_no": "WTR-2026-508",
        "owner_name": "Neha Kapoor",
        "masked_phone": mask_phone("+91 98990 12764"),
        "ward": "Ward 5",
        "address": "7B, Vasant Kunj Sector C",
        "property_area_sqft": 1180.0,
        "financial_year": "2026-27",
        "ghar_patti_due": 2250.0,
        "ghar_patti_penalty": 150.0,
        "ghar_patti_status": "Pending",
        "nul_patti_due": 720.0,
        "nul_patti_penalty": 50.0,
        "nul_patti_status": "Pending",
    },
]


def seed_tax_accounts_if_empty(db: Session) -> int:
    """Seed 8 realistic municipal households on startup if tax_accounts is empty."""
    existing_count = db.query(func.count(TaxAccount.id)).scalar() or 0
    if existing_count > 0:
        return 0

    for item in DEMO_TAX_ACCOUNTS:
        db.add(TaxAccount(**item))
    db.commit()
    return len(DEMO_TAX_ACCOUNTS)


def compute_tax_amounts(account: TaxAccount, tax_type: str) -> Tuple[float, float, float]:
    """Compute authoritative (base_amount, penalty_amount, total_amount) from DB dues."""
    base = 0.0
    penalty = 0.0

    if tax_type in ("Ghar Patti", "Both") and account.ghar_patti_status != "Paid":
        base += float(account.ghar_patti_due or 0.0)
        penalty += float(account.ghar_patti_penalty or 0.0)

    if tax_type in ("Nul Patti", "Both") and account.nul_patti_status != "Paid":
        base += float(account.nul_patti_due or 0.0)
        penalty += float(account.nul_patti_penalty or 0.0)

    base_r = round(base, 2)
    penalty_r = round(penalty, 2)
    total_r = round(base_r + penalty_r, 2)
    return base_r, penalty_r, total_r


def sign_order_token(
    order_id: str,
    property_id: str,
    tax_type: str,
    total_amount: float,
) -> str:
    """Create a deterministic HMAC-SHA256 signature binding order_id, property, type & amount."""
    message = f"{order_id}|{property_id}|{tax_type}|{total_amount:.2f}".encode("utf-8")
    return hmac.new(JWT_SECRET_KEY.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_order_signature(
    order_id: str,
    property_id: str,
    tax_type: str,
    total_amount: float,
    provided_token: str,
    razorpay_payment_id: Optional[str] = None,
    razorpay_order_id: Optional[str] = None,
    razorpay_signature: Optional[str] = None,
) -> bool:
    """Verify server-issued HMAC-SHA256 order token (and Razorpay signature if supplied)."""
    expected_token = sign_order_token(order_id, property_id, tax_type, total_amount)
    if not hmac.compare_digest(expected_token, (provided_token or "").strip()):
        return False

    if razorpay_payment_id and razorpay_order_id and razorpay_signature and RAZORPAY_KEY_SECRET:
        rzp_msg = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
        expected_rzp = hmac.new(
            RAZORPAY_KEY_SECRET.encode("utf-8"), rzp_msg, hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected_rzp, razorpay_signature.strip()):
            return False

    return True


def generate_tax_receipt_number(db: Session) -> str:
    """Generate sequential official receipt number: SWC-TAX-{year}-{XXXX}."""
    year = datetime.now(timezone.utc).year
    prefix = f"SWC-TAX-{year}-"

    last = (
        db.query(TaxPayment.receipt_no)
        .filter(TaxPayment.receipt_no.like(f"{prefix}%"))
        .order_by(TaxPayment.id.desc())
        .first()
    )

    if last and last[0]:
        try:
            seq = int(last[0].replace(prefix, "")) + 1
        except ValueError:
            seq = 1
    else:
        seq = 1

    return f"{prefix}{seq:04d}"
