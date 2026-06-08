"""Integration test: order creation validates that the stay is active."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from hotelos_shared.auth import get_current_user
from hotelos_shared.db import get_db
from hotelos_shared.enums import (
    Proximity,
    RoomStatus,
    RoomType,
    StayStatus,
    UserRole,
)
from hotelos_shared.models import Guest, MenuItem, Room, Stay, User
from httpx import ASGITransport, AsyncClient

from app.main import app


def _admin_user() -> User:
    return User(
        id=uuid.uuid4(),
        username="tester",
        password_hash="x",
        role=UserRole.ADMIN,
        full_name="Test Admin",
        active=True,
    )


async def _seed(db, *, stay_status: StayStatus) -> tuple[Stay, MenuItem]:
    room = Room(
        number=301,
        floor=3,
        type=RoomType.DOUBLE,
        status=RoomStatus.OCCUPIED,
        nightly_rate=Decimal("100.00"),
        proximity=Proximity.CITY_VIEW,
    )
    guest = Guest(full_name="Order Guest", passport="OG1234567", phone="+998900000301")
    db.add_all([room, guest])
    await db.flush()
    stay = Stay(
        guest_id=guest.id,
        room_id=room.id,
        check_in_at=datetime.now(UTC),
        status=stay_status,
    )
    menu_item = MenuItem(
        name="Coffee", category="Beverages", price=Decimal("5.00"), available=True
    )
    db.add_all([stay, menu_item])
    await db.commit()
    return stay, menu_item


async def _post_order(db_session, fake_broker, stay, menu_item):
    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _admin_user
    app.state.broker = fake_broker
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.post(
                "/api/room-service/orders",
                json={
                    "stay_id": str(stay.id),
                    "items": [{"menu_item_id": str(menu_item.id), "quantity": 2}],
                },
            )
    finally:
        app.dependency_overrides.clear()


async def test_order_rejected_when_stay_not_active(db_session, fake_broker):
    stay, menu_item = await _seed(db_session, stay_status=StayStatus.CHECKED_OUT)
    response = await _post_order(db_session, fake_broker, stay, menu_item)

    assert response.status_code == 409
    assert response.json()["detail"] == "Stay is not active"
    assert fake_broker.published == []


async def test_order_accepted_when_stay_active(db_session, fake_broker):
    stay, menu_item = await _seed(db_session, stay_status=StayStatus.CHECKED_IN)
    response = await _post_order(db_session, fake_broker, stay, menu_item)

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "received"
    # 2 x 5.00
    assert body["total"] == "10.00"
    assert any(e.event_name.value == "order.received" for e in fake_broker.published)
