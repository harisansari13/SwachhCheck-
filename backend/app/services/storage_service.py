"""
Image storage — Supabase bucket with local-filesystem fallback.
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

# Ensure the local fallback directory exists
UPLOADS_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def upload_image(
    file_bytes: bytes,
    filename: str,
    content_type: str = "image/jpeg",
) -> str:
    """Upload an image and return its public URL.

    Attempts Supabase Storage first; falls back to saving locally.
    """
    # Build a collision-free filename
    ext = os.path.splitext(filename)[1] or ".jpg"
    unique_name = f"{uuid.uuid4().hex}{ext}"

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
            print(f"[storage_service] Supabase upload failed, falling back to local: {exc}")

    # ── Local fallback ────────────────────────────────────────────────────
    local_path = UPLOADS_DIR / unique_name
    local_path.write_bytes(file_bytes)
    return f"/uploads/{unique_name}"
