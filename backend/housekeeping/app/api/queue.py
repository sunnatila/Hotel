"""Cleaning queue endpoints: list the queue, start and complete cleaning."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from hotelos_shared.db import get_db
from hotelos_shared.enums import RoomStatus
from hotelos_shared.logging import get_logger
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.cleaning_queue import is_priority_room, order_cleaning_queue
from app.dependencies import get_broker, require_housekeeping_role
from app.events.publishers import (
    publish_cleaning_started,
    publish_room_cleaned,
    publish_room_status_changed,
)
from app.metrics import CLEANINGS_COMPLETED, CLEANINGS_STARTED
from app.schemas import CleaningActionResponse, QueueItemDTO, StartCleaningRequest
from app.services import cleaner_service, room_service

logger = get_logger("housekeeping.queue")

router = APIRouter(
    prefix="/api/housekeeping",
    tags=["Cleaning queue"],
    dependencies=[Depends(require_housekeeping_role)],
)


@router.get(
    "/queue",
    response_model=list[QueueItemDTO],
    summary="List the cleaning queue",
)
async def get_queue(db: AsyncSession = Depends(get_db)) -> list[QueueItemDTO]:
    """Return all dirty rooms, priority floors first then most-recent vacate."""
    dirty_rooms = await room_service.list_dirty_rooms(db)
    active_floors = await room_service.get_active_floors(db)
    checkout_times = await room_service.get_checkout_times(
        db, [room.id for room in dirty_rooms]
    )

    ordered = order_cleaning_queue(
        dirty_rooms, active_floors=active_floors, checkout_times=checkout_times
    )

    items: list[QueueItemDTO] = []
    for room in ordered:
        item = QueueItemDTO.model_validate(room)
        item.priority = is_priority_room(room, active_floors)
        item.last_checkout = checkout_times.get(room.id)
        items.append(item)
    return items


@router.post(
    "/start/{room_id}",
    response_model=CleaningActionResponse,
    summary="Start cleaning a room",
    responses={
        404: {"description": "Room or cleaner not found."},
        409: {"description": "Room is not in the DIRTY state."},
    },
)
async def start_cleaning(
    room_id: uuid.UUID,
    payload: StartCleaningRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CleaningActionResponse:
    """Move a dirty room into the CLEANING state and emit an event."""
    broker = get_broker(request)

    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    if room.status != RoomStatus.DIRTY:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room is not awaiting cleaning (not DIRTY)"
        )

    cleaner = await cleaner_service.get_cleaner(db, payload.cleaner_id)
    if cleaner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cleaner not found")

    previous_status = room.status
    room.status = RoomStatus.CLEANING
    await cleaner_service.open_cleaning_log(db, room_id=room.id, cleaner_id=cleaner.id)
    await db.flush()
    await db.commit()

    logger.info("cleaning_started", room_number=room.number, cleaner_id=str(cleaner.id))

    await publish_cleaning_started(broker, room_id=room.id, cleaner_id=cleaner.id)
    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.CLEANING,
    )
    CLEANINGS_STARTED.inc()

    return CleaningActionResponse(
        room_id=room.id,
        room_number=room.number,
        status=room.status,
        message=f"Cleaning started for room {room.number}.",
    )


@router.post(
    "/complete/{room_id}",
    response_model=CleaningActionResponse,
    summary="Complete cleaning a room",
    responses={
        404: {"description": "Room not found."},
        409: {"description": "Room is not in the CLEANING state."},
    },
)
async def complete_cleaning(
    room_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CleaningActionResponse:
    """Mark a room clean (AVAILABLE), stamp last_cleaned and emit an event."""
    broker = get_broker(request)

    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    if room.status != RoomStatus.CLEANING:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room is not currently being cleaned"
        )

    previous_status = room.status
    room.status = RoomStatus.AVAILABLE  # clean and ready again
    room.last_cleaned = datetime.now(UTC)
    await cleaner_service.close_cleaning_log(db, room.id)
    await db.flush()
    await db.commit()

    logger.info("cleaning_completed", room_number=room.number)

    await publish_room_cleaned(broker, room_id=room.id)
    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.AVAILABLE,
    )
    CLEANINGS_COMPLETED.inc()

    return CleaningActionResponse(
        room_id=room.id,
        room_number=room.number,
        status=room.status,
        message=f"Room {room.number} is clean and available.",
    )


@router.post(
    "/cancel/{room_id}",
    response_model=CleaningActionResponse,
    summary="Cancel cleaning a room",
    responses={
        404: {"description": "Room not found."},
        409: {"description": "Room is not in the CLEANING state."},
    },
)
async def cancel_cleaning(
    room_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CleaningActionResponse:
    """Abandon an in-progress cleaning, returning the room to the DIRTY queue."""
    broker = get_broker(request)

    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    if room.status != RoomStatus.CLEANING:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room is not currently being cleaned"
        )

    previous_status = room.status
    room.status = RoomStatus.DIRTY
    await cleaner_service.close_cleaning_log(db, room.id)
    await db.flush()
    await db.commit()

    logger.info("cleaning_cancelled", room_number=room.number)

    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.DIRTY,
    )

    return CleaningActionResponse(
        room_id=room.id,
        room_number=room.number,
        status=room.status,
        message=f"Cleaning cancelled — room {room.number} is back in the queue.",
    )


@router.post(
    "/mark-dirty/{room_id}",
    response_model=CleaningActionResponse,
    summary="Mark a clean room as dirty (queue for re-cleaning)",
    responses={
        404: {"description": "Room not found."},
        409: {"description": "Room is not currently AVAILABLE."},
    },
)
async def mark_room_dirty(
    room_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CleaningActionResponse:
    """Return a clean (AVAILABLE) room to the DIRTY queue for re-cleaning."""
    broker = get_broker(request)

    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    if room.status != RoomStatus.AVAILABLE:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room is not currently available (clean)"
        )

    previous_status = room.status
    room.status = RoomStatus.DIRTY
    await db.commit()

    logger.info("room_marked_dirty", room_number=room.number)

    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.DIRTY,
    )

    return CleaningActionResponse(
        room_id=room.id,
        room_number=room.number,
        status=room.status,
        message=f"Room {room.number} marked dirty.",
    )
