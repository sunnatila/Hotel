"""Background queue observer — periodically auto-assigns the maintenance queue.

The observer wakes either every ``interval`` seconds or as soon as the
``wake_event`` is set (a new request arrived, or a technician freed up), then
assigns as many queued requests to free technicians as it can.
"""

from __future__ import annotations

import asyncio

from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.logging import get_logger

from app import state
from app.services.assignment import assign_next

logger = get_logger("maintenance.observer")


async def run_auto_assign(broker: BrokerClient) -> int:
    """Assign as many queued requests to free technicians as possible."""
    assigned = 0
    async with AsyncSessionLocal() as db:
        while True:
            result = await assign_next(db, broker=broker, queue=state.queue)
            if result.reason != "assigned":
                break
            assigned += 1
    return assigned


async def queue_observer(broker: BrokerClient, interval: float = 30.0) -> None:
    """Run the auto-assignment sweep forever, on a timer and on demand."""
    logger.info("queue_observer_started", interval=interval)
    while True:
        try:
            await asyncio.wait_for(state.wake_event.wait(), timeout=interval)
        except TimeoutError:
            pass  # periodic sweep
        state.wake_event.clear()
        try:
            count = await run_auto_assign(broker)
            if count:
                logger.info("auto_assigned", count=count)
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001 - observer must keep running
            logger.error("observer_error", error=str(exc))
