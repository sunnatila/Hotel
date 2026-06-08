"""Tests for the maintenance priority queue (pure, no DB)."""

import uuid
from datetime import UTC, datetime, timedelta

from hotelos_shared.enums import Urgency

from app.algorithms.priority_queue import MaintenancePriorityQueue

_BASE = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)


def test_urgency_ordering_critical_before_low():
    queue = MaintenancePriorityQueue()
    low, normal, high, critical = (uuid.uuid4() for _ in range(4))
    # Push in deliberately mixed order.
    queue.push(request_id=low, urgency=Urgency.LOW, reported_at=_BASE)
    queue.push(request_id=critical, urgency=Urgency.CRITICAL, reported_at=_BASE)
    queue.push(request_id=normal, urgency=Urgency.MEDIUM, reported_at=_BASE)
    queue.push(request_id=high, urgency=Urgency.HIGH, reported_at=_BASE)

    assert queue.snapshot() == [critical, high, normal, low]


def test_same_urgency_is_fifo_by_reported_time():
    queue = MaintenancePriorityQueue()
    first, second, third = (uuid.uuid4() for _ in range(3))
    # Push out of time order; all the same urgency.
    queue.push(
        request_id=second,
        urgency=Urgency.HIGH,
        reported_at=_BASE + timedelta(minutes=2),
    )
    queue.push(
        request_id=first, urgency=Urgency.HIGH, reported_at=_BASE + timedelta(minutes=1)
    )
    queue.push(
        request_id=third, urgency=Urgency.HIGH, reported_at=_BASE + timedelta(minutes=3)
    )

    assert queue.snapshot() == [first, second, third]


def test_pop_returns_highest_priority_first():
    queue = MaintenancePriorityQueue()
    low, critical = uuid.uuid4(), uuid.uuid4()
    queue.push(request_id=low, urgency=Urgency.LOW, reported_at=_BASE)
    queue.push(request_id=critical, urgency=Urgency.CRITICAL, reported_at=_BASE)

    assert queue.pop() == critical
    assert queue.pop() == low
    assert queue.pop() is None


def test_remove_drops_an_entry():
    queue = MaintenancePriorityQueue()
    keep, drop = uuid.uuid4(), uuid.uuid4()
    queue.push(request_id=keep, urgency=Urgency.HIGH, reported_at=_BASE)
    queue.push(
        request_id=drop, urgency=Urgency.HIGH, reported_at=_BASE + timedelta(minutes=1)
    )

    assert queue.remove(drop) is True
    assert queue.snapshot() == [keep]
    assert queue.remove(uuid.uuid4()) is False  # unknown id
