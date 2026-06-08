"""In-memory priority queue for maintenance requests, built on ``heapq``.

Each entry is a tuple ``(priority, reported_at, request_id)``:

  * ``priority`` — lower is more urgent (critical=0, high=1, normal=2, low=3),
  * ``reported_at`` — earlier first, giving FIFO order within an urgency,
  * ``request_id`` — a final, stable tie-breaker.

``heapq`` is a min-heap, so the smallest tuple — the most urgent, earliest
request — is always at the front.
"""

from __future__ import annotations

import heapq
import uuid
from datetime import datetime

from hotelos_shared.enums import Urgency

# Lower number == higher priority.
URGENCY_RANK: dict[Urgency, int] = {
    Urgency.CRITICAL: 0,
    Urgency.HIGH: 1,
    Urgency.MEDIUM: 2,  # "normal"
    Urgency.LOW: 3,
}

_Entry = tuple[int, datetime, str]


class MaintenancePriorityQueue:
    """A heap-ordered queue of pending maintenance requests."""

    def __init__(self) -> None:
        self._heap: list[_Entry] = []

    def push(
        self, *, request_id: uuid.UUID, urgency: Urgency, reported_at: datetime
    ) -> None:
        """Add a request to the queue."""
        heapq.heappush(
            self._heap, (URGENCY_RANK[urgency], reported_at, str(request_id))
        )

    def pop(self) -> uuid.UUID | None:
        """Remove and return the highest-priority request id, or None if empty."""
        if not self._heap:
            return None
        _, _, request_id = heapq.heappop(self._heap)
        return uuid.UUID(request_id)

    def peek(self) -> uuid.UUID | None:
        """Return the highest-priority request id without removing it."""
        if not self._heap:
            return None
        return uuid.UUID(self._heap[0][2])

    def snapshot(self) -> list[uuid.UUID]:
        """Return all queued request ids in full priority order."""
        return [uuid.UUID(entry[2]) for entry in sorted(self._heap)]

    def remove(self, request_id: uuid.UUID) -> bool:
        """Remove a request from the queue; return True if it was present."""
        target = str(request_id)
        for index, entry in enumerate(self._heap):
            if entry[2] == target:
                self._heap[index] = self._heap[-1]
                self._heap.pop()
                heapq.heapify(self._heap)
                return True
        return False

    def clear(self) -> None:
        """Empty the queue."""
        self._heap.clear()

    def __len__(self) -> int:
        return len(self._heap)
