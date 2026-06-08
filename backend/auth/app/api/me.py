"""Self-service endpoints under /api/auth/me."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from hotelos_shared.auth import (
    get_current_user,
    hash_password,
    verify_password,
)
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from hotelos_shared.models import SystemSetting, User
from hotelos_shared.utils.redis_client import get_redis
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("auth.me")

router = APIRouter(prefix="/api/auth/me", tags=["Me"])


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)
    confirm_password: str


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Change your own password and revoke every existing refresh token."""
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "new_password and confirm_password must match",
        )
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Current password is incorrect"
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "New password must differ from the current one",
        )

    user.password_hash = hash_password(payload.new_password)
    await db.commit()

    # Drop every refresh token for this user (key shape: hotelos:refresh:*:<uid>).
    redis = await get_redis()
    pattern = f"hotelos:refresh:*:{user.id}"
    deleted = 0
    async for key in redis.scan_iter(pattern):
        await redis.delete(key)
        deleted += 1

    logger.info(
        "password_changed", user_id=str(user.id), revoked_refresh_tokens=deleted
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


class NotificationPrefs(BaseModel):
    """Read-only view of ``notifications.*`` system settings.

    Available to *every* authenticated user, not just admins, so kitchen
    staff and receptionists can have their browsers play sounds and
    push notifications without seeing the rest of the admin settings.
    """

    browser_push: bool = False
    sound_kitchen: bool = False
    email_critical: str | None = None


def _as_bool(v: object, default: bool = False) -> bool:
    if isinstance(v, bool):
        return v
    if isinstance(v, str):
        return v.lower() == "true"
    return default


@router.get("/notifications", response_model=NotificationPrefs)
async def notification_prefs(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> NotificationPrefs:
    """Return only the notification-related system_settings keys."""
    keys = {
        "notifications.browser_push",
        "notifications.sound_kitchen",
        "notifications.email_critical",
    }
    result = await db.execute(select(SystemSetting).where(SystemSetting.key.in_(keys)))
    values = {row.key: row.value for row in result.scalars().all()}
    email_raw = values.get("notifications.email_critical")
    return NotificationPrefs(
        browser_push=_as_bool(values.get("notifications.browser_push")),
        sound_kitchen=_as_bool(values.get("notifications.sound_kitchen")),
        email_critical=email_raw if isinstance(email_raw, str) and email_raw else None,
    )
