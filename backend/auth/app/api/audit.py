"""Audit log query API: paginated, filterable read of the audit_logs table."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from hotelos_shared.auth import require_role
from hotelos_shared.db import get_db
from hotelos_shared.enums import UserRole
from hotelos_shared.models import AuditLog, User
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

require_admin_or_manager = require_role(UserRole.ADMIN, UserRole.MANAGER)

router = APIRouter(prefix="/api/auth/audit", tags=["Audit"])


class AuditLogDTO(BaseModel):
    id: int
    event_name: str
    actor: str | None
    payload: dict[str, Any]
    occurred_at: datetime


class AuditLogPage(BaseModel):
    total: int
    items: list[AuditLogDTO]


@router.get(
    "/logs",
    response_model=AuditLogPage,
    summary="Paginated, filterable audit log",
)
async def list_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    event_name: str | None = None,
    actor: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin_or_manager),
) -> AuditLogPage:
    """Return audit log rows, newest first, with optional filters."""
    filters = []
    if event_name:
        filters.append(AuditLog.event_name == event_name)
    if actor:
        filters.append(AuditLog.actor == actor)
    if since:
        filters.append(AuditLog.occurred_at >= since)
    if until:
        filters.append(AuditLog.occurred_at <= until)

    base = select(AuditLog)
    for f in filters:
        base = base.where(f)

    total = await db.scalar(select(func.count()).select_from(base.subquery()))

    rows = (
        (
            await db.execute(
                base.order_by(AuditLog.occurred_at.desc()).limit(limit).offset(offset)
            )
        )
        .scalars()
        .all()
    )

    return AuditLogPage(
        total=int(total or 0),
        items=[AuditLogDTO.model_validate(r, from_attributes=True) for r in rows],
    )
