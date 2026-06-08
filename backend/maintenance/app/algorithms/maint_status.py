"""Maintenance request status state machine.

Valid lifecycle::

    queued -> assigned -> in_progress -> resolved
       |          |            |
       +----------+------------+--> cancelled

``resolved`` and ``cancelled`` are terminal.
"""

from __future__ import annotations

from fastapi import HTTPException
from fastapi import status as http_status
from hotelos_shared.enums import MaintStatus

ALLOWED_TRANSITIONS: dict[MaintStatus, set[MaintStatus]] = {
    MaintStatus.QUEUED: {
        MaintStatus.ASSIGNED,
        MaintStatus.IN_PROGRESS,
        MaintStatus.CANCELLED,
    },
    MaintStatus.ASSIGNED: {MaintStatus.IN_PROGRESS, MaintStatus.CANCELLED},
    MaintStatus.IN_PROGRESS: {MaintStatus.RESOLVED, MaintStatus.CANCELLED},
    MaintStatus.RESOLVED: set(),
    MaintStatus.CANCELLED: set(),
    # Legacy 'open' status, treated like 'queued'.
    MaintStatus.OPEN: {
        MaintStatus.QUEUED,
        MaintStatus.ASSIGNED,
        MaintStatus.IN_PROGRESS,
        MaintStatus.CANCELLED,
    },
}


def can_transition(current: MaintStatus, new: MaintStatus) -> bool:
    """Return True if a request may move from ``current`` to ``new``."""
    return new in ALLOWED_TRANSITIONS.get(current, set())


def validate_transition(current: MaintStatus, new: MaintStatus) -> None:
    """Raise HTTP 409 if the requested status transition is not allowed."""
    if not can_transition(current, new):
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail=f"Invalid status transition: {current.value} -> {new.value}",
        )
