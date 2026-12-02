"""
File upload security:
- Strict 10 MB upload cap (413 Payload Too Large)
- Genuine binary image verification via PIL.Image.verify() (400/415)
- Whitelist ONLY JPEG, PNG, and WEBP
- EXIF transposition + metadata stripping via clean re-encoding
- Cryptographic UUID filenames ignoring all user-supplied names
"""
from __future__ import annotations

import io
import uuid
from typing import Tuple

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGE_BYTES: int = 10 * 1024 * 1024  # 10 MB
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}


async def read_and_sanitize_image(file: UploadFile) -> Tuple[bytes, str, str]:
    """Read an uploaded image securely, verify binary structure, strip EXIF, and re-encode.

    Returns ``(clean_bytes, safe_uuid_filename, safe_content_type)``.
    """
    if file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image file is required.",
        )

    # Read up to MAX_IMAGE_BYTES + 1 byte to enforce cap without unbounded memory allocation
    raw_bytes = await file.read(MAX_IMAGE_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Uploaded image exceeds the maximum 10 MB size limit.",
        )

    # 1. Verify genuine image structure and whitelisted format
    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe_img:
            detected_format = (probe_img.format or "").upper()
            probe_img.verify()
    except (UnidentifiedImageError, Exception) as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Invalid or unsupported file. Only genuine JPEG, PNG, or WEBP images are allowed.",
        ) from exc

    if detected_format not in ALLOWED_IMAGE_FORMATS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported image format '{detected_format}'. Allowed: JPEG, PNG, WEBP.",
        )

    # 2. Re-open, apply EXIF orientation transpose, and re-encode without raw EXIF metadata
    try:
        with Image.open(io.BytesIO(raw_bytes)) as src_img:
            transposed = ImageOps.exif_transpose(src_img)
            out_buf = io.BytesIO()

            if detected_format == "PNG":
                clean_img = transposed.convert("RGBA" if transposed.mode in ("RGBA", "LA", "P") else "RGB")
                clean_img.save(out_buf, format="PNG", optimize=True)
                safe_ext = "png"
                safe_mime = "image/png"
            else:
                # Re-encode JPEG / WEBP cleanly as stripped JPEG for universal compatibility
                clean_img = transposed.convert("RGB")
                clean_img.save(out_buf, format="JPEG", quality=88, optimize=True)
                safe_ext = "jpg"
                safe_mime = "image/jpeg"

            clean_bytes = out_buf.getvalue()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not decode image data safely.",
        ) from exc

    # 3. Generate cryptographic UUID filename ignoring client filename completely
    safe_filename = f"{uuid.uuid4().hex}.{safe_ext}"
    return clean_bytes, safe_filename, safe_mime
