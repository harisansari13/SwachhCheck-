"""
Municipal Tax Portal ("Nul Patti" Water Tax & "Ghar Patti" Property Tax) routes:
- Rate-limited household lookup
- Server-computed HMAC-SHA256 order creation
- Atomic, Idempotency-Key protected payment verification + AuditLog + receipt generation
- Public receipt verification & JWT-protected Admin revenue summary
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status as http_status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    SlidingWindowLimiter,
    get_client_ip,
    get_current_admin,
    mask_phone,
    sanitize_text,
)
from app.database import get_db
from app.models import AuditLog, TaxAccount, TaxPayment
from app.schemas import (
    TaxAccountResponse,
    TaxAdminSummaryResponse,
    TaxCreateOrderRequest,
    TaxOrderResponse,
    TaxPaymentReceiptResponse,
    TaxPublicStatsResponse,
    TaxVerifyPaymentRequest,
)
from app.services.tax_service import (
    RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET,
    compute_tax_amounts,
    generate_tax_receipt_number,
    sign_order_token,
    verify_order_signature,
)
from app.utils.cache import app_cache, invalidate_tax_caches

router = APIRouter(prefix="/tax", tags=["Municipal Tax"])

tax_lookup_limiter = SlidingWindowLimiter(max_requests=30, window_seconds=60)


def _rate_limit_tax_lookup(request: Request) -> None:
    tax_lookup_limiter.record_hit(
        get_client_ip(request),
        message="Too many tax lookup requests from this IP. Please wait a minute.",
    )


def _serialize_tax_account(acc: TaxAccount) -> TaxAccountResponse:
    total_pending = 0.0
    if acc.ghar_patti_status != "Paid":
        total_pending += float(acc.ghar_patti_due or 0.0) + float(acc.ghar_patti_penalty or 0.0)
    if acc.nul_patti_status != "Paid":
        total_pending += float(acc.nul_patti_due or 0.0) + float(acc.nul_patti_penalty or 0.0)

    return TaxAccountResponse(
        id=acc.id,
        property_id=acc.property_id,
        consumer_no=acc.consumer_no,
        owner_name=acc.owner_name,
        masked_phone=mask_phone(acc.masked_phone) or acc.masked_phone,
        ward=acc.ward,
        address=acc.address,
        property_area_sqft=acc.property_area_sqft,
        financial_year=acc.financial_year,
        ghar_patti_due=acc.ghar_patti_due,
        ghar_patti_penalty=acc.ghar_patti_penalty,
        ghar_patti_status=acc.ghar_patti_status,
        nul_patti_due=acc.nul_patti_due,
        nul_patti_penalty=acc.nul_patti_penalty,
        nul_patti_status=acc.nul_patti_status,
        total_pending=round(total_pending, 2),
        updated_at=acc.updated_at,
    )


def _build_receipt_response(
    payment: TaxPayment,
    account: Optional[TaxAccount],
) -> TaxPaymentReceiptResponse:
    return TaxPaymentReceiptResponse(
        id=payment.id,
        receipt_no=payment.receipt_no,
        order_id=payment.order_id,
        property_id=payment.property_id,
        consumer_no=account.consumer_no if account else None,
        owner_name=account.owner_name if account else payment.payer_name,
        ward=account.ward if account else None,
        address=account.address if account else None,
        financial_year=account.financial_year if account else "2026-27",
        tax_type=payment.tax_type,
        base_amount=payment.base_amount,
        penalty_amount=payment.penalty_amount,
        total_amount=payment.total_amount,
        payment_method=payment.payment_method,
        gateway_txn_id=payment.gateway_txn_id,
        signature_hash=payment.signature_hash,
        status=payment.status,
        payer_name=payment.payer_name,
        paid_at=payment.paid_at,
    )


# ── GET /lookup — Rate-limited Tax Account Lookup ────────────────────────────

@router.get(
    "/lookup",
    response_model=List[TaxAccountResponse],
    dependencies=[Depends(_rate_limit_tax_lookup)],
)
def lookup_tax_accounts(
    query: str = Query(..., min_length=2, max_length=80),
    db: Session = Depends(get_db),
):
    """Search municipal accounts by Property ID, Water Consumer No., or Owner Name."""
    clean_q = sanitize_text(query, max_length=80)
    if not clean_q or len(clean_q) < 2:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Please enter at least 2 characters to search.",
        )

    cache_key = f"tax:lookup:{clean_q.lower()}"
    cached = app_cache.get(cache_key)
    if cached is not None:
        return cached

    pattern = f"%{clean_q}%"
    accounts = (
        db.query(TaxAccount)
        .filter(
            or_(
                TaxAccount.property_id.ilike(pattern),
                TaxAccount.consumer_no.ilike(pattern),
                TaxAccount.owner_name.ilike(pattern),
            )
        )
        .order_by(TaxAccount.property_id.asc())
        .limit(10)
        .all()
    )

    result = [_serialize_tax_account(acc) for acc in accounts]
    app_cache.set(cache_key, result, ttl_seconds=30.0)
    return result


# ── GET /stats/public — Cached Public Tax Collection Stats ───────────────────

@router.get("/stats/public", response_model=TaxPublicStatsResponse)
def get_public_tax_stats(db: Session = Depends(get_db)):
    """Return cached aggregate Ghar Patti & Nul Patti collection totals."""
    cache_key = "tax:stats:public"
    cached = app_cache.get(cache_key)
    if cached is not None:
        return cached

    total_households = db.query(func.count(TaxAccount.id)).scalar() or 0
    accounts = db.query(TaxAccount).all()
    pending_dues = round(
        sum(
            (float(a.ghar_patti_due + a.ghar_patti_penalty) if a.ghar_patti_status != "Paid" else 0.0)
            + (float(a.nul_patti_due + a.nul_patti_penalty) if a.nul_patti_status != "Paid" else 0.0)
            for a in accounts
        ),
        2,
    )

    payments = db.query(TaxPayment).filter(TaxPayment.status == "SUCCESS").all()
    ghar_collected = round(
        sum(p.total_amount for p in payments if p.tax_type == "Ghar Patti"), 2
    )
    nul_collected = round(
        sum(p.total_amount for p in payments if p.tax_type == "Nul Patti"), 2
    )
    total_collected = round(sum(p.total_amount for p in payments), 2)

    resp = TaxPublicStatsResponse(
        total_households=total_households,
        total_collected=total_collected,
        ghar_patti_collected=ghar_collected,
        nul_patti_collected=nul_collected,
        pending_dues=pending_dues,
        total_receipts=len(payments),
    )
    app_cache.set(cache_key, resp, ttl_seconds=30.0)
    return resp


# ── POST /create-order — Authoritative Server-Side Tax Order ─────────────────

@router.post("/create-order", response_model=TaxOrderResponse)
def create_tax_order(
    body: TaxCreateOrderRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
):
    """Validate pending dues and issue an HMAC-SHA256 signed payment order."""
    # If this Idempotency-Key was already paid, guard against duplicate orders
    clean_idem = sanitize_text(idempotency_key, max_length=80)
    if clean_idem:
        existing_payment = (
            db.query(TaxPayment).filter(TaxPayment.idempotency_key == clean_idem).first()
        )
        if existing_payment is not None:
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail=f"Payment already completed under receipt {existing_payment.receipt_no}.",
            )

    account = (
        db.query(TaxAccount)
        .filter(TaxAccount.property_id == body.property_id)
        .first()
    )
    if account is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"No municipal tax account found for {body.property_id}.",
        )

    base_amount, penalty_amount, total_amount = compute_tax_amounts(account, body.tax_type)
    if total_amount <= 0:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"{body.tax_type} already has zero pending dues for {account.property_id}.",
        )

    order_id = f"ORD-{uuid.uuid4().hex[:12].upper()}"
    order_token = sign_order_token(order_id, account.property_id, body.tax_type, total_amount)

    gateway_mode = "municipal_sandbox"
    razorpay_order_id: Optional[str] = None
    razorpay_key: Optional[str] = None

    if RAZORPAY_KEY_ID.startswith(("rzp_test_", "rzp_live_")) and RAZORPAY_KEY_SECRET:
        try:
            import httpx

            rzp_res = httpx.post(
                "https://api.razorpay.com/v1/orders",
                auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET),
                json={
                    "amount": int(round(total_amount * 100)),
                    "currency": "INR",
                    "receipt": order_id,
                },
                timeout=8.0,
            )
            if rzp_res.status_code == 200:
                razorpay_order_id = rzp_res.json().get("id")
                razorpay_key = RAZORPAY_KEY_ID
                gateway_mode = "razorpay"
        except Exception:  # noqa: BLE001
            # Gracefully stay in municipal_sandbox if Razorpay network call fails
            pass

    return TaxOrderResponse(
        order_id=order_id,
        property_id=account.property_id,
        consumer_no=account.consumer_no,
        owner_name=account.owner_name,
        ward=account.ward,
        financial_year=account.financial_year,
        tax_type=body.tax_type,
        base_amount=base_amount,
        penalty_amount=penalty_amount,
        total_amount=total_amount,
        currency="INR",
        order_token=order_token,
        gateway_mode=gateway_mode,
        razorpay_key_id=razorpay_key,
        razorpay_order_id=razorpay_order_id,
    )


# ── POST /verify-payment — Idempotent Atomic Payment Settlement ──────────────

def _find_existing_payment(
    db: Session,
    clean_idem: Optional[str],
    order_id: str,
) -> Optional[TaxPayment]:
    """Look up an already-settled payment by Idempotency-Key or order_id."""
    if clean_idem:
        existing = (
            db.query(TaxPayment).filter(TaxPayment.idempotency_key == clean_idem).first()
        )
        if existing is not None:
            return existing
    return db.query(TaxPayment).filter(TaxPayment.order_id == order_id).first()


def _is_selected_tax_paid(account: TaxAccount, tax_type: str) -> Optional[str]:
    """Return duplicate-payment message if the requested tax is already settled."""
    if tax_type == "Ghar Patti" and account.ghar_patti_status == "Paid":
        return f"Ghar Patti for {account.property_id} is already Paid."
    if tax_type == "Nul Patti" and account.nul_patti_status == "Paid":
        return f"Nul Patti for {account.property_id} is already Paid."
    if (
        tax_type == "Both"
        and account.ghar_patti_status == "Paid"
        and account.nul_patti_status == "Paid"
    ):
        return f"Both Ghar Patti and Nul Patti for {account.property_id} are already Paid."
    return None


@router.post("/verify-payment", response_model=TaxPaymentReceiptResponse)
def verify_tax_payment(
    body: TaxVerifyPaymentRequest,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
):
    """Atomically verify signature & idempotency key, settle tax dues, and issue receipt."""
    clean_idem = sanitize_text(idempotency_key, max_length=80)

    # 1. Fast-path idempotency replay check — return existing receipt immediately
    existing_payment = _find_existing_payment(db, clean_idem, body.order_id)
    if existing_payment is not None:
        acc = (
            db.query(TaxAccount)
            .filter(TaxAccount.property_id == existing_payment.property_id)
            .first()
        )
        return _build_receipt_response(existing_payment, acc)

    # 2. Acquire PostgreSQL row-level lock (SELECT ... FOR UPDATE) inside transaction
    account = (
        db.query(TaxAccount)
        .filter(TaxAccount.property_id == body.property_id)
        .with_for_update()
        .first()
    )

    if account is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Tax account {body.property_id} not found.",
        )

    # Re-check idempotency under row lock in case an identical request committed while waiting
    locked_existing = _find_existing_payment(db, clean_idem, body.order_id)
    if locked_existing is not None:
        return _build_receipt_response(locked_existing, account)

    already_paid_msg = _is_selected_tax_paid(account, body.tax_type)
    if already_paid_msg:
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail=already_paid_msg,
        )

    base_amount, penalty_amount, total_amount = compute_tax_amounts(account, body.tax_type)
    if total_amount <= 0:
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail=f"{body.tax_type} for {account.property_id} is already paid.",
        )

    # 3. Verify HMAC-SHA256 signature (reject tampering with 400 Bad Request)
    sig_ok = verify_order_signature(
        order_id=body.order_id,
        property_id=account.property_id,
        tax_type=body.tax_type,
        total_amount=total_amount,
        provided_token=body.order_token,
        razorpay_payment_id=body.razorpay_payment_id,
        razorpay_order_id=body.razorpay_order_id,
        razorpay_signature=body.razorpay_signature,
    )
    if not sig_ok:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Invalid payment signature. Verification failed.",
        )

    # 4. Atomically update dues, insert TaxPayment + AuditLog with collision-safe receipt ID
    if body.tax_type in ("Ghar Patti", "Both"):
        account.ghar_patti_due = 0.0
        account.ghar_patti_penalty = 0.0
        account.ghar_patti_status = "Paid"

    if body.tax_type in ("Nul Patti", "Both"):
        account.nul_patti_due = 0.0
        account.nul_patti_penalty = 0.0
        account.nul_patti_status = "Paid"

    account.updated_at = datetime.now(timezone.utc)

    receipt_no = f"SWC-TAX-{datetime.now(timezone.utc).year}-{uuid.uuid4().hex[:8].upper()}"
    txn_id = (
        body.razorpay_payment_id
        or body.gateway_txn_id
        or f"TXN-{uuid.uuid4().hex[:10].upper()}"
    )
    payer = body.payer_name or account.owner_name

    payment = TaxPayment(
        receipt_no=receipt_no,
        order_id=body.order_id,
        idempotency_key=clean_idem,
        property_id=account.property_id,
        tax_type=body.tax_type,
        base_amount=base_amount,
        penalty_amount=penalty_amount,
        total_amount=total_amount,
        payment_method=body.payment_method,
        gateway_txn_id=txn_id,
        signature_hash=body.order_token,
        status="SUCCESS",
        payer_name=payer,
    )
    db.add(payment)

    try:
        db.flush()
        db.add(
            AuditLog(
                complaint_id=None,
                tracking_id=receipt_no,
                action="TAX_PAID",
                actor=payer,
                old_status="Pending",
                new_status="Paid",
                details=f"Property={account.property_id}, TaxType={body.tax_type}, Total=INR {total_amount:.2f}, Method={body.payment_method}",
            )
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        # Handle concurrent identical Idempotency-Key / order_id race cleanly
        if clean_idem:
            winner = (
                db.query(TaxPayment)
                .filter(TaxPayment.idempotency_key == clean_idem)
                .first()
            )
            if winner is not None:
                return _build_receipt_response(winner, account)
        winner_by_order = (
            db.query(TaxPayment).filter(TaxPayment.order_id == body.order_id).first()
        )
        if winner_by_order is not None:
            return _build_receipt_response(winner_by_order, account)
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail="Concurrent payment conflict detected. Please refresh and verify status.",
        ) from exc

    db.refresh(payment)
    db.refresh(account)

    invalidate_tax_caches()
    return _build_receipt_response(payment, account)


# ── GET /receipt/{receipt_no} — Public Official Receipt Verification ─────────

@router.get("/receipt/{receipt_no}", response_model=TaxPaymentReceiptResponse)
def get_tax_receipt(receipt_no: str, db: Session = Depends(get_db)):
    """Public verification endpoint for official SWC-TAX receipts."""
    clean_no = sanitize_text(receipt_no, max_length=32)
    if not clean_no:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Invalid receipt number.",
        )

    payment = (
        db.query(TaxPayment).filter(TaxPayment.receipt_no == clean_no.upper()).first()
    )
    if payment is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"No verified tax receipt found for {clean_no}.",
        )

    account = (
        db.query(TaxAccount).filter(TaxAccount.property_id == payment.property_id).first()
    )
    return _build_receipt_response(payment, account)


# ── GET /admin/summary — JWT-Protected Municipal Revenue Summary ─────────────

@router.get("/admin/summary", response_model=TaxAdminSummaryResponse)
def get_admin_tax_summary(
    db: Session = Depends(get_db),
    _admin: str = Depends(get_current_admin),
):
    """Admin-only: return Ghar Patti & Nul Patti revenue totals and recent receipts."""
    accounts = db.query(TaxAccount).all()
    pending_dues = round(
        sum(
            (float(a.ghar_patti_due + a.ghar_patti_penalty) if a.ghar_patti_status != "Paid" else 0.0)
            + (float(a.nul_patti_due + a.nul_patti_penalty) if a.nul_patti_status != "Paid" else 0.0)
            for a in accounts
        ),
        2,
    )

    payments = (
        db.query(TaxPayment)
        .filter(TaxPayment.status == "SUCCESS")
        .order_by(TaxPayment.paid_at.desc())
        .all()
    )

    ghar_collected = 0.0
    nul_collected = 0.0
    total_collected = 0.0
    for p in payments:
        total_collected += float(p.total_amount or 0.0)
        if p.tax_type == "Ghar Patti":
            ghar_collected += float(p.total_amount or 0.0)
        elif p.tax_type == "Nul Patti":
            nul_collected += float(p.total_amount or 0.0)
        elif p.tax_type == "Both":
            # Split combined payments proportionally when displayed per tax bucket
            ghar_collected += round(float(p.total_amount or 0.0) * 0.7, 2)
            nul_collected += round(float(p.total_amount or 0.0) * 0.3, 2)

    acct_map = {a.property_id: a for a in accounts}
    recent_receipts = [
        _build_receipt_response(p, acct_map.get(p.property_id))
        for p in payments[:8]
    ]

    return TaxAdminSummaryResponse(
        ghar_patti_collected=round(ghar_collected, 2),
        nul_patti_collected=round(nul_collected, 2),
        total_collected=round(total_collected, 2),
        pending_municipal_dues=pending_dues,
        total_receipts=len(payments),
        recent_payments=recent_receipts,
    )
