"""Database queries for technicians."""

from __future__ import annotations

import uuid

from hotelos_shared.models import Technician
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def list_technicians(db: AsyncSession) -> list[Technician]:
    """Return every technician, ordered by name."""
    result = await db.execute(select(Technician).order_by(Technician.full_name))
    return list(result.scalars().all())


async def get_technician(
    db: AsyncSession, technician_id: uuid.UUID
) -> Technician | None:
    """Look up a technician by id."""
    return await db.get(Technician, technician_id)


async def get_free_technician(db: AsyncSession) -> Technician | None:
    """Return the next available (not busy) technician, locking the row.

    Uses ``FOR UPDATE SKIP LOCKED`` so two concurrent assignment attempts
    never pick the same technician — the second simply skips to the next.
    """
    result = await db.execute(
        select(Technician)
        .where(Technician.busy.is_(False))
        .order_by(Technician.full_name)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    return result.scalars().first()
