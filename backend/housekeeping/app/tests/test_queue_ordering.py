"""Tests for the cleaning queue ordering algorithm (pure, no DB)."""

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from hotelos_shared.models import Room

from app.algorithms.cleaning_queue import order_cleaning_queue


def _room(number: int, *, floor: int) -> Room:
    return Room(
        id=uuid.uuid4(),
        number=number,
        floor=floor,
        type=RoomType.DOUBLE,
        status=RoomStatus.DIRTY,
        nightly_rate=Decimal("100.00"),
        proximity=Proximity.CITY_VIEW,
    )


def test_priority_floor_is_cleaned_first():
    normal = _room(101, floor=1)
    priority = _room(305, floor=3)

    ordered = order_cleaning_queue(
        [normal, priority], active_floors={3}, checkout_times={}
    )
    assert [r.number for r in ordered] == [305, 101]


def test_most_recent_checkout_first_within_a_tier():
    now = datetime.now(UTC)
    older = _room(201, floor=2)
    newer = _room(202, floor=2)
    checkout_times = {
        older.id: now - timedelta(hours=5),
        newer.id: now - timedelta(hours=1),
    }

    ordered = order_cleaning_queue(
        [older, newer], active_floors=set(), checkout_times=checkout_times
    )
    # No priority floors -> ordered purely by check-out time DESC.
    assert [r.number for r in ordered] == [202, 201]


def test_priority_beats_checkout_time():
    now = datetime.now(UTC)
    # Normal-floor room vacated very recently...
    recent_normal = _room(110, floor=1)
    # ...priority-floor room vacated long ago.
    old_priority = _room(420, floor=4)
    checkout_times = {
        recent_normal.id: now - timedelta(minutes=5),
        old_priority.id: now - timedelta(hours=12),
    }

    ordered = order_cleaning_queue(
        [recent_normal, old_priority],
        active_floors={4},
        checkout_times=checkout_times,
    )
    # Priority floor wins even though it was vacated much earlier.
    assert ordered[0].number == 420
