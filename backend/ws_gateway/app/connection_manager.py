"""Connection manager — tracks WebSocket connections and fans out events.

Connections are keyed by ``user_id``; one user may hold several connections
at once (multiple browser tabs). Broadcasts go through a Redis pub/sub channel
so additional gateway instances can be added later and still reach every
client — each instance delivers to its own local connections.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

from hotelos_shared.enums import UserRole
from hotelos_shared.logging import get_logger

from app.routing import role_allows_event, topic_for

logger = get_logger("ws-gateway.manager")

# Redis pub/sub channel used to fan broadcasts out across gateway instances.
REDIS_CHANNEL = "hotelos:ws:connections"


@dataclass(eq=False)
class Connection:
    """A single WebSocket connection and the context needed to route to it."""

    websocket: Any
    user_id: str
    role: UserRole
    # None means "all topics the role allows"; a set narrows it after the
    # client sends a {"action": "subscribe", "topics": [...]} message.
    topics: set[str] | None = None

    async def send(self, message: dict) -> None:
        """Send a JSON message to this connection."""
        await self.websocket.send_json(message)


class ConnectionManager:
    """Tracks live connections and delivers events to the right ones."""

    def __init__(self, redis: Any | None = None) -> None:
        self._connections: dict[str, set[Connection]] = {}
        self._redis = redis

    # --- registration ------------------------------------------------------
    async def connect(self, connection: Connection) -> None:
        """Register a new connection."""
        self._connections.setdefault(connection.user_id, set()).add(connection)
        from hotelos_shared.metrics import ACTIVE_WS_CONNECTIONS

        ACTIVE_WS_CONNECTIONS.inc()
        logger.info(
            "ws_connected",
            user_id=connection.user_id,
            role=connection.role.value,
            tabs=len(self._connections[connection.user_id]),
        )

    async def disconnect(self, connection: Connection) -> None:
        """Remove a connection; drop the user entry once their last tab closes."""
        connections = self._connections.get(connection.user_id)
        if connections is not None:
            connections.discard(connection)
            if not connections:
                del self._connections[connection.user_id]
        from hotelos_shared.metrics import ACTIVE_WS_CONNECTIONS

        ACTIVE_WS_CONNECTIONS.dec()
        logger.info("ws_disconnected", user_id=connection.user_id)

    def active_users_count(self) -> int:
        """Number of distinct users currently connected."""
        return len(self._connections)

    def connection_count(self) -> int:
        """Total number of open connections (counting every tab)."""
        return sum(len(conns) for conns in self._connections.values())

    # --- delivery ----------------------------------------------------------
    def _should_deliver(self, connection: Connection, event_name: str) -> bool:
        """Whether a connection should receive an event (role + subscriptions)."""
        if not role_allows_event(connection.role, event_name):
            return False
        if connection.topics is not None:
            return topic_for(event_name) in connection.topics
        return True

    async def deliver(self, message: dict) -> int:
        """Send a broadcast message to every matching *local* connection."""
        event_name = message.get("event", "")
        delivered = 0
        for connections in list(self._connections.values()):
            for connection in list(connections):
                if not self._should_deliver(connection, event_name):
                    continue
                try:
                    await connection.send(message)
                    delivered += 1
                except Exception:  # noqa: BLE001 - drop dead connections
                    await self.disconnect(connection)
        return delivered

    async def broadcast(self, message: dict) -> None:
        """Broadcast a message to all gateway instances via Redis pub/sub.

        With no Redis configured the message is delivered locally instead, so
        the manager still works as a single instance (and in tests).
        """
        if self._redis is not None:
            await self._redis.publish(REDIS_CHANNEL, json.dumps(message, default=str))
        else:
            await self.deliver(message)

    # --- directed delivery (WebRTC signaling) -----------------------------
    async def send_to_user(self, user_id: str, message: dict) -> int:
        """Send ``message`` to every connection of ``user_id`` on this instance.

        Used by the WebRTC signaling layer to route SDP/ICE messages to a
        specific peer. Filtering by role / topics is intentionally
        bypassed — the caller already named the recipient. Returns the
        number of connections actually written to.
        """
        connections = self._connections.get(user_id)
        if not connections:
            return 0
        delivered = 0
        for connection in list(connections):
            try:
                await connection.send(message)
                delivered += 1
            except Exception:  # noqa: BLE001 - drop dead connections
                await self.disconnect(connection)
        return delivered

    async def send_to_role(self, role: UserRole, message: dict) -> list[str]:
        """Send ``message`` to every connection whose user has ``role``.

        Used for the initial "ring" broadcast on a new call — every
        receptionist online should hear it. Returns the list of user_ids
        the message actually reached, so the caller can decide whether
        anyone is available.
        """
        reached: list[str] = []
        for user_id, connections in list(self._connections.items()):
            for connection in list(connections):
                if connection.role != role:
                    continue
                try:
                    await connection.send(message)
                    if user_id not in reached:
                        reached.append(user_id)
                except Exception:  # noqa: BLE001 - drop dead connections
                    await self.disconnect(connection)
        return reached

    async def run_redis_listener(self) -> None:
        """Subscribe to the Redis channel and deliver broadcasts locally.

        Run as a background task for the lifetime of the service.
        """
        if self._redis is None:
            return
        pubsub = self._redis.pubsub()
        await pubsub.subscribe(REDIS_CHANNEL)
        logger.info("redis_listener_started", channel=REDIS_CHANNEL)
        try:
            async for raw in pubsub.listen():
                if raw.get("type") != "message":
                    continue
                try:
                    message = json.loads(raw["data"])
                except (TypeError, ValueError):
                    continue
                await self.deliver(message)
        finally:
            await pubsub.unsubscribe(REDIS_CHANNEL)
            await pubsub.aclose()
