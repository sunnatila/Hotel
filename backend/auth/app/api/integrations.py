"""Settings → Integrations: Telegram bot + SMTP config + live "test" endpoints.

Config lives in ``system_settings`` under the ``integrations.<kind>.*``
key prefix so admins can edit it through the same generic settings
mechanism, and so it's covered by the standard backup/restore flow.
"""

from __future__ import annotations

import asyncio
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.auth import require_role
from hotelos_shared.db import get_db
from hotelos_shared.enums import UserRole
from hotelos_shared.logging import get_logger
from hotelos_shared.models import SystemSetting, User
from hotelos_shared.settings_cache import invalidate_setting
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("auth.integrations")

router = APIRouter(prefix="/api/admin/integrations", tags=["Integrations"])

require_admin = require_role(UserRole.ADMIN)


# ---------------------------------------------------------------------------
# Config schemas — one model per kind, every field optional so PATCH can
# do partial updates without re-supplying secrets.
# ---------------------------------------------------------------------------


class TelegramConfig(BaseModel):
    """Stored under keys ``integrations.telegram.{bot_token,default_chat_id,enabled}``."""

    enabled: bool | None = None
    bot_token: str | None = Field(default=None, max_length=256)
    default_chat_id: str | None = Field(default=None, max_length=64)


class SmtpConfig(BaseModel):
    """Stored under
    ``integrations.smtp.{host,port,use_tls,username,password,from_address,enabled}``."""

    enabled: bool | None = None
    host: str | None = Field(default=None, max_length=255)
    port: int | None = Field(default=None, gt=0, lt=65536)
    use_tls: bool | None = None
    username: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, max_length=255)
    from_address: str | None = Field(default=None, max_length=255)


class TelegramTestRequest(BaseModel):
    chat_id: str | None = None
    message: str = "✅ HotelOS Telegram integration is wired up correctly."


