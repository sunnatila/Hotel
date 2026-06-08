"""Full integration test for the check-in endpoint."""

from decimal import Decimal

from hotelos_shared.db import get_db
from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from hotelos_shared.models import Room
from httpx import ASGITransport, AsyncClient

from app.main import app


async def test_checkin_full_flow(db_session, fake_broker):
    # Seed one assignable room.
    db_session.add(
        Room(
            number=701,
            floor=2,
            type=RoomType.DOUBLE,
            status=RoomStatus.AVAILABLE,
            nightly_rate=Decimal("120.00"),
            proximity=Proximity.CITY_VIEW,
        )
    )
    await db_session.commit()

    # Override the DB dependency and inject the fake broker.
    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.state.broker = fake_broker

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/reception/checkin",
                json={
                    "full_name": "Alice Example",
                    "passport": "AA1234567",
                    "phone": "+998901234567",
                    "room_type": "double",
                    "floor_preference": 2,
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 201
    body = response.json()
    assert body["room"]["number"] == 701
    assert body["room"]["status"] == "occupied"
    assert body["message"] == "Guest Alice Example checked in to room 701."

    # The guest.checked_in event was published.
    published = [e.event_name.value for e in fake_broker.published]
    assert "guest.checked_in" in published
    assert "room.status_changed" in published

    # The room is now occupied in the database.
    room = await db_session.get(Room, body["room"]["id"])
    await db_session.refresh(room)
    assert room.status == RoomStatus.OCCUPIED


async def test_checkin_no_rooms_returns_409(db_session, fake_broker):
    # No rooms seeded at all.
    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.state.broker = fake_broker

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                "/api/reception/checkin",
                json={
                    "full_name": "Bob Example",
                    "passport": "BB7654321",
                    "phone": "+998900000000",
                    "room_type": "suite",
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 409
    assert response.json()["detail"] == "No rooms available"
    assert fake_broker.published == []
