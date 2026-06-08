"""Event publishers — emit maintenance domain events onto the broker."""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import Urgency
from hotelos_shared.events import (
    EventName,
    MaintenanceAssigned,
    MaintenanceRequested,
    MaintenanceResolved,
)


async def publish_maintenance_requested(
    broker: BrokerClient,
    *,
    request_id: uuid.UUID,
    room_id: uuid.UUID,
    room_number: int,
    urgency: Urgency,
    issue: str,
):
    """Publish a ``maintenance.requested`` event."""
    return await broker.publish(
        EventName.MAINTENANCE_REQUESTED,
        MaintenanceRequested(
            request_id=request_id,
            room_id=room_id,
            room_number=room_number,
            urgency=urgency,
            issue=issue,
        ),
    )


async def publish_maintenance_assigned(
    broker: BrokerClient, *, request_id: uuid.UUID, technician_id: uuid.UUID
):
    """Publish a ``maintenance.assigned`` event."""
    return await broker.publish(
        EventName.MAINTENANCE_ASSIGNED,
        MaintenanceAssigned(request_id=request_id, technician_id=technician_id),
    )


async def publish_maintenance_resolved(
    broker: BrokerClient, *, request_id: uuid.UUID, duration_minutes: int
):
    """Publish a ``maintenance.resolved`` event."""
    return await broker.publish(
        EventName.MAINTENANCE_RESOLVED,
        MaintenanceResolved(request_id=request_id, duration_minutes=duration_minutes),
    )
