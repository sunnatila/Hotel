"""Database queries for rooms."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from hotelos_shared.enums import Proximity, RoomStatus, RoomType, StayStatus
from hotelos_shared.models import CleaningLog, Guest, Room, Stay
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Re-export so consumers can spell type hints without re-importing.
__all__ = [
    "list_rooms",
    "list_rooms_with_active_guest",
    "open_cleaning_started_at",
    "get_room",
    "get_room_stay_history",
    "create_room",
    "update_room",
    "delete_room",
    "bulk_adjust_rate",
    "Decimal",
    "Proximity",
    "RoomType",
]


async def list_rooms(db: AsyncSession) -> list[Room]:
    """Return every room, ordered by room number."""
    result = await db.execute(select(Room).order_by(Room.number))
    return list(result.scalars().all())


async def get_room(db: AsyncSession, room_id: uuid.UUID) -> Room | None:
    """Return a single room by id with its stays eager-loaded, or None.

    Eager-loading ``stays`` lets the ``RoomDetailDTO`` serialize without
    triggering a lazy load outside the async context.
    """
    result = await db.execute(
        select(Room).where(Room.id == room_id).options(selectinload(Room.stays))
    )
    return result.scalar_one_or_none()


async def list_rooms_with_active_guest(
    db: AsyncSession,
) -> list[tuple[Room, Stay | None, Guest | None]]:
    """Return every room paired with its current stay and guest, if occupied."""
    rooms = await list_rooms(db)

    result = await db.execute(
        select(Stay, Guest)
        .join(Guest, Stay.guest_id == Guest.id)
        .where(Stay.status == StayStatus.CHECKED_IN)
    )
    active: dict[uuid.UUID, tuple[Stay, Guest]] = {
        stay.room_id: (stay, guest) for stay, guest in result.all()
    }

    return [(room, *active.get(room.id, (None, None))) for room in rooms]


async def open_cleaning_started_at(
    db: AsyncSession,
) -> dict[uuid.UUID, datetime]:
    """Map ``room_id -> started_at`` for every currently-open cleaning log.

    Used by the rooms list endpoint to expose a 1-hour countdown on
    rooms in CLEANING state. A room has at most one open log (the
    housekeeping service closes the previous one when a new one starts),
    so a flat dict is enough.
    """
    result = await db.execute(
        select(CleaningLog.room_id, CleaningLog.started_at).where(
            CleaningLog.completed_at.is_(None)
        )
    )
    return {room_id: started_at for room_id, started_at in result.all()}


async def get_room_stay_history(db: AsyncSession, room_id: uuid.UUID) -> list[Stay]:
    """Return all stays for a room, most recent first."""
    result = await db.execute(
        select(Stay).where(Stay.room_id == room_id).order_by(Stay.check_in_at.desc())
    )
    return list(result.scalars().all())


async def create_room(
    db: AsyncSession,
    *,
    number: int,
    floor: int,
    type: RoomType,
    status: RoomStatus,
    nightly_rate: Decimal,
    proximity: Proximity,
) -> Room:
    """Insert a new room. Caller is responsible for the commit."""
    room = Room(
        number=number,
        floor=floor,
        type=type,
        status=status,
        nightly_rate=nightly_rate,
        proximity=proximity,
    )
    db.add(room)
    await db.flush()
    return room


async def update_room(
    db: AsyncSession,
    room: Room,
    *,
    number: int | None = None,
    floor: int | None = None,
    type: RoomType | None = None,
    status: RoomStatus | None = None,
    nightly_rate: Decimal | None = None,
    proximity: Proximity | None = None,
) -> Room:
    """Patch the given room — `None` means leave that field alone."""
    if number is not None:
        room.number = number
    if floor is not None:
        room.floor = floor
    if type is not None:
        room.type = type
    if status is not None:
        room.status = status
    if nightly_rate is not None:
        room.nightly_rate = nightly_rate
    if proximity is not None:
        room.proximity = proximity
    await db.flush()
    return room


async def delete_room(db: AsyncSession, room: Room) -> None:
    """Hard-delete a room. Caller must handle ``IntegrityError`` — a room
    with historical stays will fail the FK check and should be marked
    ``out_of_service`` instead."""
    await db.delete(room)
    await db.flush()


async def bulk_adjust_rate(
    db: AsyncSession,
    *,
    percent_change: Decimal | None,
    absolute_change: Decimal | None,
    room_type: RoomType | None,
) -> int:
    """Apply a sweep to ``nightly_rate``. Returns row count.

    Exactly one of ``percent_change`` / ``absolute_change`` should be set;
    if both are None, no-op. Negative results are clamped to 0.01 so we
    never write a non-positive rate.
    """
    from decimal import Decimal as _D

    stmt = select(Room)
    if room_type is not None:
        stmt = stmt.where(Room.type == room_type)
    rooms = list((await db.execute(stmt)).scalars().all())

    updated = 0
    for room in rooms:
        new_rate = room.nightly_rate
        if percent_change is not None:
            new_rate = (new_rate * (_D("100") + percent_change) / _D("100")).quantize(
                _D("0.01")
            )
        elif absolute_change is not None:
            new_rate = (new_rate + absolute_change).quantize(_D("0.01"))
        else:
            continue
        if new_rate <= 0:
            new_rate = _D("0.01")
        if new_rate != room.nightly_rate:
            room.nightly_rate = new_rate
            updated += 1
    await db.flush()
    return updated
