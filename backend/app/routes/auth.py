"""
Authentication routes — hardened admin JWT login with brute-force rate limiting.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.core.security import (
    create_access_token,
    get_client_ip,
    get_current_admin,
    get_optional_admin,
    login_attempt_limiter,
    verify_admin_credentials,
)
from app.schemas import AdminLoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])

__all__ = ["router", "get_current_admin", "get_optional_admin", "create_access_token"]


@router.post("/login", response_model=TokenResponse)
def admin_login(body: AdminLoginRequest, request: Request):
    """Authenticate the municipal admin with constant-time verify & sliding-window brute-force guard."""
    client_ip = get_client_ip(request)
    login_attempt_limiter.check_or_raise(
        client_ip,
        message="Too many failed login attempts. Please try again later.",
    )

    if not verify_admin_credentials(body.username, body.password):
        login_attempt_limiter.record_hit(
            client_ip,
            message="Too many failed login attempts. Please try again later.",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    login_attempt_limiter.reset(client_ip)
    token = create_access_token(subject=body.username)
    return TokenResponse(access_token=token)


@router.get("/me")
def get_admin_profile(admin_username: str = Depends(get_current_admin)):
    """Verify current JWT and return the authenticated municipal officer identity."""
    return {"username": admin_username, "role": "municipal_officer"}
