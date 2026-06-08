"""Check-in endpoint: assign a room, create the guest + stay, publish events."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from hotelos_shared.db import get_db
from hotelos_shared.enums import RoomStatus, StayStatus
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Guest, Stay
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.room_assignment import assign_room
from app.dependencies import get_broker
from app.events.publishers import publish_checked_in, publish_room_status_changed
from app.metrics import CHECKINS
from app.schemas import CheckInRequest, CheckInResponse, RoomDTO

logger = get_logger("reception.checkin")

router = APIRouter(prefix="/api/reception", tags=["Check-in"])

_CHECKIN_RESPONSES = {
    201: {
        "description": "Guest checked in and a room assigned.",
        "content": {
            "application/json": {
                "example": CheckInResponse.model_config["json_schema_extra"]["example"]
            }
        },
    },
    409: {
        "description": "No room of the requested type is available.",
        "content": {"application/json": {"example": {"detail": "No rooms available"}}},
    },
}


@router.post(
    "/checkin",
    response_model=CheckInResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Check a guest in",
    responses=_CHECKIN_RESPONSES,
)
async def check_in(
    payload: CheckInRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CheckInResponse:
    """Run room assignment, register the guest and open a stay.

    The room-assignment query locks candidate rows ``FOR UPDATE``; the lock is
    held until this request commits, so two simultaneous check-ins can never
    grab the same room.
    """
    from hotelos_shared.metrics import (
        ACTIVE_STAYS,
        CHECK_IN_TOTAL,
        time_algorithm,
    )

    broker = get_broker(request)

    # Assign a room (locks candidate rows until commit below).
    try:
        with time_algorithm("room_assignment"):
            room = await assign_room(
                db,
                room_type=payload.room_type,
                floor_preference=payload.floor_preference,
                proximity_preference=payload.proximity_preference,
            )
    except HTTPException:
        CHECK_IN_TOTAL.labels(result="failed").inc()
        raise

    guest = Guest(
        full_name=payload.full_name,
        passport=payload.passport,
        phone=payload.phone,
        email=payload.email,
        notes=payload.notes,
    )
    db.add(guest)
    await db.flush()

    check_in_at = datetime.now(UTC)
    stay = Stay(
        guest_id=guest.id,
        room_id=room.id,
        check_in_at=check_in_at,
        status=StayStatus.CHECKED_IN,
    )
    db.add(stay)

    previous_status = room.status
    room.status = RoomStatus.OCCUPIED  # mark the room occupied

    await db.flush()
    await db.commit()  # releases the FOR UPDATE lock

    logger.info(
        "guest_checked_in",
        stay_id=str(stay.id),
        guest_id=str(guest.id),
        room_number=room.number,
    )

    await publish_checked_in(
        broker,
        guest_id=guest.id,
        room_id=room.id,
        stay_id=stay.id,
        room_number=room.number,
    )
    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.OCCUPIED,
        actor="reception",
    )
    CHECKINS.inc()
    CHECK_IN_TOTAL.labels(result="success").inc()
    ACTIVE_STAYS.inc()

    return CheckInResponse(
        stay_id=stay.id,
        guest_id=guest.id,
        room=RoomDTO.model_validate(room),
        check_in_at=check_in_at,
        message=f"Guest {guest.full_name} checked in to room {room.number}.",
    )
