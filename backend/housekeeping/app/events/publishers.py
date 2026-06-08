"""Event publishers — emit housekeeping domain events onto the broker."""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import RoomStatus
from hotelos_shared.events import (
    CleaningStarted,
    EventName,
    RoomCleaned,
    RoomStatusChanged,
)


async def publish_cleaning_started(
    broker: BrokerClient, *, room_id: uuid.UUID, cleaner_id: uuid.UUID
):
    """Publish a ``room.cleaning_started`` event."""
    return await broker.publish(
        EventName.ROOM_CLEANING_STARTED,
        CleaningStarted(room_id=room_id, cleaner_id=cleaner_id),
    )


async def publish_room_cleaned(broker: BrokerClient, *, room_id: uuid.UUID):
    """Publish a ``room.cleaned`` event."""
    return await broker.publish(EventName.ROOM_CLEANED, RoomCleaned(room_id=room_id))


async def publish_room_status_changed(
    broker: BrokerClient,
    *,
    room_id: uuid.UUID,
    room_number: int,
    old_status: RoomStatus,
    new_status: RoomStatus,
    actor: str = "housekeeping",
):
    """Publish a ``room.status_changed`` event."""
    return await broker.publish(
        EventName.ROOM_STATUS_CHANGED,
        RoomStatusChanged(
            room_id=room_id,
            room_number=room_number,
            old_status=old_status,
            new_status=new_status,
            actor=actor,
        ),
    )
