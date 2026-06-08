"""Tests that events are delivered only to the roles allowed to see them."""

from hotelos_shared.enums import UserRole

from app.connection_manager import Connection, ConnectionManager
from app.tests.conftest import FakeWebSocket

ALL_ROLES = [
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.RECEPTIONIST,
    UserRole.HOUSEKEEPING,  # "cleaner"
    UserRole.KITCHEN,
    UserRole.MAINTENANCE,  # "technician"
]


async def _manager_with_one_connection_per_role():
    manager = ConnectionManager()
    sockets: dict[UserRole, FakeWebSocket] = {}
    for role in ALL_ROLES:
        ws = FakeWebSocket()
        await manager.connect(
            Connection(websocket=ws, user_id=f"user-{role.value}", role=role)
        )
        sockets[role] = ws
    return manager, sockets


async def test_order_event_reaches_only_orders_roles():
    manager, sockets = await _manager_with_one_connection_per_role()
    await manager.deliver({"event": "order.received", "payload": {}, "at": "t"})

    received = {role for role, ws in sockets.items() if ws.sent}
    assert received == {
        UserRole.ADMIN,
        UserRole.MANAGER,
        UserRole.RECEPTIONIST,
        UserRole.KITCHEN,
    }


async def test_maintenance_requested_routing():
    manager, sockets = await _manager_with_one_connection_per_role()
    await manager.deliver({"event": "maintenance.requested", "payload": {}, "at": "t"})

    received = {role for role, ws in sockets.items() if ws.sent}
    # Technician + cleaner + admin/manager — but NOT receptionist
    # (summaries only) and NOT kitchen.
    assert received == {
        UserRole.ADMIN,
        UserRole.MANAGER,
        UserRole.MAINTENANCE,
        UserRole.HOUSEKEEPING,
    }


async def test_receptionist_gets_maintenance_summaries_only():
    manager, sockets = await _manager_with_one_connection_per_role()

    await manager.deliver({"event": "maintenance.requested", "payload": {}, "at": "t"})
    assert sockets[UserRole.RECEPTIONIST].sent == []  # not a summary event

    await manager.deliver({"event": "maintenance.resolved", "payload": {}, "at": "t"})
    assert len(sockets[UserRole.RECEPTIONIST].sent) == 1  # resolved summary


async def test_subscribed_topics_narrow_delivery():
    manager = ConnectionManager()
    ws = FakeWebSocket()
    connection = Connection(websocket=ws, user_id="u1", role=UserRole.ADMIN)
    await manager.connect(connection)

    # Client subscribes to the "rooms" topic only.
    connection.topics = {"rooms"}

    await manager.deliver({"event": "order.received", "payload": {}, "at": "t"})
    assert ws.sent == []  # orders filtered out by subscription

    await manager.deliver({"event": "room.cleaned", "payload": {}, "at": "t"})
    assert len(ws.sent) == 1  # rooms delivered
