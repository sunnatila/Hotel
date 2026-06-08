"""Authentication endpoints: login, refresh, logout and current-user."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from hotelos_shared.auth import get_current_user, verify_password
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from hotelos_shared.models import User
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.rate_limit import limiter
from app.refresh_store import (
    lookup_refresh_token,
    revoke_refresh_token,
    store_refresh_token,
)
from app.schemas import (
    LoginRequest,
    LoginResponse,
    LogoutRequest,
    RefreshRequest,
    TokenResponse,
    UserInfo,
)
from app.security import create_jwt, generate_refresh_token
from app.services import user_service

logger = get_logger("auth.api")

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

_INVALID_CREDENTIALS = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Invalid username or password",
)


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="Log in with a username and password",
    responses={
        401: {"description": "Invalid credentials."},
        429: {"description": "Too many login attempts — rate limited."},
    },
)
@limiter.limit(settings.LOGIN_RATE_LIMIT)
async def login(
    request: Request,
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> LoginResponse:
    """Verify credentials and issue an access token + a refresh token.

    Rate limited to 5 attempts per minute per client IP.
    """
    user = await user_service.get_user_by_username(db, payload.username)
    if user is None or not user.active:
        raise _INVALID_CREDENTIALS
    if not verify_password(payload.password, user.password_hash):
        logger.info("login_failed", username=payload.username)
        raise _INVALID_CREDENTIALS

    access_token, expires_in = create_jwt(user)
    refresh_token = generate_refresh_token()
    await store_refresh_token(refresh_token, str(user.id))

    logger.info("login_succeeded", username=user.username, role=user.role.value)
    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserInfo.model_validate(user),
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Exchange a refresh token for a new access token",
    responses={401: {"description": "Invalid or expired refresh token."}},
)
async def refresh(
    payload: RefreshRequest, db: AsyncSession = Depends(get_db)
) -> TokenResponse:
    """Issue a new access token for a valid refresh token."""
    user_id = await lookup_refresh_token(payload.refresh_token)
    if user_id is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Invalid or expired refresh token"
        )

    user = await db.get(User, uuid.UUID(user_id))
    if user is None or not user.active:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "User no longer exists or is inactive"
        )

    access_token, expires_in = create_jwt(user)
    return TokenResponse(
        access_token=access_token, token_type="bearer", expires_in=expires_in
    )


@router.post("/logout", summary="Revoke a refresh token")
async def logout(payload: LogoutRequest) -> dict[str, str]:
    """Invalidate a refresh token so it can no longer be used."""
    revoked = await revoke_refresh_token(payload.refresh_token)
    return {"message": "Logged out" if revoked else "Token already invalid"}


@router.get(
    "/me",
    response_model=UserInfo,
    summary="Get the current authenticated user",
    responses={401: {"description": "Missing, invalid or expired token."}},
)
async def me(user: User = Depends(get_current_user)) -> UserInfo:
    """Return the profile of the user identified by the bearer token."""
    return UserInfo.model_validate(user)
