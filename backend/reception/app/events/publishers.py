"""Event publishers — emit reception domain events onto the broker."""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import RoomStatus
from hotelos_shared.events import (
    EventName,
    GuestCheckedIn,
    GuestCheckedOut,
    RoomStatusChanged,
)


async def publish_checked_in(
    broker: BrokerClient,
    *,
    guest_id: uuid.UUID,
    room_id: uuid.UUID,
    stay_id: uuid.UUID,
    room_number: int,
):
    """Publish a ``guest.checked_in`` event."""
    return await broker.publish(
        EventName.GUEST_CHECKED_IN,
        GuestCheckedIn(
            guest_id=guest_id,
            room_id=room_id,
            stay_id=stay_id,
            room_number=room_number,
        ),
    )


async def publish_checked_out(
    broker: BrokerClient,
    *,
    guest_id: uuid.UUID,
    room_id: uuid.UUID,
    stay_id: uuid.UUID,
    invoice_id: uuid.UUID,
):
    """Publish a ``guest.checked_out`` event."""
    return await broker.publish(
        EventName.GUEST_CHECKED_OUT,
        GuestCheckedOut(
            guest_id=guest_id,
            room_id=room_id,
            stay_id=stay_id,
            invoice_id=invoice_id,
        ),
    )


async def publish_room_status_changed(
    broker: BrokerClient,
    *,
    room_id: uuid.UUID,
    room_number: int,
    old_status: RoomStatus,
    new_status: RoomStatus,
    actor: str,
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
