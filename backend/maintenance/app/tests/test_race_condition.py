"""Test that two parallel resolves free a technician exactly once."""

import asyncio
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import HTTPException
from hotelos_shared.config import settings
from hotelos_shared.db import to_async_url, to_test_url
from hotelos_shared.enums import (
    MaintPhotoKind,
    MaintStatus,
    Proximity,
    RoomStatus,
    RoomType,
    Urgency,
)
from hotelos_shared.models import MaintenanceRequest, Room, Technician
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.algorithms.priority_queue import MaintenancePriorityQueue
from app.services import photo_service
from app.services.request_service import update_request_status


async def test_two_parallel_resolves_free_technician_once(db_session, fake_broker):
    # Seed a busy technician and a request assigned to them, in progress.
    room = Room(
        number=411,
        floor=4,
        type=RoomType.SINGLE,
        status=RoomStatus.MAINTENANCE,
        nightly_rate=Decimal("90.00"),
        proximity=Proximity.CITY_VIEW,
    )
    technician = Technician(
        full_name="Race Technician", speciality="plumbing", busy=True
    )
    db_session.add_all([room, technician])
    await db_session.flush()
    request = MaintenanceRequest(
        room_id=room.id,
        issue="Leak",
        urgency=Urgency.HIGH,
        status=MaintStatus.IN_PROGRESS,
        assigned_to=technician.id,
        reported_at=datetime.now(UTC),
    )
    db_session.add(request)
    await db_session.commit()
    request_id = request.id

    # Resolve now requires an "after" photo — seed one so the resolve is
    # allowed to reach the FOR UPDATE locking step we're actually testing.
    await photo_service.create_photo(
        db_session,
        request_id=request_id,
        kind=MaintPhotoKind.AFTER,
        object_key=f"{request_id}/after/done.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db_session.commit()

    async def resolve_once() -> int:
        """Run one resolve in its own engine/transaction; return the HTTP code."""
        engine = create_async_engine(
            to_async_url(to_test_url(settings.DATABASE_URL)), poolclass=NullPool
        )
        factory = async_sessionmaker(engine, expire_on_commit=False)
        try:
            async with factory() as session:
                await update_request_status(
                    session,
                    broker=fake_broker,
                    request_id=request_id,
                    new_status=MaintStatus.RESOLVED,
                    queue=MaintenancePriorityQueue(),
                )
            return 200
        except HTTPException as exc:
            return exc.status_code
        finally:
            await engine.dispose()

    # Two resolves race; the FOR UPDATE lock serializes them.
    results = await asyncio.gather(resolve_once(), resolve_once())

    # Exactly one succeeds; the other is rejected (request already resolved).
    assert sorted(results) == [200, 409]

    # The technician was freed — exactly once.
    await db_session.refresh(technician)
    assert technician.busy is False
