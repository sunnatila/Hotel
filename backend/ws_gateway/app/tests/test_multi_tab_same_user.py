"""Tests that one user may hold several connections (multiple browser tabs)."""

from hotelos_shared.enums import UserRole

from app.connection_manager import Connection, ConnectionManager
from app.tests.conftest import FakeWebSocket

_EVENT = {"event": "room.cleaned", "payload": {}, "at": "t"}


async def test_all_tabs_of_a_user_receive_events():
    manager = ConnectionManager()
    ws1, ws2 = FakeWebSocket(), FakeWebSocket()
    tab1 = Connection(websocket=ws1, user_id="user-1", role=UserRole.ADMIN)
    tab2 = Connection(websocket=ws2, user_id="user-1", role=UserRole.ADMIN)
    await manager.connect(tab1)
    await manager.connect(tab2)

    # Two tabs, one distinct user.
    assert manager.active_users_count() == 1
    assert manager.connection_count() == 2

    await manager.deliver(_EVENT)
    assert len(ws1.sent) == 1
    assert len(ws2.sent) == 1  # both tabs received it


async def test_closing_one_tab_keeps_the_other():
    manager = ConnectionManager()
    ws1, ws2 = FakeWebSocket(), FakeWebSocket()
    tab1 = Connection(websocket=ws1, user_id="user-1", role=UserRole.ADMIN)
    tab2 = Connection(websocket=ws2, user_id="user-1", role=UserRole.ADMIN)
    await manager.connect(tab1)
    await manager.connect(tab2)

    await manager.disconnect(tab1)
    # The user is still connected through tab 2.
    assert manager.active_users_count() == 1
    assert manager.connection_count() == 1

    await manager.deliver(_EVENT)
    assert len(ws2.sent) == 1

    await manager.disconnect(tab2)
    assert manager.active_users_count() == 0


async def test_distinct_users_are_counted_separately():
    manager = ConnectionManager()
    await manager.connect(
        Connection(websocket=FakeWebSocket(), user_id="user-a", role=UserRole.ADMIN)
    )
    await manager.connect(
        Connection(websocket=FakeWebSocket(), user_id="user-b", role=UserRole.KITCHEN)
    )
    assert manager.active_users_count() == 2
    assert manager.connection_count() == 2
