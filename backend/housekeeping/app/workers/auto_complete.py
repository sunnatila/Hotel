"""Background worker that auto-completes cleanings after a fixed duration.

Hotel policy: a cleaning that has been "CLEANING" for ≥ 1 hour is treated
as done, even if no cleaner explicitly hit *Mark resolved*. This keeps the
front desk's room board honest — a tablet flipping a room into cleaning
won't strand it there forever if the cleaner forgets to close out.

The loop wakes every 60 s, scans for stale open cleaning logs, and
performs the same state transition the manual ``/complete`` endpoint
does (status → AVAILABLE, last_cleaned stamped, room.cleaned event
published, cleaning_log closed). Idempotent — running twice is safe.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.enums import RoomStatus
from hotelos_shared.logging import get_logger
from hotelos_shared.models import CleaningLog, Room
from sqlalchemy import select

from app.events.publishers import publish_room_cleaned, publish_room_status_changed
from app.metrics import CLEANINGS_COMPLETED
from app.services import cleaner_service

logger = get_logger("housekeeping.auto-complete")

#: A cleaning open for at least this long is auto-finished.
AUTO_COMPLETE_AFTER = timedelta(hours=1)
#: How often to scan. Cheap to run — single index lookup.
TICK_SECONDS = 60.0


async def _process_once(broker: BrokerClient) -> int:
    """Finish every cleaning whose `started_at` is older than the cap.

    Returns the number of rooms transitioned (for logging / metrics).
    """
    cutoff = datetime.now(UTC) - AUTO_COMPLETE_AFTER
    flipped = 0

    async with AsyncSessionLocal() as db:
        # Open cleaning logs (completed_at IS NULL) that started at
        # least the cap ago. CleaningLog has no `room` relationship so
        # we fetch each room separately — there are typically only a
        # handful of stale rows per tick.
        stmt = select(CleaningLog).where(
            CleaningLog.completed_at.is_(None),
            CleaningLog.started_at <= cutoff,
        )
        stale = (await db.execute(stmt)).scalars().all()

        for log in stale:
            room: Room | None = await db.get(Room, log.room_id)
            if room is None:
                # Orphaned log — close it so the next tick doesn't re-scan.
                log.completed_at = datetime.now(UTC)
                continue
            if room.status != RoomStatus.CLEANING:
                # Room already moved on (manual complete or admin reset).
                # Close the log so we stop seeing it.
                log.completed_at = datetime.now(UTC)
                continue

            previous = room.status
            room.status = RoomStatus.AVAILABLE
            room.last_cleaned = datetime.now(UTC)
            await cleaner_service.close_cleaning_log(db, room.id)
            flipped += 1

            await publish_room_cleaned(broker, room_id=room.id)
            await publish_room_status_changed(
                broker,
                room_id=room.id,
                room_number=room.number,
                old_status=previous,
                new_status=RoomStatus.AVAILABLE,
            )
            CLEANINGS_COMPLETED.inc()
            logger.info(
                "auto_completed_cleaning",
                room_number=room.number,
                started_at=log.started_at.isoformat(),
            )

        if flipped:
            await db.commit()

    return flipped


async def run_loop(broker: BrokerClient) -> None:
    """Forever-loop wrapper. Survives transient DB errors with a back-off."""
    logger.info(
        "auto_complete_started",
        after_minutes=int(AUTO_COMPLETE_AFTER.total_seconds() // 60),
        tick_seconds=TICK_SECONDS,
    )
    while True:
        try:
            await _process_once(broker)
        except Exception as exc:  # noqa: BLE001 — keep the loop alive
            logger.warning("auto_complete_tick_failed", error=str(exc))
        await asyncio.sleep(TICK_SECONDS)
