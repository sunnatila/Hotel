"""Broker subscriber — relays every hotelos event to connected WebSocket clients."""

from __future__ import annotations

from hotelos_shared.broker import BrokerClient
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.logging import get_logger

from app.connection_manager import ConnectionManager
from app.sanitizer import sanitize_payload

logger = get_logger("ws-gateway.broker")


class BrokerSubscriber:
    """Subscribes to all event topics and broadcasts sanitized messages."""

    def __init__(self, broker: BrokerClient, manager: ConnectionManager) -> None:
        self._broker = broker
        self._manager = manager

    async def start(self) -> None:
        """Subscribe to every ``hotelos.events.*`` topic."""
        for event_name in EventName:
            await self._broker.subscribe(event_name, self._handle_event)
        logger.info("subscribed_to_all_events", topics=len(list(EventName)))

    async def _handle_event(self, event: BaseEvent) -> None:
        """Sanitize an incoming event and broadcast it to matching clients."""
        message = {
            "event": event.event_name.value,
            "payload": sanitize_payload(event.payload),
            "at": event.occurred_at.isoformat(),
        }
        await self._manager.broadcast(message)
        logger.info("event_broadcast", event_name=event.event_name.value)
