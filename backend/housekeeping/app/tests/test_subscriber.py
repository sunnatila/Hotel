"""Test the guest.checked_out subscriber: the room becomes dirty + queued."""

from decimal import Decimal

from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.models import Room

from app.events.subscribers import handle_checked_out
from app.services import room_service


async def test_checked_out_marks_room_dirty_and_queues_it(db_session):
    # An occupied room that a guest is about to leave.
    room = Room(
        number=606,
        floor=6,
        type=RoomType.DOUBLE,
        status=RoomStatus.OCCUPIED,
        nightly_rate=Decimal("110.00"),
        proximity=Proximity.CITY_VIEW,
    )
    db_session.add(room)
    await db_session.commit()

    # The reception service publishes this when a guest checks out.
    event = BaseEvent(
        event_name=EventName.GUEST_CHECKED_OUT,
        payload={
            "guest_id": "00000000-0000-0000-0000-000000000001",
            "room_id": str(room.id),
            "invoice_id": "00000000-0000-0000-0000-000000000002",
        },
    )

    await handle_checked_out(db_session, event)
    await db_session.commit()

    # The room is now dirty...
    await db_session.refresh(room)
    assert room.status == RoomStatus.DIRTY

    # ...and therefore appears in the cleaning queue.
    dirty_rooms = await room_service.list_dirty_rooms(db_session)
    assert room.id in {r.id for r in dirty_rooms}


async def test_checked_out_with_unknown_room_is_ignored(db_session):
    # An event for a room that does not exist must not raise.
    event = BaseEvent(
        event_name=EventName.GUEST_CHECKED_OUT,
        payload={"room_id": "00000000-0000-0000-0000-0000000000ff"},
    )
    await handle_checked_out(db_session, event)
    await db_session.commit()

    dirty_rooms = await room_service.list_dirty_rooms(db_session)
    assert dirty_rooms == []
