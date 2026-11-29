"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class ComplaintCreate(BaseModel):
    """Payload for creating a waste complaint."""

    title: str = Field(..., min_length=3, max_length=150)
    description: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class ComplaintStatusUpdate(BaseModel):
    """Payload for updating a complaint's resolution status."""

    status: str = Field(..., pattern="^(pending|in_progress|resolved|rejected)$")


class ComplaintResponse(BaseModel):
    """Serialized complaint returned by the API."""

    id: int
    title: str
    description: Optional[str] = None
    latitude: float
    longitude: float
    image_url: Optional[str] = None
    detected_class: Optional[str] = None
    confidence: Optional[float] = None
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminLoginRequest(BaseModel):
    """Admin login credentials."""

    username: str
    password: str


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