class SmtpTestRequest(BaseModel):
    # Validated as a non-empty string with a "@" — keeping EmailStr would
    # require the heavier `email_validator` dep that isn't pulled in.
    to: str = Field(min_length=3, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    subject: str = "HotelOS SMTP test"
    body: str = "If you see this email, your SMTP credentials are working."


class IntegrationsView(BaseModel):
    """The combined view the frontend reads on first load."""

    telegram: dict[str, Any]
    smtp: dict[str, Any]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _read_prefix(db: AsyncSession, prefix: str) -> dict[str, Any]:
    """Pull every ``system_settings`` row whose key starts with ``prefix.``.

    Returns a flat ``{short_key: value}`` map — e.g. for prefix ``"integrations.telegram"``
    the row ``integrations.telegram.bot_token`` is returned as ``bot_token``.
    """
    result = await db.execute(
        select(SystemSetting).where(SystemSetting.key.like(f"{prefix}.%"))
    )
    out: dict[str, Any] = {}
    for row in result.scalars().all():
        short = row.key[len(prefix) + 1 :]
        out[short] = row.value
    return out


async def _write_prefix(
    db: AsyncSession, prefix: str, payload: dict[str, Any], actor_id: Any
) -> None:
    """Upsert each key under ``prefix.<short>``. Skips fields whose value is None."""
    for short, value in payload.items():
        if value is None:
            continue
        full_key = f"{prefix}.{short}"
        row = await db.scalar(
            select(SystemSetting).where(SystemSetting.key == full_key)
        )
        if row is None:
            db.add(SystemSetting(key=full_key, value=value, updated_by=actor_id))
        else:
            row.value = value
            row.updated_by = actor_id
        await invalidate_setting(full_key)


def _redact(d: dict[str, Any], *secret_keys: str) -> dict[str, Any]:
    """Return a copy of ``d`` with secret values replaced by a placeholder.

    The frontend uses the placeholder to render the field as "set, value
    hidden" without ever shipping the real secret back to the browser.
    """
    safe = dict(d)
    for k in secret_keys:
        if safe.get(k):
            safe[k] = "•••••"
    return safe


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------


@router.get("", response_model=IntegrationsView)
async def list_integrations(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> IntegrationsView:
    """Combined view — Telegram + SMTP config with secrets redacted."""
    tg = await _read_prefix(db, "integrations.telegram")
    sm = await _read_prefix(db, "integrations.smtp")
    return IntegrationsView(
        telegram=_redact(tg, "bot_token"),
        smtp=_redact(sm, "password"),
    )


@router.patch("/telegram", response_model=dict[str, Any])
async def update_telegram(
    payload: TelegramConfig,
    db: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
) -> dict[str, Any]:
    """Partial-update of Telegram bot config. Pass only fields that change."""
    await _write_prefix(
        db, "integrations.telegram", payload.model_dump(exclude_unset=True), actor.id
    )
    await db.commit()
    logger.info("integrations_telegram_updated", fields=list(payload.model_fields_set))
    fresh = await _read_prefix(db, "integrations.telegram")
    return _redact(fresh, "bot_token")


@router.patch("/smtp", response_model=dict[str, Any])
async def update_smtp(
    payload: SmtpConfig,
    db: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
) -> dict[str, Any]:
    """Partial-update of SMTP config. Pass only fields that change."""
    await _write_prefix(
        db, "integrations.smtp", payload.model_dump(exclude_unset=True), actor.id
    )
    await db.commit()
    logger.info("integrations_smtp_updated", fields=list(payload.model_fields_set))
    fresh = await _read_prefix(db, "integrations.smtp")
    return _redact(fresh, "password")


@router.post("/telegram/test", response_model=dict[str, Any])
async def test_telegram(
    payload: TelegramTestRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> dict[str, Any]:
    """Send a real test message via the Telegram Bot API.

    Returns the chat title (if available) so the admin sees confirmation
    they reached the right chat. 4xx from Telegram is surfaced as 400 here.
    """
    cfg = await _read_prefix(db, "integrations.telegram")
    bot_token = cfg.get("bot_token")
    chat_id = payload.chat_id or cfg.get("default_chat_id")
    if not bot_token:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Bot token not configured")
    if not chat_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Chat ID not configured")

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            url, json={"chat_id": chat_id, "text": payload.message}
        )
    body = (
        resp.json()
        if resp.headers.get("content-type", "").startswith("application/json")
        else {}
    )
    if resp.status_code >= 400 or not body.get("ok"):
        detail = body.get("description") or f"Telegram returned HTTP {resp.status_code}"
        logger.warning("telegram_test_failed", code=resp.status_code, detail=detail)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Telegram: {detail}")
    result = body.get("result", {})
    chat = result.get("chat", {})
    logger.info(
        "telegram_test_sent", chat_id=chat_id, message_id=result.get("message_id")
    )
    return {
        "ok": True,
        "chat_id": str(chat.get("id", chat_id)),
        "chat_title": chat.get("title") or chat.get("first_name"),
    }


def _send_email_sync(
    *,
    host: str,
    port: int,
    use_tls: bool,
    username: str | None,
    password: str | None,
    from_addr: str,
    to_addr: str,
    subject: str,
    body: str,
) -> None:
    """Blocking SMTP send. Runs under ``asyncio.to_thread`` so we don't
    hold up the event loop on a slow remote server."""
    msg = EmailMessage()
    msg["From"] = from_addr
    msg["To"] = to_addr
    msg["Subject"] = subject
    msg.set_content(body)

    if use_tls:
        ctx = ssl.create_default_context()
        with smtplib.SMTP(host, port, timeout=15) as smtp:
            smtp.starttls(context=ctx)
            if username:
                smtp.login(username, password or "")
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as smtp:
            if username:
                smtp.login(username, password or "")
            smtp.send_message(msg)


@router.post("/smtp/test", response_model=dict[str, Any])
async def test_smtp(
    payload: SmtpTestRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> dict[str, Any]:
    """Send a real email via the configured SMTP server.

    Surfaces ``smtplib`` errors as 400 with the message — connection
    refused, auth failed, etc. all read back clearly to the admin.
    """
    cfg = await _read_prefix(db, "integrations.smtp")
    host = cfg.get("host")
    port = cfg.get("port")
    from_addr = cfg.get("from_address")
    if not host or not port or not from_addr:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "SMTP host/port/from address must be set first",
        )

    try:
        await asyncio.to_thread(
            _send_email_sync,
            host=host,
            port=int(port),
            use_tls=bool(cfg.get("use_tls", True)),
            username=cfg.get("username"),
            password=cfg.get("password"),
            from_addr=from_addr,
            to_addr=str(payload.to),
            subject=payload.subject,
            body=payload.body,
        )
    except smtplib.SMTPException as exc:
        logger.warning("smtp_test_failed", error=str(exc))
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"SMTP: {exc}") from exc
    except OSError as exc:  # connection refused, DNS failure, etc.
        logger.warning("smtp_test_failed", error=str(exc))
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"SMTP connection: {exc}",
        ) from exc

    logger.info("smtp_test_sent", to=str(payload.to), host=host)
    return {"ok": True, "to": str(payload.to)}
