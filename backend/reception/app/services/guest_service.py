"""CRUD and queries for guests and stays."""

from __future__ import annotations

import uuid

from hotelos_shared.enums import StayStatus
from hotelos_shared.models import Guest, Stay
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession


async def create_guest(
    db: AsyncSession,
    *,
    full_name: str,
    passport: str,
    phone: str,
    email: str | None = None,
    notes: str | None = None,
) -> Guest:
    """Create and flush a new guest (id available afterwards, not committed)."""
    guest = Guest(
        full_name=full_name,
        passport=passport,
        phone=phone,
        email=email,
        notes=notes,
    )
    db.add(guest)
    await db.flush()
    return guest


async def get_guest(db: AsyncSession, guest_id: uuid.UUID) -> Guest | None:
    """Return a single guest by id, or None."""
    return await db.get(Guest, guest_id)


async def list_guest_stays(db: AsyncSession, guest_id: uuid.UUID) -> list[Stay]:
    """Return all stays for a guest, most recent first."""
    result = await db.execute(
        select(Stay).where(Stay.guest_id == guest_id).order_by(Stay.check_in_at.desc())
    )
    return list(result.scalars().all())


async def list_active_stays(db: AsyncSession) -> list[Stay]:
    """Return all stays that are currently checked in, most recent first."""
    result = await db.execute(
        select(Stay)
        .where(Stay.status == StayStatus.CHECKED_IN)
        .order_by(Stay.check_in_at.desc())
    )
    return list(result.scalars().all())


async def list_guests(
    db: AsyncSession,
    *,
    search: str | None = None,
    limit: int = 200,
) -> list[tuple[Guest, int, bool]]:
    """Return guests + their lifetime stay count + whether they're checked in
    right now. Newest-created first.

    `search` is matched case-insensitively against full_name and passport so
    a receptionist can type a few letters and find a returning guest.
    """
    stays_count = (
        select(Stay.guest_id, func.count(Stay.id).label("n"))
        .group_by(Stay.guest_id)
        .subquery()
    )
    active_sub = (
        select(Stay.guest_id).where(Stay.status == StayStatus.CHECKED_IN).subquery()
    )
    stmt = (
        select(
            Guest,
            func.coalesce(stays_count.c.n, 0),
            Guest.id.in_(select(active_sub.c.guest_id)),
        )
        .outerjoin(stays_count, Guest.id == stays_count.c.guest_id)
        .order_by(Guest.created_at.desc())
        .limit(min(max(limit, 1), 500))
    )
    if search:
        like = f"%{search.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Guest.full_name).like(like),
                func.lower(Guest.passport).like(like),
            )
        )
    rows = (await db.execute(stmt)).all()
    return [(g, int(n), bool(active)) for g, n, active in rows]
