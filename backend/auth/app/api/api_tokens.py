"""Personal API tokens — created from Settings → Integrations."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from hotelos_shared.auth import require_role
from hotelos_shared.db import get_db
from hotelos_shared.enums import UserRole
from hotelos_shared.models import ApiToken, User
from pydantic import BaseModel, Field
from sqlalchemy import delete as sa_delete
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/api/admin/api-tokens", tags=["API tokens"])

require_admin = require_role(UserRole.ADMIN)


class TokenDTO(BaseModel):
    id: uuid.UUID
    name: str
    scopes: list[str]
    created_at: datetime
    expires_at: datetime | None
    last_used_at: datetime | None
    revoked_at: datetime | None


class CreateTokenRequest(BaseModel):
    name: str = Field(min_length=1)
    scopes: list[Literal["read", "write", "admin"]] = Field(min_length=1)
    expires_in_days: int | None = None  # None = never expires


class UpdateTokenRequest(BaseModel):
    """Patch a token's metadata. Every field is optional; only provided
    fields are updated. The token secret itself is never editable —
    revoke + create a new one for that."""

    name: str | None = Field(default=None, min_length=1)
    scopes: list[Literal["read", "write", "admin"]] | None = Field(
        default=None, min_length=1
    )
    # Either `expires_in_days` (relative from now) or `clear_expiry=True` to
    # make the token never expire. They are mutually exclusive.
    expires_in_days: int | None = None
    clear_expiry: bool = False


class CreateTokenResponse(BaseModel):
    """Response on creation — `token` is shown ONCE."""

    id: uuid.UUID
    name: str
    scopes: list[str]
    expires_at: datetime | None
    token: str


def _generate_token() -> tuple[str, str]:
    """Return ``(plain_token, sha256_hash)``."""
    raw = "hos_" + secrets.token_urlsafe(32)
    digest = hashlib.sha256(raw.encode()).hexdigest()
    return raw, digest


@router.get("", response_model=list[TokenDTO])
async def list_tokens(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> list[TokenDTO]:
    rows = (
        (await db.execute(select(ApiToken).order_by(ApiToken.created_at.desc())))
        .scalars()
        .all()
    )
    return [TokenDTO.model_validate(r, from_attributes=True) for r in rows]


@router.post(
    "", response_model=CreateTokenResponse, status_code=status.HTTP_201_CREATED
)
async def create_token(
    payload: CreateTokenRequest,
    db: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
) -> CreateTokenResponse:
    raw, digest = _generate_token()
    expires_at: datetime | None = None
    if payload.expires_in_days is not None:
        expires_at = datetime.now(UTC) + timedelta(days=payload.expires_in_days)

    token = ApiToken(
        name=payload.name,
        token_hash=digest,
        scopes=list(payload.scopes),
        created_by=actor.id,
        expires_at=expires_at,
    )
    db.add(token)
    await db.commit()
    await db.refresh(token)

    return CreateTokenResponse(
        id=token.id,
        name=token.name,
        scopes=token.scopes,
        expires_at=token.expires_at,
        token=raw,
    )


@router.patch("/{token_id}", response_model=TokenDTO)
async def update_token(
    token_id: uuid.UUID,
    payload: UpdateTokenRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> TokenDTO:
    """Edit a token's name, scopes, or expiry. The hash is never touched."""
    token = await db.get(ApiToken, token_id)
    if token is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Token not found")
    if token.revoked_at is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Cannot edit a revoked token; delete it instead."
        )
    if payload.clear_expiry and payload.expires_in_days is not None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Pass either expires_in_days OR clear_expiry, not both.",
        )

    if payload.name is not None:
        token.name = payload.name
    if payload.scopes is not None:
        token.scopes = list(payload.scopes)
    if payload.clear_expiry:
        token.expires_at = None
    elif payload.expires_in_days is not None:
        token.expires_at = datetime.now(UTC) + timedelta(days=payload.expires_in_days)

    await db.commit()
    await db.refresh(token)
    return TokenDTO.model_validate(token, from_attributes=True)


@router.delete("/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_or_delete_token(
    token_id: uuid.UUID,
    hard: bool = Query(
        default=False,
        description="If true, hard-delete the row. Otherwise mark revoked_at.",
    ),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin),
) -> None:
    """Revoke (soft) by default; pass ``?hard=true`` to permanently delete."""
    token = await db.get(ApiToken, token_id)
    if token is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Token not found")

    if hard:
        await db.execute(sa_delete(ApiToken).where(ApiToken.id == token_id))
        await db.commit()
        return None

    if token.revoked_at is None:
        token.revoked_at = datetime.now(UTC)
        await db.commit()
    return None
