"""Database queries for rooms and the cleaning queue."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import datetime

from hotelos_shared.enums import RoomStatus, StayStatus
from hotelos_shared.models import Room, Stay
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession


async def get_room(db: AsyncSession, room_id: uuid.UUID) -> Room | None:
    """Return a single room by id, or None."""
    return await db.get(Room, room_id)


async def list_dirty_rooms(db: AsyncSession) -> list[Room]:
    """Return every room currently in the DIRTY state."""
    result = await db.execute(
        select(Room).where(Room.status == RoomStatus.DIRTY).order_by(Room.number)
    )
    return list(result.scalars().all())


async def get_active_floors(db: AsyncSession) -> set[int]:
    """Return the set of floors that currently have occupied rooms."""
    result = await db.execute(
        select(Room.floor).where(Room.status == RoomStatus.OCCUPIED).distinct()
    )
    return {floor for (floor,) in result.all()}


async def get_checkout_times(
    db: AsyncSession, room_ids: Sequence[uuid.UUID]
) -> dict[uuid.UUID, datetime]:
    """Return the most recent check-out time per room, for the given rooms."""
    if not room_ids:
        return {}
    result = await db.execute(
        select(Stay.room_id, func.max(Stay.check_out_at))
        .where(
            Stay.room_id.in_(room_ids),
            Stay.status == StayStatus.CHECKED_OUT,
        )
        .group_by(Stay.room_id)
    )
    return {room_id: checkout for room_id, checkout in result.all() if checkout}
