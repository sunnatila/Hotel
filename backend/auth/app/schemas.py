"""Pydantic request/response schemas for the auth API."""

from __future__ import annotations

import uuid
from datetime import datetime

from hotelos_shared.enums import UserRole
from pydantic import BaseModel, ConfigDict, Field


class UserInfo(BaseModel):
    """Compact user profile returned with a login response and from /me."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    full_name: str
    role: UserRole


class UserDTO(BaseModel):
    """Full user record returned by the user-management endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    full_name: str
    role: UserRole
    active: bool
    created_at: datetime


# --- Authentication ---------------------------------------------------------


class LoginRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"example": {"username": "admin", "password": "admin123"}}
    )

    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class LoginResponse(BaseModel):
    """Result of a successful login."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserInfo


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class TokenResponse(BaseModel):
    """A freshly issued access token (from /refresh)."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int


class LogoutRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


# --- User management --------------------------------------------------------


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "username": "jdoe",
                "password": "s3cure-pass",
                "full_name": "Jane Doe",
                "role": "receptionist",
            }
        }
    )

    username: str = Field(min_length=1)
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=1)
    role: UserRole


class UpdateUserRequest(BaseModel):
    """All fields optional — only the supplied ones are changed."""

    full_name: str | None = None
    role: UserRole | None = None
    active: bool | None = None
    password: str | None = Field(default=None, min_length=6)
