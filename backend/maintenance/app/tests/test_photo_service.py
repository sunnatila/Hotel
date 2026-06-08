"""Tests for the maintenance photo service and resolve-gating rule."""

from __future__ import annotations

from decimal import Decimal

import pytest
from fastapi import HTTPException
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


def _room() -> Room:
    return Room(
        number=512,
        floor=5,
        type=RoomType.DOUBLE,
        status=RoomStatus.MAINTENANCE,
        nightly_rate=Decimal("120.00"),
        proximity=Proximity.CITY_VIEW,
    )


async def _seed_in_progress_request(db, fake_broker, queue):
    room = _room()
    technician = Technician(full_name="Bob Technician", speciality="electrical")
    db.add_all([room, technician])
    await db.flush()

    request = await request_service.create_request(
        db, room_id=room.id, issue="AC broken", urgency=Urgency.HIGH
    )
    await db.commit()
    queue.push(
        request_id=request.id, urgency=request.urgency, reported_at=request.reported_at
    )
    await assign_next(db, broker=fake_broker, queue=queue)

    # Starting work requires a "before" photo.
    await photo_service.create_photo(
        db,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/seed.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db.commit()

    await request_service.update_request_status(
        db,
        broker=fake_broker,
        request_id=request.id,
        new_status=MaintStatus.IN_PROGRESS,
        queue=queue,
    )
    return request


async def test_create_list_and_count_photos(db_session):
    room = _room()
    db_session.add(room)
    await db_session.flush()
    request = await request_service.create_request(
        db_session, room_id=room.id, issue="AC broken", urgency=Urgency.HIGH
    )
    await db_session.commit()

    before_one = await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/abc.jpg",
        content_type="image/jpeg",
        size_bytes=2048,
        uploaded_by=None,
    )
    before_two = await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/def.jpg",
        content_type="image/jpeg",
        size_bytes=1024,
        uploaded_by=None,
    )
    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.AFTER,
        object_key=f"{request.id}/after/xyz.jpg",
        content_type="image/jpeg",
        size_bytes=4096,
        uploaded_by=None,
    )
    await db_session.commit()

    all_photos = await photo_service.list_photos(db_session, request_id=request.id)
    assert {p.id for p in all_photos} == {
        before_one.id,
        before_two.id,
        all_photos[-1].id,
    }
    assert all_photos[0].uploaded_at <= all_photos[-1].uploaded_at  # asc order

    before_photos = await photo_service.list_photos(
        db_session, request_id=request.id, kind=MaintPhotoKind.BEFORE
    )
    assert {p.id for p in before_photos} == {before_one.id, before_two.id}

    assert (
        await photo_service.count_photos(
            db_session, request_id=request.id, kind=MaintPhotoKind.BEFORE
        )
        == 2
    )
    assert (
        await photo_service.count_photos(
            db_session, request_id=request.id, kind=MaintPhotoKind.AFTER
        )
        == 1
    )


async def test_delete_photo_removes_row(db_session):
    room = _room()
    db_session.add(room)
    await db_session.flush()
    request = await request_service.create_request(
        db_session, room_id=room.id, issue="x", urgency=Urgency.LOW
    )
    await db_session.commit()

    photo = await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/a.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db_session.commit()

    await photo_service.delete_photo(db_session, photo)
    await db_session.commit()

    assert await photo_service.get_photo(db_session, photo.id) is None


async def test_start_blocked_without_before_photo(db_session, fake_broker):
    """The service must refuse IN_PROGRESS if no 'before' photo exists."""
    queue = MaintenancePriorityQueue()
    room = _room()
    technician = Technician(full_name="Bob Technician", speciality="electrical")
    db_session.add_all([room, technician])
    await db_session.flush()

    request = await request_service.create_request(
        db_session, room_id=room.id, issue="AC broken", urgency=Urgency.HIGH
    )
    await db_session.commit()
    queue.push(
        request_id=request.id,
        urgency=request.urgency,
        reported_at=request.reported_at,
    )
    await assign_next(db_session, broker=fake_broker, queue=queue)

    with pytest.raises(HTTPException) as exc:
        await request_service.update_request_status(
            db_session,
            broker=fake_broker,
            request_id=request.id,
            new_status=MaintStatus.IN_PROGRESS,
            queue=queue,
        )
    assert exc.value.status_code == 422
    assert "before" in exc.value.detail.lower()

    await db_session.refresh(request)
    assert request.status == MaintStatus.ASSIGNED  # unchanged


async def test_resolve_blocked_without_after_photo(db_session, fake_broker):
    """The service must refuse RESOLVED if no 'after' photo exists."""
    queue = MaintenancePriorityQueue()
    request = await _seed_in_progress_request(db_session, fake_broker, queue)

    # Even with a "before" photo, resolving must still fail.
    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/p.jpg",
        content_type="image/jpeg",
        size_bytes=10,
        uploaded_by=None,
    )
    await db_session.commit()

    with pytest.raises(HTTPException) as exc:
        await request_service.update_request_status(
            db_session,
            broker=fake_broker,
            request_id=request.id,
            new_status=MaintStatus.RESOLVED,
            queue=queue,
        )
    assert exc.value.status_code == 422

    await db_session.refresh(request)
    assert request.status == MaintStatus.IN_PROGRESS  # unchanged
    assert request.resolved_at is None


async def test_resolve_succeeds_with_after_photo(db_session, fake_broker):
    queue = MaintenancePriorityQueue()
    request = await _seed_in_progress_request(db_session, fake_broker, queue)

    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.AFTER,
        object_key=f"{request.id}/after/done.jpg",
        content_type="image/jpeg",
        size_bytes=10,
        uploaded_by=None,
    )
    await db_session.commit()

    await request_service.update_request_status(
        db_session,
        broker=fake_broker,
        request_id=request.id,
        new_status=MaintStatus.RESOLVED,
        queue=queue,
    )
    await db_session.refresh(request)
    assert request.status == MaintStatus.RESOLVED
    assert request.resolved_at is not None


async def test_photos_cascade_on_request_delete(db_session):
    room = _room()
    db_session.add(room)
    await db_session.flush()
    request = await request_service.create_request(
        db_session, room_id=room.id, issue="x", urgency=Urgency.LOW
    )
    await db_session.commit()

    await photo_service.create_photo(
        db_session,
        request_id=request.id,
        kind=MaintPhotoKind.BEFORE,
        object_key=f"{request.id}/before/c.jpg",
        content_type="image/jpeg",
        size_bytes=1,
        uploaded_by=None,
    )
    await db_session.commit()

    await db_session.delete(request)
    await db_session.commit()

    leftover = await photo_service.list_photos(db_session, request_id=request.id)
    assert leftover == []
