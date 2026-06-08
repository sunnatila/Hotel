"""Event subscribers — react to events from other services."""

from __future__ import annotations

from hotelos_shared.broker import BrokerClient
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.logging import get_logger

logger = get_logger("reception.subscribers")


async def on_room_cleaned(event: BaseEvent) -> None:
    """Handle ``room.cleaned`` — a room is clean again and ready to assign.

    For now this just logs the event; it is the natural place to invalidate or
    refresh any internal room-availability cache the service might keep.
    """
    logger.info(
        "room_cleaned_received",
        room_id=event.payload.get("room_id"),
        event_id=str(event.event_id),
    )


async def register_subscribers(broker: BrokerClient) -> None:
    """Subscribe the reception service to the events it cares about."""
    await broker.subscribe(EventName.ROOM_CLEANED, on_room_cleaned)
