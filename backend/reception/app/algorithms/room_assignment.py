"""Room assignment algorithm — a 5-criteria sequential filter.

Implements the algorithm exactly as designed in the BTEC report:

  1. Filter by room type            (hard filter)
  2. Filter by status = clean       (hard filter; "clean" maps to AVAILABLE)
  3. Floor preference               (soft  — falls back to all floors)
  4. Sort by last_cleaned ascending (longest-clean room first)
  5. Proximity preference           (soft tie-breaker)
  6. The whole query runs under SELECT ... FOR UPDATE so two concurrent
     check-ins can never be assigned the same room (test scenario TS-06).
  7. Returns the chosen room, or raises HTTPException(409) if none qualify.
"""

from __future__ import annotations

from fastapi import HTTPException, status
from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from hotelos_shared.models import Room
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

# Domain mapping: an AVAILABLE room is one that is "clean" and ready to assign.
ASSIGNABLE_STATUS = RoomStatus.AVAILABLE


async def assign_room(
    db: AsyncSession,
    *,
    room_type: RoomType,
    floor_preference: int | None = None,
    proximity_preference: Proximity | None = None,
) -> Room:
    """Pick the best available room for the given preferences.

    Must be called inside an open transaction: the candidate rows are locked
    with ``FOR UPDATE`` and stay locked until the caller commits, which is what
    prevents the TS-06 double-assignment race.
    """
    # Criteria 1 & 2 (hard filters), 4 (ordering) and 6 (row lock).
    base_stmt = (
        select(Room)
        .where(Room.type == room_type)  # 1. room type
        .where(Room.status == ASSIGNABLE_STATUS)  # 2. status == clean/available
        .order_by(Room.last_cleaned.asc().nulls_first())  # 4. longest-clean first
        .with_for_update()  # 6. SELECT ... FOR UPDATE (prevents TS-06 race)
    )

    # Criterion 3: floor preference is *soft* — try the preferred floor first,
    # then fall back to every floor if that yields nothing.
    candidates: list[Room] = []
    if floor_preference is not None:
        result = await db.execute(base_stmt.where(Room.floor == floor_preference))
        candidates = list(result.scalars().all())
    if not candidates:
        result = await db.execute(base_stmt)
        candidates = list(result.scalars().all())

    # Criterion 7: nothing survived the hard filters -> no room to give.
    if not candidates:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No rooms available",
        )

    # Criterion 5: proximity preference is a *soft* tie-breaker — narrow to
    # rooms that match it when any exist, otherwise keep the full set.
    if proximity_preference is not None:
        matching = [r for r in candidates if r.proximity == proximity_preference]
        if matching:
            candidates = matching

    # `candidates` is still ordered by last_cleaned ascending, so the first
    # entry is the longest-clean room — that is our pick.
    return candidates[0]
