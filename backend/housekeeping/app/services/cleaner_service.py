"""Database queries for cleaners and cleaning logs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from hotelos_shared.models import Cleaner, CleaningLog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def list_cleaners(db: AsyncSession) -> list[Cleaner]:
    """Return every cleaner, ordered by name."""
    result = await db.execute(select(Cleaner).order_by(Cleaner.full_name))
    return list(result.scalars().all())


async def get_cleaner(db: AsyncSession, cleaner_id: uuid.UUID) -> Cleaner | None:
    """Return a single cleaner by id, or None."""
    return await db.get(Cleaner, cleaner_id)


async def open_cleaning_log(
    db: AsyncSession, *, room_id: uuid.UUID, cleaner_id: uuid.UUID
) -> CleaningLog:
    """Create and flush a cleaning log entry marking a started cleaning job."""
    log = CleaningLog(
        room_id=room_id,
        cleaner_id=cleaner_id,
        started_at=datetime.now(UTC),
    )
    db.add(log)
    await db.flush()
    return log


async def close_cleaning_log(db: AsyncSession, room_id: uuid.UUID) -> None:
    """Mark the latest open cleaning log for a room as completed."""
    result = await db.execute(
        select(CleaningLog)
        .where(
            CleaningLog.room_id == room_id,
            CleaningLog.completed_at.is_(None),
        )
        .order_by(CleaningLog.started_at.desc())
    )
    log = result.scalars().first()
    if log is not None:
        log.completed_at = datetime.now(UTC)
