"""WebSocket gateway FastAPI application."""

from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from hotelos_shared.auth import decode_token
from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.enums import UserRole
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware
from hotelos_shared.models import User
from hotelos_shared.utils.redis_client import close_redis, get_redis

from app.broker_subscriber import BrokerSubscriber
from app.config import settings
from app.connection_manager import Connection, ConnectionManager

logger = get_logger("ws-gateway")

# WebSocket close code 1008 == "policy violation" (used for auth failures).
WS_POLICY_VIOLATION = 1008


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Wire up Redis, the connection manager and the broker subscriber."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("ws_gateway_starting")

    redis = await get_redis()
    manager = ConnectionManager(redis=redis)
    app.state.manager = manager
    app.state.redis_task = asyncio.create_task(manager.run_redis_listener())

    broker = BrokerClient(settings.SERVICE_NAME)
    await broker.connect()
    app.state.broker = broker
    await BrokerSubscriber(broker, manager).start()

    logger.info("ws_gateway_started")
    yield

    app.state.redis_task.cancel()
    try:
        await app.state.redis_task
    except asyncio.CancelledError:
        pass
    await broker.close()
    await close_redis()
    logger.info("ws_gateway_stopped")


app = FastAPI(
    title="HotelOS WebSocket Gateway",
    description="Real-time event push to clients over WebSocket.",
    version="0.1.0",
    lifespan=lifespan,
)

setup_middleware(app)
setup_observability(app, service_name="ws_gateway")


@app.get("/health", tags=["ops"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)


async def _resolve_user(token: str | None) -> User | None:
    """Validate a token (JWT or hos_* API token) and return the User."""
    if not token:
        return None

    # ── Path 1: long-lived API token issued from Settings → Integrations ──
    # Tablets and other always-on clients use these instead of JWTs because
    # they don't have a refresh-flow.
    if token.startswith("hos_"):
        import hashlib

        from hotelos_shared.models import ApiToken
        from sqlalchemy import select

        digest = hashlib.sha256(token.encode()).hexdigest()
        async with AsyncSessionLocal() as db:
            row = await db.scalar(select(ApiToken).where(ApiToken.token_hash == digest))
            if row is None or row.revoked_at is not None:
                return None
            user = await db.get(User, row.created_by)
        if user is None or not user.active:
            return None
        return user

    # ── Path 2: ordinary staff JWT ──
    try:
        payload = decode_token(token)
    except Exception:  # noqa: BLE001 - any decode failure means "rejected"
        return None
    subject = payload.get("sub")
    if not subject:
        return None
    try:
        user_id = uuid.UUID(str(subject))
    except ValueError:
        return None
    async with AsyncSessionLocal() as db:
        user = await db.get(User, user_id)
    if user is None or not user.active:
        return None
    return user


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket, token: str | None = Query(default=None)
) -> None:
    """Authenticated real-time event stream.

    Connect with ``/ws?token=<jwt>``. Invalid tokens are rejected with close
    code 1008. Once connected the client receives a ``hello`` message and may
    send ``{"action": "ping"}`` or ``{"action": "subscribe", "topics": [...]}``.
    """
    await websocket.accept()

    # 1. Verify the JWT; reject with 1008 on any failure.
    user = await _resolve_user(token)
    if user is None:
        await websocket.close(code=WS_POLICY_VIOLATION)
        return

    # 2. Register the connection (a user may have several tabs).
    manager: ConnectionManager = websocket.app.state.manager
    connection = Connection(websocket=websocket, user_id=str(user.id), role=user.role)
    await manager.connect(connection)

    # 3. Greet the client.
    await websocket.send_json(
        {
            "type": "hello",
            "user_id": str(user.id),
            "role": user.role.value,
            "server_time": datetime.now(UTC).isoformat(),
            "active_users_count": manager.active_users_count(),
        }
    )

    # 4. Handle client messages until disconnect.
    try:
        while True:
            try:
                data = await websocket.receive_json()
            except WebSocketDisconnect:
                break
            except Exception:  # noqa: BLE001 - ignore non-JSON frames
                continue
            if not isinstance(data, dict):
                continue

            action = data.get("action")
            if action == "ping":
                await websocket.send_json({"type": "pong"})
            elif action == "subscribe":
                topics = data.get("topics", [])
                connection.topics = {t for t in topics if isinstance(t, str)}
                await websocket.send_json(
                    {"type": "subscribed", "topics": sorted(connection.topics)}
                )
            elif action == "call.ring":
                # Tablet asks every receptionist (and admin/manager
                # fallback) to ring. The first one to "accept" wins; the
                # caller learns who via the call.accept reply.
                await _handle_ring(manager, connection, data)
            elif action in {
                "call.accept",
                "call.reject",
                "call.offer",
                "call.answer",
                "call.ice",
                "call.end",
            }:
                # Directed peer-to-peer signaling. The sender names the
                # target user_id; we forward the payload as-is plus an
                # added ``from_user_id`` so the receiver can answer back.
                await _forward_signal(manager, connection, data)
    finally:
        await manager.disconnect(connection)


async def _handle_ring(
    manager: ConnectionManager, sender: Connection, data: dict
) -> None:
    """Broadcast a call.ring to every receptionist + admin/manager.

    Signaling fields live under ``payload`` so the existing staff
    ``wsClient`` (which only forwards ``{event, payload, at}`` to
    subscribers) doesn't drop them. The tablet's tinier ws-client
    passes the whole frame through, so reading from ``payload`` works
    consistently on both sides.
    """
    call_id = data.get("call_id")
    if not isinstance(call_id, str) or not call_id:
        await sender.websocket.send_json(
            {"type": "call.error", "detail": "call_id required"}
        )
        return
    msg = {
        "event": "call.ring",
        "payload": {
            "call_id": call_id,
            "from_user_id": sender.user_id,
            "from_role": sender.role.value,
            "room_number": data.get("room_number"),
        },
    }
    # Ring receptionists first; fall back to admin/manager if none online
    # so a small hotel with only an admin on duty still gets the call.
    reached: list[str] = []
    for role in (UserRole.RECEPTIONIST, UserRole.ADMIN, UserRole.MANAGER):
        users = await manager.send_to_role(role, msg)
        for u in users:
            if u not in reached:
                reached.append(u)
        if reached:
            break
    await sender.websocket.send_json(
        {
            "type": "call.ringing",
            "call_id": call_id,
            "reached": len(reached),
        }
    )


async def _forward_signal(
    manager: ConnectionManager, sender: Connection, data: dict
) -> None:
    """Forward call.* directed messages to the target user_id.

    Special case: ``call.end`` with no ``target_user_id`` means the
    caller hung up *during the ring* — before anyone had accepted. We
    fan it back out to the same roles that received the original ring
    so their incoming-call popovers can dismiss themselves.

    Wraps the body inside ``payload`` for the same wsClient compatibility
    reason as :func:`_handle_ring`.
    """
    action = data.get("action")
    msg = {
        "event": action,
        "payload": {
            "call_id": data.get("call_id"),
            "from_user_id": sender.user_id,
            "sdp_or_ice": data.get("payload"),
        },
    }
    target = data.get("target_user_id")
    if isinstance(target, str) and target:
        await manager.send_to_user(target, msg)
        return

    if action == "call.end":
        # Caller cancelled before anyone picked up — broadcast to every
        # role that could have received the ring.
        for role in (UserRole.RECEPTIONIST, UserRole.ADMIN, UserRole.MANAGER):
            await manager.send_to_role(role, msg)
