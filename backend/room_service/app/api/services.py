"""Guest service-request endpoints — invoked from in-room tablets.

These complement (don't replace) the maintenance microservice:
- Towel / pillow / wake-up / taxi / generic housekeeping → here.
- "Report a problem" (plumbing / electrical / etc.) → maintenance service.

Each successful POST persists a row and publishes a `service.requested`
event so the staff frontend can show a live notification.

These endpoints are intentionally **open** (no auth required). The tablet
itself authenticates by holding an admin-issued ``hos_*`` device token,
but room-service runs on a private network and we don't want a token
hiccup to block a guest from requesting towels.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from hotelos_shared.db import get_db
from hotelos_shared.enums import ServiceStatus, ServiceType
from hotelos_shared.events import EventName, ServiceRequested
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Room, ServiceRequest, SystemSetting
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_broker

logger = get_logger("room-service.services")

router = APIRouter(prefix="/api/services", tags=["Services"])

#: Keys exposed by ``GET /api/info/public-settings`` to in-room tablets
#: without admin auth. Everything here is information the guest already
#: sees in their room — hotel name on signage, phone in the directory,
#: Wi-Fi password printed on a card — so this endpoint isn't a leak.
PUBLIC_SETTING_KEYS = (
    "hotel.name",
    "hotel.address",
    "hotel.phone",
    "hotel.timezone",
    "wifi.ssid",
    "wifi.password",
    "checkin.default_time",
    "checkout.default_time",
)


# A second router that mounts under /api/info — separated so the
# OpenAPI groups it under its own "Public info" tag.
info_router = APIRouter(prefix="/api/info", tags=["Public info"])


@info_router.get(
    "/public-settings",
    summary="Guest-visible system settings (no auth)",
)
async def public_settings(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """Return a curated slice of ``system_settings`` for the in-room
    tablet — hotel name, phone, address, Wi-Fi credentials, default
    check-in/out times. Unauthenticated by design (tablets are pinned
    to a kiosk on the hotel LAN).
    """
    result = await db.execute(
        select(SystemSetting).where(SystemSetting.key.in_(PUBLIC_SETTING_KEYS))
    )
    return {row.key: row.value for row in result.scalars().all()}


# --------------------------------------------------------------------------- #
# Request schemas — one per service type so the docs stay useful.
# --------------------------------------------------------------------------- #
class HousekeepingBody(BaseModel):
    room_id: uuid.UUID
    message: str | None = Field(
        default=None,
        max_length=500,
        description="Optional note (e.g. 'please come back after 14:00').",
    )


class CallReceptionBody(BaseModel):
    """Guest taps "Call reception" on the tablet asking for a callback."""

    room_id: uuid.UUID
    notes: str | None = Field(
        default=None,
        max_length=500,
        description="Optional note (e.g. 'extend stay', 'noisy neighbour').",
    )


class WakeupBody(BaseModel):
    room_id: uuid.UUID
    scheduled_at: datetime = Field(
        description="When to make the wake-up call (timezone-aware)."
    )


class TaxiBody(BaseModel):
    room_id: uuid.UUID
    destination: str = Field(min_length=1, max_length=200)
    pickup_at: datetime = Field(
        description="Pickup time (timezone-aware). Past times are rejected."
    )
    passengers: int = Field(ge=1, le=8, default=1)


class ExtrasBody(BaseModel):
    room_id: uuid.UUID
    items: list[Literal["towels", "pillows", "blankets", "water", "amenities"]] = Field(
        min_length=1,
        description="What the guest wants brought to the room.",
    )


class ServiceRequestDTO(BaseModel):
    id: uuid.UUID
    room_id: uuid.UUID
    service_type: ServiceType
    details: dict[str, Any]
    status: ServiceStatus
    requested_at: datetime
    fulfilled_at: datetime | None = None

    model_config = {"from_attributes": True}


# --------------------------------------------------------------------------- #
# Internals
# --------------------------------------------------------------------------- #
async def _create_request(
    db: AsyncSession,
    broker_request: Request,
    *,
    room_id: uuid.UUID,
    service_type: ServiceType,
    details: dict,
) -> ServiceRequest:
    """Insert a row, commit, then publish ``service.requested``."""
    room = await db.get(Room, room_id)
    if room is None:
        raise HTTPException(404, "Room not found")

    request_row = ServiceRequest(
        room_id=room_id,
        service_type=service_type,
        details=details,
        status=ServiceStatus.PENDING,
    )
    db.add(request_row)
    await db.commit()
    await db.refresh(request_row)

    broker = get_broker(broker_request)
    await broker.publish(
        EventName.SERVICE_REQUESTED,
        ServiceRequested(
            request_id=request_row.id,
            room_id=room.id,
            room_number=room.number,
            service_type=service_type.value,
            details=details,
        ),
    )
    logger.info(
        "service_requested",
        service_type=service_type.value,
        room_number=room.number,
        request_id=str(request_row.id),
    )
    return request_row


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #
@router.post(
    "/housekeeping-request",
    response_model=ServiceRequestDTO,
    status_code=201,
    summary="Request housekeeping for a room",
)
async def create_housekeeping(
    payload: HousekeepingBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ServiceRequest:
    details = {"message": payload.message} if payload.message else {}
    return await _create_request(
        db,
        request,
        room_id=payload.room_id,
        service_type=ServiceType.HOUSEKEEPING,
        details=details,
    )


@router.post(
    "/wakeup-call",
    response_model=ServiceRequestDTO,
    status_code=201,
    summary="Schedule a wake-up call",
)
async def create_wakeup(
    payload: WakeupBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ServiceRequest:
    if payload.scheduled_at <= datetime.now(UTC):
        raise HTTPException(400, "scheduled_at must be in the future")
    return await _create_request(
        db,
        request,
        room_id=payload.room_id,
        service_type=ServiceType.WAKEUP,
        details={"scheduled_at": payload.scheduled_at.isoformat()},
    )


@router.post(
    "/taxi-request",
    response_model=ServiceRequestDTO,
    status_code=201,
    summary="Request a taxi",
)
async def create_taxi(
    payload: TaxiBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ServiceRequest:
    if payload.pickup_at <= datetime.now(UTC):
        raise HTTPException(400, "pickup_at must be in the future")
    return await _create_request(
        db,
        request,
        room_id=payload.room_id,
        service_type=ServiceType.TAXI,
        details={
            "destination": payload.destination,
            "pickup_at": payload.pickup_at.isoformat(),
            "passengers": payload.passengers,
        },
    )


@router.post(
    "/call-reception",
    response_model=ServiceRequestDTO,
    status_code=201,
    summary="Ask the front desk to phone the room back",
)
async def create_call_reception(
    payload: CallReceptionBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ServiceRequest:
    """Queue a callback request. Staff see it in their Guest Requests
    queue and ring the room from the front desk phone."""
    return await _create_request(
        db,
        request,
        room_id=payload.room_id,
        service_type=ServiceType.CALL_RECEPTION,
        details={"notes": payload.notes} if payload.notes else {},
    )


@router.post(
    "/extras",
    response_model=ServiceRequestDTO,
    status_code=201,
    summary="Request extra amenities (towels, pillows, …)",
)
async def create_extras(
    payload: ExtrasBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ServiceRequest:
    return await _create_request(
        db,
        request,
        room_id=payload.room_id,
        service_type=ServiceType.EXTRAS,
        details={"items": payload.items},
    )


@router.get(
    "/requests",
    response_model=list[ServiceRequestDTO],
    summary="List service requests for a room (most recent first)",
)
async def list_requests(
    room_id: uuid.UUID,
    since: datetime | None = None,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
) -> list[ServiceRequest]:
    """Used by the tablet's 'My Requests' section.

    Pass ``since=<stay.checkin_at>`` so a new guest in the same room
    doesn't see service requests left over from the previous occupant.
    """
    stmt = select(ServiceRequest).where(ServiceRequest.room_id == room_id)
    if since is not None:
        stmt = stmt.where(ServiceRequest.requested_at >= since)
    stmt = stmt.order_by(ServiceRequest.requested_at.desc()).limit(
        min(max(limit, 1), 100)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return list(rows)


# --------------------------------------------------------------------------- #
# STAFF endpoints — full queue across all rooms, with room number annotated.
# --------------------------------------------------------------------------- #
class StaffServiceRequestDTO(ServiceRequestDTO):
    """Same payload as ServiceRequestDTO plus the room number for the UI."""

    room_number: int


@router.get(
    "/staff/requests",
    response_model=list[StaffServiceRequestDTO],
    summary="All guest service requests across all rooms (staff queue)",
)
async def staff_list_requests(
    status: ServiceStatus | None = None,
    service_type: ServiceType | None = None,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
) -> list[StaffServiceRequestDTO]:
    """Used by the staff "Guest Requests" page. Joined with rooms so the
    UI can show "Room 101 wants extra towels" without a second round-trip.

    Common filters:
      * ``?status=pending`` — open queue
      * ``?service_type=wakeup`` — reception's wake-up board
      * ``?service_type=housekeeping&status=pending`` — cleaner's queue
    """
    stmt = select(ServiceRequest, Room.number).join(
        Room, ServiceRequest.room_id == Room.id
    )
    if status is not None:
        stmt = stmt.where(ServiceRequest.status == status)
    if service_type is not None:
        stmt = stmt.where(ServiceRequest.service_type == service_type)
    stmt = stmt.order_by(ServiceRequest.requested_at.desc()).limit(
        min(max(limit, 1), 500)
    )
    rows = (await db.execute(stmt)).all()
    out: list[StaffServiceRequestDTO] = []
    for req, room_number in rows:
        out.append(
            StaffServiceRequestDTO(
                id=req.id,
                room_id=req.room_id,
                service_type=req.service_type,
                details=req.details,
                status=req.status,
                requested_at=req.requested_at,
                fulfilled_at=req.fulfilled_at,
                room_number=room_number,
            )
        )
    return out


class UpdateServiceStatusBody(BaseModel):
    status: ServiceStatus


@router.patch(
    "/staff/requests/{request_id}",
    response_model=StaffServiceRequestDTO,
    summary="Update a service request's status (staff)",
    responses={404: {"description": "Request not found."}},
)
async def staff_update_request(
    request_id: uuid.UUID,
    payload: UpdateServiceStatusBody,
    db: AsyncSession = Depends(get_db),
) -> StaffServiceRequestDTO:
    """Move a request between pending → in_progress → fulfilled / cancelled.

    No strict transition table — staff sometimes need to flip back to
    in_progress to re-assign, or jump straight from pending → fulfilled
    for a 30-second towel run.
    """
    req = await db.get(ServiceRequest, request_id)
    if req is None:
        raise HTTPException(404, "Request not found")
    req.status = payload.status
    if payload.status == ServiceStatus.FULFILLED:
        req.fulfilled_at = datetime.now(UTC)
    elif payload.status in (ServiceStatus.PENDING, ServiceStatus.IN_PROGRESS):
        req.fulfilled_at = None
    await db.commit()
    await db.refresh(req)
    room = await db.get(Room, req.room_id)
    return StaffServiceRequestDTO(
        id=req.id,
        room_id=req.room_id,
        service_type=req.service_type,
        details=req.details,
        status=req.status,
        requested_at=req.requested_at,
        fulfilled_at=req.fulfilled_at,
        room_number=room.number if room else 0,
    )
