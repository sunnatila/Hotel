"""Event subscribers — react to events (including the service's own)."""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.logging import get_logger

from app import state

logger = get_logger("maintenance.subscribers")


async def on_maintenance_resolved(event: BaseEvent) -> None:
    """Handle ``maintenance.resolved`` — clean up local in-memory state.

    A resolved request should never linger in the priority queue; this drops
    it defensively (it has normally already been popped during assignment).
    """
    request_id = event.payload.get("request_id")
    if request_id is None:
        return
    removed = state.queue.remove(uuid.UUID(str(request_id)))
    logger.info(
        "maintenance_resolved_cleanup",
        request_id=str(request_id),
        removed_from_queue=removed,
    )


async def register_subscribers(broker: BrokerClient) -> None:
    """Subscribe the maintenance service to the events it cares about."""
    await broker.subscribe(EventName.MAINTENANCE_RESOLVED, on_maintenance_resolved)
