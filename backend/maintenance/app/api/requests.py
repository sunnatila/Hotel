"""Maintenance request endpoints: create, list and status updates."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from hotelos_shared.db import get_db
from hotelos_shared.enums import MaintStatus, Urgency
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Room
from sqlalchemy.ext.asyncio import AsyncSession

from app import state
from app.dependencies import (
    get_broker,
    require_maintenance_updater,
    require_maintenance_viewer,
    require_request_creator,
)
from app.events.publishers import publish_maintenance_requested
from app.metrics import REQUESTS_CREATED, REQUESTS_RESOLVED
from app.schemas import CreateRequestBody, MaintenanceRequestDTO, UpdateStatusBody
from app.services import request_service

logger = get_logger("maintenance.requests")

router = APIRouter(prefix="/api/maintenance", tags=["Requests"])


@router.post(
    "/requests",
    response_model=MaintenanceRequestDTO,
    status_code=201,
    summary="Raise a maintenance request",
    dependencies=[Depends(require_request_creator)],
    responses={404: {"description": "Room not found."}},
)
async def create_request(
    payload: CreateRequestBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> MaintenanceRequestDTO:
    """Create a queued maintenance request and push it onto the priority queue."""
    broker = get_broker(request)

    room = await db.get(Room, payload.room_id)
    if room is None:
        raise HTTPException(404, "Room not found")

    maint_request = await request_service.create_request(
        db, room_id=room.id, issue=payload.issue, urgency=payload.urgency
    )
    await db.commit()

    # Push onto the in-memory heap and wake the background observer.
    state.queue.push(
        request_id=maint_request.id,
        urgency=maint_request.urgency,
        reported_at=maint_request.reported_at,
    )
    state.wake_event.set()

    logger.info(
        "maintenance_requested",
        request_id=str(maint_request.id),
        urgency=maint_request.urgency.value,
    )
    await publish_maintenance_requested(
        broker,
        request_id=maint_request.id,
        room_id=room.id,
        room_number=room.number,
        urgency=maint_request.urgency,
        issue=maint_request.issue,
    )
    REQUESTS_CREATED.inc()

    return MaintenanceRequestDTO.model_validate(maint_request)


@router.get(
    "/requests",
    response_model=list[MaintenanceRequestDTO],
    summary="List maintenance requests (optionally filtered)",
    dependencies=[Depends(require_maintenance_viewer)],
)
async def list_requests(
    status: MaintStatus | None = None,
    urgency: Urgency | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[MaintenanceRequestDTO]:
    """List maintenance requests, optionally filtered by status and/or urgency."""
    rows = await request_service.list_requests(db, status=status, urgency=urgency)
    return [MaintenanceRequestDTO.model_validate(row) for row in rows]


@router.patch(
    "/requests/{request_id}/status",
    response_model=MaintenanceRequestDTO,
    summary="Update a request's status",
    dependencies=[Depends(require_maintenance_updater)],
    responses={
        404: {"description": "Request not found."},
        409: {"description": "Invalid status transition."},
        422: {"description": "Required before/after photo missing."},
    },
)
async def update_request_status(
    request_id: uuid.UUID,
    payload: UpdateStatusBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> MaintenanceRequestDTO:
    """Move a request to in_progress, resolved or cancelled."""
    broker = get_broker(request)

    updated = await request_service.update_request_status(
        db,
        broker=broker,
        request_id=request_id,
        new_status=payload.status,
        queue=state.queue,
    )

    if payload.status in (MaintStatus.RESOLVED, MaintStatus.CANCELLED):
        # A technician may have just freed up — let the observer reassign.
        state.wake_event.set()
    if payload.status == MaintStatus.RESOLVED:
        REQUESTS_RESOLVED.inc()

    return MaintenanceRequestDTO.model_validate(updated)
