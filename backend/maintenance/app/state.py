"""Process-wide in-memory state shared across the maintenance service.

The priority queue and the wake event are singletons: the API endpoints, the
background observer and the event subscribers all operate on the same objects.
"""

from __future__ import annotations

import asyncio

from app.algorithms.priority_queue import MaintenancePriorityQueue

# The live priority queue of pending (QUEUED) maintenance requests.
queue: MaintenancePriorityQueue = MaintenancePriorityQueue()

# Set whenever the queue changes (new request) or a technician frees up,
# so the background observer can attempt assignment without waiting out
# its full interval.
wake_event: asyncio.Event = asyncio.Event()
