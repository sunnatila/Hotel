"""Integration test: an order.delivered event is published on delivery."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from hotelos_shared.auth import get_current_user
from hotelos_shared.db import get_db
from hotelos_shared.enums import Proximity, RoomStatus, RoomType, StayStatus, UserRole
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


async def test_order_delivered_event_published(db_session, fake_broker):
    # Seed an active stay and a menu item.
    room = Room(
        number=302,
        floor=3,
        type=RoomType.DOUBLE,
        status=RoomStatus.OCCUPIED,
        nightly_rate=Decimal("100.00"),
        proximity=Proximity.CITY_VIEW,
    )
    guest = Guest(full_name="Hungry Guest", passport="HG1234567", phone="+998900000302")
    db_session.add_all([room, guest])
    await db_session.flush()
    stay = Stay(
        guest_id=guest.id,
        room_id=room.id,
        check_in_at=datetime.now(UTC),
        status=StayStatus.CHECKED_IN,
    )
    menu_item = MenuItem(
        name="Burger", category="Mains", price=Decimal("15.00"), available=True
    )
    db_session.add_all([stay, menu_item])
    await db_session.commit()

    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _admin_user
    app.state.broker = fake_broker

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            created = await client.post(
                "/api/room-service/orders",
                json={
                    "stay_id": str(stay.id),
                    "items": [{"menu_item_id": str(menu_item.id), "quantity": 2}],
                },
            )
            assert created.status_code == 201
            order_id = created.json()["id"]

            # Advance through the full lifecycle to delivered.
            for next_status in ("preparing", "delivering", "delivered"):
                resp = await client.patch(
                    f"/api/room-service/orders/{order_id}/status",
                    json={"status": next_status},
                )
                assert resp.status_code == 200
                assert resp.json()["status"] == next_status
    finally:
        app.dependency_overrides.clear()

    published = [e.event_name.value for e in fake_broker.published]
    assert "order.received" in published
    assert published.count("order.status_changed") == 3
    assert "order.delivered" in published

    # The order.delivered event carries the order total.
    delivered = next(
        e for e in fake_broker.published if e.event_name.value == "order.delivered"
    )
    assert delivered.payload["total"] == "30.00"  # 2 x 15.00
