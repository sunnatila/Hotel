"""Token helpers — access (JWT) and refresh tokens."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime

from hotelos_shared.auth import create_access_token
from hotelos_shared.models import User

from app.config import settings


def create_jwt(user: User) -> tuple[str, int]:
    """Build an access token for a user.

    Returns ``(token, expires_in_seconds)``. The JWT carries the claims
    ``sub``, ``role``, ``iat`` and ``jti`` (and ``exp``, added by the shared
    helper).
    """
    issued_at = datetime.now(UTC)
    token = create_access_token(
        {
            "sub": str(user.id),
            "role": user.role.value,
            "iat": issued_at,
            "jti": str(uuid.uuid4()),
        }
    )
    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return token, expires_in


def generate_refresh_token() -> str:
    """Return a fresh, random 256-bit (32-byte) refresh token."""
    return secrets.token_urlsafe(32)


def hash_refresh_token(token: str) -> str:
    """Return the SHA-256 hex digest of a refresh token.

    Only the hash is stored server-side, so a Redis dump never exposes
    usable refresh tokens.
    """
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
