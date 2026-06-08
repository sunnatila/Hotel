"""Cleaning queue algorithm — FIFO ordering with active-floor priority.

The cleaning queue holds every dirty room. Ordering rules:

  1. Priority tier first — rooms on a floor that currently has active
     (checked-in) guests are cleaned first, so a freshly-occupied floor is
     made presentable quickly.
  2. Within each tier, rooms are ordered by check-out time, most recent
     first (DESC), matching the queue endpoint contract.

The function is pure (no DB access) so it is trivial to unit-test.
"""

from __future__ import annotations

import uuid
from collections.abc import Mapping, Sequence
from datetime import datetime

from hotelos_shared.models import Room


def is_priority_room(room: Room, active_floors: set[int]) -> bool:
    """Return True if the room sits on a floor with active guests."""
    return room.floor in active_floors


def order_cleaning_queue(
    rooms: Sequence[Room],
    *,
    active_floors: set[int],
    checkout_times: Mapping[uuid.UUID, datetime] | None = None,
) -> list[Room]:
    """Return the dirty rooms ordered for cleaning.

    Priority rooms (on active-guest floors) come first; within each tier the
    most recently vacated room is listed first.
    """
    times = checkout_times or {}

    def sort_key(room: Room) -> tuple[int, float]:
        priority_tier = 0 if is_priority_room(room, active_floors) else 1
        checkout = times.get(room.id)
        checkout_ts = checkout.timestamp() if checkout is not None else 0.0
        # Negate the timestamp so a more recent check-out sorts first (DESC).
        return (priority_tier, -checkout_ts)

    return sorted(rooms, key=sort_key)
