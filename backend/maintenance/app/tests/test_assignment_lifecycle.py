"""Integration test for the queued -> assigned -> in_progress -> resolved flow."""

from decimal import Decimal

from hotelos_shared.enums import (
    MaintPhotoKind,
    MaintStatus,
    Proximity,
    RoomStatus,
    RoomType,
    Urgency,
)
from hotelos_shared.models import Room, Technician

from app.algorithms.priority_queue import MaintenancePriorityQueue
from app.services import photo_service, request_service
from app.services.assignment import assign_next


async def test_assignment_lifecycle(db_session, fake_broker):
    # Seed a room and a free technician.
    room = Room(
        number=410,
        floor=4,
        type=RoomType.DOUBLE,
        status=RoomStatus.MAINTENANCE,
        nightly_rate=Decimal("100.00"),
        proximity=Proximity.CITY_VIEW,
    )
    technician = Technician(full_name="Bob Technician", speciality="electrical")
    db_session.add_all([room, technician])
    await db_session.flush()

    queue = MaintenancePriorityQueue()

    # 1. Create a queued request.
    request = await request_service.create_request(
        db_session, room_id=room.id, issue="AC broken", urgency=Urgency.HIGH
    )
    await db_session.commit()
    assert request.status == MaintStatus.QUEUED
    queue.push(
        request_id=request.id,
        urgency=request.urgency,
        reported_at=request.reported_at,
    )

    # 2. Assign it.
    result = await assign_next(db_session, broker=fake_broker, queue=queue)
    assert result.reason == "assigned"
    assert result.request.status == MaintStatus.ASSIGNED
    assert result.request.assigned_to == technician.id
    await db_session.refresh(technician)
    assert technician.busy is True

    # Technician uploads a "before" photo before starting work — required
    # by the photo-gating rule on the in_progress transition.
    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/broken.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db_session.commit()

    # 3. Start work.
    await request_service.update_request_status(
        db_session,
        broker=fake_broker,
        request_id=request.id,
        new_status=MaintStatus.IN_PROGRESS,
        queue=queue,
    )

    # Technician uploads an "after" photo before resolving — required
    # by the photo-gating rule on the resolve transition.
    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.AFTER,
        object_key=f"{request.id}/after/fixed.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db_session.commit()

    # 4. Resolve it.
    await request_service.update_request_status(
        db_session,
        broker=fake_broker,
        request_id=request.id,
        new_status=MaintStatus.RESOLVED,
        queue=queue,
    )

    await db_session.refresh(request)
    await db_session.refresh(technician)
    await db_session.refresh(room)
    assert request.status == MaintStatus.RESOLVED
    assert request.resolved_at is not None
    assert technician.busy is False  # technician freed on resolve
    assert room.status == RoomStatus.DIRTY  # restored from MAINTENANCE

    events = [e.event_name.value for e in fake_broker.published]
    assert "maintenance.assigned" in events
    assert "maintenance.resolved" in events
