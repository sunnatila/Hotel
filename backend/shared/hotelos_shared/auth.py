"""Authentication: password hashing, JWT tokens and FastAPI dependencies."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .db import get_db
from .enums import UserRole
from .models import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
_bearer_scheme = HTTPBearer(auto_error=True)


def hash_password(plain: str) -> str:
    """Return a bcrypt hash of a plaintext password."""
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    """Check a plaintext password against a bcrypt hash."""
    return pwd_context.verify(plain, hashed)


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    """Create a signed JWT access token embedding ``data`` plus an expiry claim."""
    to_encode = dict(data)
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    """Decode and verify a JWT, raising 401 if it is invalid or expired."""
    try:
        return jwt.decode(
            token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM]
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


async def _resolve_api_token(raw_token: str, db: AsyncSession) -> User | None:
    """Look up a `hos_`-prefixed API token, return the owning user when valid."""
    import hashlib
    from datetime import datetime

    from sqlalchemy import select

    from .models import ApiToken

    digest = hashlib.sha256(raw_token.encode()).hexdigest()
    token = await db.scalar(select(ApiToken).where(ApiToken.token_hash == digest))
    if token is None:
        return None
    now = datetime.now(UTC)
    if token.revoked_at is not None:
        return None
    if token.expires_at is not None and token.expires_at < now:
        return None

    token.last_used_at = now
    await db.commit()

    return await db.get(User, token.created_by)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """FastAPI dependency: resolve the ``User`` for the bearer token, or raise 401.

    Accepts two token formats:
      * A signed JWT (`eyJ...`) issued by /api/auth/login — the user_id is in
        the ``sub`` claim.
      * A long-lived API token (``hos_...``) issued from the Integrations tab.
    """
    raw = credentials.credentials

    if raw.startswith("hos_"):
        user = await _resolve_api_token(raw, db)
        if user is None or not user.active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or revoked API token",
            )
        return user

    payload = decode_token(raw)
    subject = payload.get("sub")
    if subject is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is missing a subject",
        )
    try:
        user_id = uuid.UUID(str(subject))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token subject is not a valid user id",
        ) from exc

    user = await db.get(User, user_id)
    if user is None or not user.active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )
    return user


def require_role(*roles: UserRole):
    """Build a dependency that allows only the given roles, raising 403 otherwise.

    Usage::

        @router.get("/admin", dependencies=[Depends(require_role(UserRole.ADMIN))])
        async def admin_only():
            ...
    """

    async def _role_checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this operation",
            )
        return user

    return _role_checker
