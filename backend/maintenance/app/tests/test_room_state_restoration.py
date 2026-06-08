"""Tests for the room-state restoration helper (pure, no DB)."""

from hotelos_shared.enums import RoomStatus

from app.algorithms.room_state import restore_room_status


def test_maintenance_room_is_restored_to_dirty():
    # A room pulled out for repairs needs cleaning before reuse.
    assert restore_room_status(RoomStatus.MAINTENANCE) == RoomStatus.DIRTY


def test_non_maintenance_rooms_are_unchanged():
    for status in (
        RoomStatus.AVAILABLE,
        RoomStatus.OCCUPIED,
        RoomStatus.DIRTY,
        RoomStatus.CLEANING,
        RoomStatus.OUT_OF_SERVICE,
    ):
        assert restore_room_status(status) == status
