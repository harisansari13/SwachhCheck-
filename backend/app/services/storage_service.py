"""
Image storage — Supabase bucket with local-filesystem fallback.
Uses strictly cryptographic UUID filenames derived from verified MIME types.
"""
from __future__ import annotations

import os
import uuid
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")
SUPABASE_BUCKET: str = os.getenv("SUPABASE_BUCKET", "complaint-images")

UPLOADS_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

_MIME_TO_EXT = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def upload_image(
    file_bytes: bytes,
    filename: str = "",
    content_type: str = "image/jpeg",
) -> str:
    """Upload verified image bytes using a random UUID filename and return its public URL."""
    safe_ext = _MIME_TO_EXT.get(content_type.lower(), ".jpg")
    unique_name = f"{uuid.uuid4().hex}{safe_ext}"

    # ── Supabase Storage ──────────────────────────────────────────────────
    if SUPABASE_URL and SUPABASE_KEY:
        try:
            from supabase import create_client

            client = create_client(SUPABASE_URL, SUPABASE_KEY)
            path_in_bucket = f"complaints/{unique_name}"
            client.storage.from_(SUPABASE_BUCKET).upload(
                path_in_bucket,
                file_bytes,
                file_options={"content-type": content_type},
            )
            public_url = client.storage.from_(SUPABASE_BUCKET).get_public_url(
                path_in_bucket
            )
            return public_url
        except Exception as exc:  # noqa: BLE001
            print(f"[storage_service] Supabase upload fallback triggered: {type(exc).__name__}")

    # ── Local fallback ────────────────────────────────────────────────────
    local_path = UPLOADS_DIR / unique_name
    local_path.write_bytes(file_bytes)
    return f"/uploads/{unique_name}"
