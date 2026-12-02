"""
Production security primitives:
- Startup JWT secret validation & strict HS256 JWT issuance/verification
- Constant-time credential verification (hmac.compare_digest + optional bcrypt/passlib)
- Thread-safe sliding-window rate limiters (login brute-force & API spam guards)
- XSS/HTML/control-char text sanitization, CSV formula-injection guard, and PII masking
"""
from __future__ import annotations

import hmac
import os
import re
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Deque, Dict, Optional

import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

load_dotenv()

JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "").strip()
if not JWT_SECRET_KEY:
    raise RuntimeError(
        "CRITICAL SECURITY ERROR: JWT_SECRET_KEY environment variable must be set and non-empty."
    )

JWT_ALGORITHM: str = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS: int = 12

ADMIN_USERNAME: str = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "")

# auto_error=False ensures missing Bearer headers consistently return 401 Unauthorized
bearer_scheme = HTTPBearer(auto_error=False)

_SCRIPT_BLOCK_RE = re.compile(r"<\s*(script|style)[^>]*>.*?<\s*/\s*\1\s*>", re.IGNORECASE | re.DOTALL)
_HTML_TAG_RE = re.compile(r"<[^>]*>")
_CONTROL_CHAR_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_CSV_DANGEROUS_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


# ── Client IP Helper ──────────────────────────────────────────────────────────

def get_client_ip(request: Request) -> str:
    """Extract client IP safely (first X-Forwarded-For hop or socket host)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


# ── Sliding-Window Rate Limiter ───────────────────────────────────────────────

class SlidingWindowLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, dq: Deque[float], now: float) -> None:
        cutoff = now - self.window_seconds
        while dq and dq[0] <= cutoff:
            dq.popleft()

    def check_or_raise(self, key: str, message: str = "Too many requests. Please try again later.") -> None:
        """Check whether key has exceeded the limit without recording a hit."""
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            self._prune(dq, now)
            if len(dq) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=message,
                    headers={"Retry-After": str(retry_after)},
                )

    def record_hit(self, key: str, message: str = "Too many requests. Please try again later.") -> None:
        """Check limit and record a request hit; raise 429 if limit exceeded."""
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            self._prune(dq, now)
            if len(dq) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=message,
                    headers={"Retry-After": str(retry_after)},
                )
            dq.append(now)

    def reset(self, key: str) -> None:
        """Clear recorded attempts for a key (e.g., on successful login)."""
        with self._lock:
            self._hits.pop(key, None)


# Singleton limiters
login_attempt_limiter = SlidingWindowLimiter(max_requests=5, window_seconds=600)
complaint_submit_limiter = SlidingWindowLimiter(max_requests=10, window_seconds=60)
ai_analyze_limiter = SlidingWindowLimiter(max_requests=20, window_seconds=60)


def rate_limit_complaint_submission(request: Request) -> None:
    """FastAPI dependency: limit POST /api/complaints/ to 10 submissions/min per IP."""
    complaint_submit_limiter.record_hit(
        get_client_ip(request),
        message="Too many complaint submissions from this IP. Please wait a minute.",
    )


def rate_limit_ai_analysis(request: Request) -> None:
    """FastAPI dependency: limit POST /api/ai/analyze to 20 scans/min per IP."""
    ai_analyze_limiter.record_hit(
        get_client_ip(request),
        message="Too many AI scan requests from this IP. Please wait a minute.",
    )


# ── Constant-Time Credential Verification & JWT ───────────────────────────────

def _verify_password(plain_password: str, configured_secret: str) -> bool:
    """Verify password using bcrypt (if hashed) or constant-time hmac.compare_digest."""
    if not configured_secret:
        return False

    if configured_secret.startswith(("$2a$", "$2b$", "$2y$")):
        try:
            from passlib.context import CryptContext

            pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
            return pwd_ctx.verify(plain_password, configured_secret)
        except ImportError:
            pass

    return hmac.compare_digest(
        plain_password.encode("utf-8"),
        configured_secret.encode("utf-8"),
    )


def verify_admin_credentials(username: str, password: str) -> bool:
    """Constant-time verification of municipal admin username & password."""
    user_ok = hmac.compare_digest(
        username.encode("utf-8"),
        ADMIN_USERNAME.encode("utf-8"),
    )
    pass_ok = _verify_password(password, ADMIN_PASSWORD)
    return bool(user_ok and pass_ok)


def create_access_token(subject: str) -> str:
    """Create a hardened HS256 JWT access token with explicit exp, iat, and sub claims."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    payload = {
        "sub": subject,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> str:
    """Decode and validate an HS256 JWT token, returning the subject username."""
    try:
        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["exp", "iat", "sub"]},
        )
        username: Optional[str] = payload.get("sub")
        if not username:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token payload.",
            )
        return username
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


def get_current_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> str:
    """FastAPI dependency — require a valid Bearer JWT and return admin username."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_access_token(credentials.credentials)


def get_optional_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[str]:
    """Optional JWT dependency: returns admin username if valid Bearer token is present, else None."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        return None
    try:
        return decode_access_token(credentials.credentials)
    except HTTPException:
        return None


# ── Sanitization & Privacy Helpers ────────────────────────────────────────────

def sanitize_text(value: Optional[str], max_length: int = 500) -> Optional[str]:
    """Strip script/style blocks, HTML tags, control characters, and trim length."""
    if value is None:
        return None
    cleaned = _SCRIPT_BLOCK_RE.sub("", value)
    cleaned = _HTML_TAG_RE.sub("", cleaned)
    cleaned = _CONTROL_CHAR_RE.sub("", cleaned).strip()
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length].strip()
    return cleaned or None


def sanitize_csv_cell(value: Any) -> str:
    """Prevent CSV formula/macro injection by prefixing risky leading characters with '."""
    if value is None:
        return ""
    text = str(value)
    if text.startswith(_CSV_DANGEROUS_PREFIXES):
        return f"'{text}"
    return text


def mask_phone(phone: Optional[str]) -> Optional[str]:
    """Mask reporter phone numbers for public endpoints (e.g., ******4321)."""
    if not phone:
        return None
    if "*" in phone:
        return phone
    digits = re.sub(r"\D", "", phone)
    if len(digits) <= 4:
        return "*" * len(digits) if digits else None
    return f"{'*' * (len(digits) - 4)}{digits[-4:]}"
