"""Tests for the 5-criteria room assignment algorithm.

Includes the named acceptance scenarios TS-01, TS-06 and TS-07.
"""

import asyncio
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi import HTTPException
from hotelos_shared.config import settings
from hotelos_shared.db import to_async_url, to_test_url
from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from hotelos_shared.models import Room
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.algorithms.room_assignment import assign_room


def _room(
    number: int,
    *,
    type: RoomType = RoomType.DOUBLE,
    status: RoomStatus = RoomStatus.AVAILABLE,
    floor: int = 1,
    last_cleaned: datetime | None = None,
    proximity: Proximity = Proximity.CITY_VIEW,
    rate: str = "100.00",
) -> Room:
    return Room(
        number=number,
        floor=floor,
        type=type,
        status=status,
        nightly_rate=Decimal(rate),
        proximity=proximity,
        last_cleaned=last_cleaned,
    )


# ---------------------------------------------------------------------------
# Per-criterion tests
# ---------------------------------------------------------------------------


async def test_criterion1_filters_by_room_type(db_session):
    db_session.add_all(
        [_room(101, type=RoomType.SINGLE), _room(102, type=RoomType.DOUBLE)]
    )
    await db_session.commit()

    room = await assign_room(db_session, room_type=RoomType.DOUBLE)
    assert room.number == 102


async def test_criterion2_filters_by_status(db_session):
    db_session.add_all(
        [
            _room(201, status=RoomStatus.OCCUPIED),
            _room(202, status=RoomStatus.AVAILABLE),
        ]
    )
    await db_session.commit()

    room = await assign_room(db_session, room_type=RoomType.DOUBLE)
    assert room.number == 202


async def test_criterion3_floor_preference_falls_back(db_session):
    # No room on floor 9 -> the soft floor filter falls back to all floors.
    db_session.add(_room(301, floor=2))
    await db_session.commit()

    room = await assign_room(db_session, room_type=RoomType.DOUBLE, floor_preference=9)
    assert room.number == 301


async def test_criterion4_sorts_by_last_cleaned_ascending(db_session):
    now = datetime.now(UTC)
    db_session.add_all(
        [
            _room(501, last_cleaned=now - timedelta(hours=1)),
            _room(502, last_cleaned=now - timedelta(hours=10)),  # longest clean
            _room(503, last_cleaned=now - timedelta(hours=5)),
        ]
    )
    await db_session.commit()

    room = await assign_room(db_session, room_type=RoomType.DOUBLE)
    assert room.number == 502


async def test_criterion5_proximity_tie_breaker(db_session):
    now = datetime.now(UTC)
    db_session.add_all(
        [
            # 601 is longest-clean, but 602 matches the proximity preference.
            _room(
                601,
                last_cleaned=now - timedelta(hours=10),
                proximity=Proximity.CITY_VIEW,
            ),
            _room(
                602, last_cleaned=now - timedelta(hours=1), proximity=Proximity.SEA_VIEW
            ),
        ]
    )
    await db_session.commit()

    room = await assign_room(
        db_session, room_type=RoomType.DOUBLE, proximity_preference=Proximity.SEA_VIEW
    )
    assert room.number == 602


# ---------------------------------------------------------------------------
# Named acceptance scenarios
# ---------------------------------------------------------------------------


async def test_ts01_double_room_found_on_floor_3(db_session):
    """TS-01: a double room is found on the preferred floor 3."""
    db_session.add_all(
        [
            _room(310, type=RoomType.SINGLE, floor=3),  # wrong type
            _room(311, type=RoomType.DOUBLE, floor=1),  # right type, wrong floor
            _room(312, type=RoomType.DOUBLE, floor=3),  # the match
        ]
    )
    await db_session.commit()

    room = await assign_room(db_session, room_type=RoomType.DOUBLE, floor_preference=3)
    assert room.type == RoomType.DOUBLE
    assert room.floor == 3
    assert room.number == 312


async def test_ts06_concurrent_checkins_get_different_rooms(db_session):
    """TS-06: two parallel check-ins must never be assigned the same room.

    The SELECT ... FOR UPDATE lock in assign_room serializes the two
    transactions, so the second one only sees the room still free.
    """
    db_session.add_all(
        [
            _room(701, last_cleaned=datetime.now(UTC) - timedelta(hours=5)),
            _room(702, last_cleaned=datetime.now(UTC) - timedelta(hours=3)),
        ]
    )
    await db_session.commit()

    async def check_in_once() -> int:
        # Each "check-in" runs in its own engine / transaction.
        engine = create_async_engine(
            to_async_url(to_test_url(settings.DATABASE_URL)), poolclass=NullPool
        )
        factory = async_sessionmaker(engine, expire_on_commit=False)
        try:
            async with factory() as session:
                room = await assign_room(session, room_type=RoomType.DOUBLE)
                room.status = RoomStatus.OCCUPIED
                await session.commit()
                return room.number
        finally:
            await engine.dispose()

    first, second = await asyncio.gather(check_in_once(), check_in_once())
    assert first != second
    assert {first, second} == {701, 702}


async def test_ts07_all_rooms_occupied_returns_clear_error(db_session):
    """TS-07: when every room is occupied, a clear 409 error is returned."""
    db_session.add_all(
        [
            _room(801, status=RoomStatus.OCCUPIED),
            _room(802, status=RoomStatus.OCCUPIED),
            _room(803, status=RoomStatus.OCCUPIED),
        ]
    )
    await db_session.commit()

    with pytest.raises(HTTPException) as exc_info:
        await assign_room(db_session, room_type=RoomType.DOUBLE)
    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "No rooms available"


async def test_no_rooms_at_all_returns_409(db_session):
    """An empty database also yields a 409 (nothing survives the hard filters)."""
    with pytest.raises(HTTPException) as exc_info:
        await assign_room(db_session, room_type=RoomType.SUITE)
    assert exc_info.value.status_code == 409
