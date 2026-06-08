"""Database queries and the status-update workflow for maintenance requests."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime

from fastapi import HTTPException
from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import MaintPhotoKind, MaintStatus, Urgency
from hotelos_shared.models import MaintenanceRequest, Room, Technician
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.maint_status import validate_transition
from app.algorithms.priority_queue import MaintenancePriorityQueue
from app.algorithms.room_state import restore_room_status
from app.events.publishers import publish_maintenance_resolved
from app.services import photo_service


async def create_request(
    db: AsyncSession, *, room_id: uuid.UUID, issue: str, urgency: Urgency
) -> MaintenanceRequest:
    """Create and flush a new QUEUED maintenance request."""
    request = MaintenanceRequest(
        room_id=room_id,
        issue=issue,
        urgency=urgency,
        status=MaintStatus.QUEUED,
        reported_at=datetime.now(UTC),
    )
    db.add(request)
    await db.flush()
    return request


async def get_request(
    db: AsyncSession, request_id: uuid.UUID
) -> MaintenanceRequest | None:
    """Return a single maintenance request by id, or None."""
    return await db.get(MaintenanceRequest, request_id)


async def get_requests_by_ids(
    db: AsyncSession, ids: Sequence[uuid.UUID]
) -> list[MaintenanceRequest]:
    """Return the maintenance requests for the given ids (unordered)."""
    if not ids:
        return []
    result = await db.execute(
        select(MaintenanceRequest).where(MaintenanceRequest.id.in_(ids))
    )
    return list(result.scalars().all())


async def list_requests(
    db: AsyncSession,
    *,
    status: MaintStatus | None = None,
    urgency: Urgency | None = None,
) -> list[MaintenanceRequest]:
    """Return maintenance requests, optionally filtered by status / urgency."""
    stmt = select(MaintenanceRequest)
    if status is not None:
        stmt = stmt.where(MaintenanceRequest.status == status)
    if urgency is not None:
        stmt = stmt.where(MaintenanceRequest.urgency == urgency)
    stmt = stmt.order_by(MaintenanceRequest.reported_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def rebuild_queue(db: AsyncSession, queue: MaintenancePriorityQueue) -> int:
    """Repopulate the in-memory queue from the QUEUED rows in the database."""
    result = await db.execute(
        select(MaintenanceRequest).where(
            MaintenanceRequest.status == MaintStatus.QUEUED
        )
    )
    count = 0
    for request in result.scalars().all():
        queue.push(
            request_id=request.id,
            urgency=request.urgency,
            reported_at=request.reported_at,
        )
        count += 1
    return count


async def update_request_status(
    db: AsyncSession,
    *,
    broker: BrokerClient,
    request_id: uuid.UUID,
    new_status: MaintStatus,
    queue: MaintenancePriorityQueue,
) -> MaintenanceRequest:
    """Transition a request's status, applying all side effects.

    The request row is locked ``FOR UPDATE`` for the whole operation, so two
    concurrent resolves race safely: only the first transitions the request
    and frees the technician; the second sees the terminal status and is
    rejected with HTTP 409.
    """
    result = await db.execute(
        select(MaintenanceRequest)
        .where(MaintenanceRequest.id == request_id)
        .with_for_update()
    )
    request = result.scalar_one_or_none()
    if request is None:
        raise HTTPException(404, "Maintenance request not found")

    validate_transition(request.status, new_status)

    if new_status == MaintStatus.IN_PROGRESS:
        # Gate: technicians must upload at least one "before" photo before
        # starting work, so the broken state is captured for the record.
        before_count = await photo_service.count_photos(
            db, request_id=request.id, kind=MaintPhotoKind.BEFORE
        )
        if before_count == 0:
            raise HTTPException(
                422, "A 'before' photo is required before starting the work."
            )

    if new_status == MaintStatus.RESOLVED:
        # Gate: technicians must upload at least one "after" photo before
        # closing the ticket. Enforced at the service layer so every entry
        # point (API, future automation) sees the same rule.
        after_count = await photo_service.count_photos(
            db, request_id=request.id, kind=MaintPhotoKind.AFTER
        )
        if after_count == 0:
            raise HTTPException(
                422, "An 'after' photo is required before resolving the request."
            )

    request.status = new_status

    if new_status == MaintStatus.RESOLVED:
        resolved_at = datetime.now(UTC)
        request.resolved_at = resolved_at
        duration_minutes = max(
            int((resolved_at - request.reported_at).total_seconds() // 60), 0
        )
        if request.assigned_to is not None:
            technician = await db.get(Technician, request.assigned_to)
            if technician is not None:
                technician.busy = False
        room = await db.get(Room, request.room_id)
        if room is not None:
            room.status = restore_room_status(room.status)
        queue.remove(request.id)
        await db.commit()
        await publish_maintenance_resolved(
            broker, request_id=request.id, duration_minutes=duration_minutes
        )
    elif new_status == MaintStatus.CANCELLED:
        if request.assigned_to is not None:
            technician = await db.get(Technician, request.assigned_to)
            if technician is not None:
                technician.busy = False
        queue.remove(request.id)
        await db.commit()
    else:  # IN_PROGRESS
        await db.commit()

    return request
