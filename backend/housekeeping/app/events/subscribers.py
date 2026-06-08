"""Event subscribers — react to events from other services.

Each subscriber has a pure ``handle_*`` core (takes a session, easy to test)
and a thin ``on_*`` wrapper that the broker invokes with its own session.
"""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.enums import RoomStatus
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.logging import get_logger
from hotelos_shared.models import MaintenanceRequest, Room

logger = get_logger("housekeeping.subscribers")


async def handle_checked_out(db, event: BaseEvent) -> None:
    """A guest checked out -> mark the room dirty so it enters the queue."""
    room_id = event.payload.get("room_id")
    if room_id is None:
        return
    room = await db.get(Room, uuid.UUID(str(room_id)))
    if room is None:
        return
    room.status = RoomStatus.DIRTY
    logger.info("room_marked_dirty", room_id=str(room.id), room_number=room.number)


async def handle_maintenance_assigned(db, event: BaseEvent) -> None:
    """A maintenance job was assigned -> block cleaning if it is in progress.

    If the room linked to the maintenance request is currently being cleaned,
    move it to MAINTENANCE so housekeeping stops working on it.
    """
    request_id = event.payload.get("request_id")
    if request_id is None:
        return
    request = await db.get(MaintenanceRequest, uuid.UUID(str(request_id)))
    if request is None:
        return
    room = await db.get(Room, request.room_id)
    if room is None or room.status != RoomStatus.CLEANING:
        return
    room.status = RoomStatus.MAINTENANCE
    logger.info(
        "cleaning_blocked_by_maintenance",
        room_id=str(room.id),
        room_number=room.number,
        request_id=str(request_id),
    )


async def on_guest_checked_out(event: BaseEvent) -> None:
    """Broker handler for ``guest.checked_out``."""
    async with AsyncSessionLocal() as db:
        await handle_checked_out(db, event)
        await db.commit()


async def on_maintenance_assigned(event: BaseEvent) -> None:
    """Broker handler for ``maintenance.assigned``."""
    async with AsyncSessionLocal() as db:
        await handle_maintenance_assigned(db, event)
        await db.commit()


async def register_subscribers(broker: BrokerClient) -> None:
    """Subscribe the housekeeping service to the events it cares about."""
    await broker.subscribe(EventName.GUEST_CHECKED_OUT, on_guest_checked_out)
    await broker.subscribe(EventName.MAINTENANCE_ASSIGNED, on_maintenance_assigned)
