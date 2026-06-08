"""Small state machine for restoring a room's status after maintenance."""

from __future__ import annotations

from hotelos_shared.enums import RoomStatus

# When a maintenance job finishes, the room leaves the MAINTENANCE state.
# Repair work leaves the room needing housekeeping, so it becomes DIRTY;
# every other status is considered unaffected and is left as-is.
_RESTORE_MAP: dict[RoomStatus, RoomStatus] = {
    RoomStatus.MAINTENANCE: RoomStatus.DIRTY,
}


def restore_room_status(current: RoomStatus) -> RoomStatus:
    """Return the room status to apply once a maintenance request resolves.

    A room that was pulled out for repairs (``MAINTENANCE``) comes back as
    ``DIRTY`` — it must be cleaned before it can be re-let. A room in any other
    state was never taken out of service, so its status is returned unchanged.
    """
    return _RESTORE_MAP.get(current, current)
