"""Room listing endpoints + admin-only CRUD."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import require_room_admin
from app.schemas import (
    BulkRateUpdateRequest,
    BulkRateUpdateResponse,
    CreateRoomRequest,
    GuestDTO,
    RoomDetailDTO,
    RoomDTO,
    RoomWithGuestDTO,
    StayDTO,
    UpdateRoomRequest,
)
from app.services import room_service

logger = get_logger("reception.rooms")

router = APIRouter(prefix="/api/reception", tags=["Rooms"])


@router.get(
    "/rooms",
    response_model=list[RoomWithGuestDTO],
    summary="List all rooms",
)
async def list_rooms(db: AsyncSession = Depends(get_db)) -> list[RoomWithGuestDTO]:
    """Return every room, including the guest currently occupying it."""
    rows = await room_service.list_rooms_with_active_guest(db)
    open_cleanings = await room_service.open_cleaning_started_at(db)
    result: list[RoomWithGuestDTO] = []
    for room, _stay, guest in rows:
        dto = RoomWithGuestDTO.model_validate(room)
        if guest is not None:
            dto.current_guest = GuestDTO.model_validate(guest)
        # Only meaningful while the room is actively being cleaned.
        if room.status.value == "cleaning":
            dto.cleaning_started_at = open_cleanings.get(room.id)
        result.append(dto)
    return result


@router.get(
    "/rooms/{room_id}",
    response_model=RoomDetailDTO,
    summary="Get a room with its stay history",
    responses={
        404: {
            "description": "No room with the given id.",
            "content": {"application/json": {"example": {"detail": "Room not found"}}},
        }
    },
)
async def get_room(
    room_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> RoomDetailDTO:
    """Return a single room together with every stay it has hosted."""
    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")

    stays = await room_service.get_room_stay_history(db, room_id)
    detail = RoomDetailDTO.model_validate(room)
    detail.stays = [StayDTO.model_validate(s) for s in stays]
    return detail


# ---------------------------------------------------------------------------
# Admin CRUD (Settings → Rooms & rates)
# ---------------------------------------------------------------------------


@router.post(
    "/rooms",
    response_model=RoomDTO,
    status_code=status.HTTP_201_CREATED,
    summary="Add a room (admin/manager)",
    dependencies=[Depends(require_room_admin)],
    responses={
        409: {
            "description": "A room with this number already exists.",
            "content": {
                "application/json": {
                    "example": {"detail": "Room number already in use"}
                }
            },
        }
    },
)
async def create_room(
    payload: CreateRoomRequest, db: AsyncSession = Depends(get_db)
) -> RoomDTO:
    """Add a new room. Restricted to admin & manager."""
    try:
        room = await room_service.create_room(
            db,
            number=payload.number,
            floor=payload.floor,
            type=payload.type,
            status=payload.status,
            nightly_rate=payload.nightly_rate,
            proximity=payload.proximity,
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room number already in use"
        ) from None
    logger.info("room_created", number=room.number)
    return RoomDTO.model_validate(room)


@router.patch(
    "/rooms/{room_id}",
    response_model=RoomDTO,
    summary="Edit a room (admin/manager)",
    dependencies=[Depends(require_room_admin)],
)
async def update_room(
    room_id: uuid.UUID,
    payload: UpdateRoomRequest,
    db: AsyncSession = Depends(get_db),
) -> RoomDTO:
    """Partial-update a room. Pass only fields you want to change."""
    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    try:
        updated = await room_service.update_room(
            db,
            room,
            number=payload.number,
            floor=payload.floor,
            type=payload.type,
            status=payload.status,
            nightly_rate=payload.nightly_rate,
            proximity=payload.proximity,
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Room number already in use"
        ) from None
    logger.info("room_updated", id=str(room_id))
    return RoomDTO.model_validate(updated)


@router.delete(
    "/rooms/{room_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a room (admin/manager)",
    dependencies=[Depends(require_room_admin)],
    responses={
        409: {
            "description": "Room has stays / history — mark out_of_service instead.",
            "content": {
                "application/json": {
                    "example": {
                        "detail": "This room has stay history; mark it out_of_service instead."
                    }
                }
            },
        }
    },
)
async def delete_room(room_id: uuid.UUID, db: AsyncSession = Depends(get_db)) -> None:
    """Hard-delete a room. 409 if it has any historical stays."""
    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")
    try:
        await room_service.delete_room(db, room)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This room has stay history; mark it out_of_service instead.",
        ) from None
    logger.info("room_deleted", number=room.number)


@router.post(
    "/rooms/bulk-rate",
    response_model=BulkRateUpdateResponse,
    summary="Bulk-adjust nightly rates (admin/manager)",
    dependencies=[Depends(require_room_admin)],
)
async def bulk_update_rates(
    payload: BulkRateUpdateRequest, db: AsyncSession = Depends(get_db)
) -> BulkRateUpdateResponse:
    """Apply a flat % or absolute change to every (or one type of) room."""
    if payload.percent_change is None and payload.absolute_change is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Provide percent_change or absolute_change",
        )
    if payload.percent_change is not None and payload.absolute_change is not None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Provide only one of percent_change or absolute_change",
        )
    n = await room_service.bulk_adjust_rate(
        db,
        percent_change=payload.percent_change,
        absolute_change=payload.absolute_change,
        room_type=payload.room_type,
    )
    await db.commit()
    logger.info(
        "rooms_bulk_rate_adjusted",
        updated=n,
        percent=str(payload.percent_change) if payload.percent_change else None,
        absolute=str(payload.absolute_change) if payload.absolute_change else None,
        type=payload.room_type.value if payload.room_type else None,
    )
    return BulkRateUpdateResponse(updated=n)
