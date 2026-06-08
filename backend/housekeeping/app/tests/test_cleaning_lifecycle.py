"""Integration test for the dirty -> cleaning -> clean lifecycle."""

import uuid
from decimal import Decimal

from hotelos_shared.auth import get_current_user
from hotelos_shared.db import get_db
from hotelos_shared.enums import Proximity, RoomStatus, RoomType, UserRole
from hotelos_shared.models import Cleaner, Room, User
from httpx import ASGITransport, AsyncClient

from app.main import app


def _fake_housekeeper() -> User:
    """A User with the housekeeping role, used to satisfy the auth dependency."""
    return User(
        id=uuid.uuid4(),
        username="tester",
        password_hash="x",
        role=UserRole.HOUSEKEEPING,
        full_name="Test Housekeeper",
        active=True,
    )


async def test_cleaning_lifecycle(db_session, fake_broker):
    # Seed a dirty room and a cleaner.
    room = Room(
        number=505,
        floor=5,
        type=RoomType.DOUBLE,
        status=RoomStatus.DIRTY,
        nightly_rate=Decimal("130.00"),
        proximity=Proximity.SEA_VIEW,
    )
    cleaner = Cleaner(full_name="Maria Cleaner")
    db_session.add_all([room, cleaner])
    await db_session.commit()

    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _fake_housekeeper
    app.state.broker = fake_broker

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # --- start cleaning: DIRTY -> CLEANING ---
            start = await client.post(
                f"/api/housekeeping/start/{room.id}",
                json={"cleaner_id": str(cleaner.id)},
            )
            assert start.status_code == 200
            assert start.json()["status"] == "cleaning"

            await db_session.refresh(room)
            assert room.status == RoomStatus.CLEANING

            # --- complete cleaning: CLEANING -> AVAILABLE ---
            complete = await client.post(f"/api/housekeeping/complete/{room.id}")
            assert complete.status_code == 200
            assert complete.json()["status"] == "available"

            await db_session.refresh(room)
            assert room.status == RoomStatus.AVAILABLE
            assert room.last_cleaned is not None
    finally:
        app.dependency_overrides.clear()

    # Events emitted across the lifecycle.
    published = [e.event_name.value for e in fake_broker.published]
    assert "room.cleaning_started" in published
    assert "room.cleaned" in published
    assert published.count("room.status_changed") == 2


async def test_start_rejects_non_dirty_room(db_session, fake_broker):
    # An AVAILABLE room cannot be "started" — it is not dirty.
    room = Room(
        number=506,
        floor=5,
        type=RoomType.SINGLE,
        status=RoomStatus.AVAILABLE,
        nightly_rate=Decimal("90.00"),
        proximity=Proximity.CITY_VIEW,
    )
    cleaner = Cleaner(full_name="Sam Cleaner")
    db_session.add_all([room, cleaner])
    await db_session.commit()

    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _fake_housekeeper
    app.state.broker = fake_broker

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                f"/api/housekeeping/start/{room.id}",
                json={"cleaner_id": str(cleaner.id)},
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 409
