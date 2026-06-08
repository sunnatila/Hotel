"""Assignment service — pull the next request off the queue onto a technician."""

from __future__ import annotations

from dataclasses import dataclass

from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import MaintStatus
from hotelos_shared.models import MaintenanceRequest
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.priority_queue import MaintenancePriorityQueue
from app.events.publishers import publish_maintenance_assigned
from app.services.technician_service import get_free_technician


@dataclass
class AssignmentResult:
    """Outcome of an assignment attempt."""

    reason: str  # "assigned" | "no_requests" | "no_free_technicians"
    request: MaintenanceRequest | None = None


async def assign_next(
    db: AsyncSession,
    *,
    broker: BrokerClient,
    queue: MaintenancePriorityQueue,
) -> AssignmentResult:
    """Assign the highest-priority queued request to a free technician.

    Returns an :class:`AssignmentResult` describing what happened. If no
    technician is free the request is pushed back onto the queue.
    """
    # Pop the next request that is genuinely still queued (skip stale entries).
    request: MaintenanceRequest | None = None
    while request is None:
        request_id = queue.pop()
        if request_id is None:
            return AssignmentResult(reason="no_requests")
        candidate = await db.get(MaintenanceRequest, request_id)
        if candidate is not None and candidate.status == MaintStatus.QUEUED:
            request = candidate

    technician = await get_free_technician(db)
    if technician is None:
        # Nobody free — return the request to the queue untouched.
        queue.push(
            request_id=request.id,
            urgency=request.urgency,
            reported_at=request.reported_at,
        )
        return AssignmentResult(reason="no_free_technicians")

    request.assigned_to = technician.id
    request.status = MaintStatus.ASSIGNED
    technician.busy = True
    await db.commit()

    await publish_maintenance_assigned(
        broker, request_id=request.id, technician_id=technician.id
    )
    return AssignmentResult(reason="assigned", request=request)
