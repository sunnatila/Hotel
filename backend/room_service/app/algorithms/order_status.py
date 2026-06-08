"""Order status state machine.

Valid lifecycle::

    received -> preparing -> delivering -> delivered
        |            |            |
        +------------+------------+--> cancelled

``delivered`` and ``cancelled`` are terminal — no transition leaves them.
"""

from __future__ import annotations

from fastapi import HTTPException
from fastapi import status as http_status
from hotelos_shared.enums import OrderStatus

# Allowed next states for each status.
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.PENDING: {OrderStatus.RECEIVED, OrderStatus.CANCELLED},
    OrderStatus.RECEIVED: {OrderStatus.PREPARING, OrderStatus.CANCELLED},
    OrderStatus.PREPARING: {OrderStatus.DELIVERING, OrderStatus.CANCELLED},
    OrderStatus.DELIVERING: {OrderStatus.DELIVERED, OrderStatus.CANCELLED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


def can_transition(current: OrderStatus, new: OrderStatus) -> bool:
    """Return True if an order may move from ``current`` to ``new``."""
    return new in ALLOWED_TRANSITIONS.get(current, set())


def validate_transition(current: OrderStatus, new: OrderStatus) -> None:
    """Raise HTTP 409 if the requested status transition is not allowed."""
    if not can_transition(current, new):
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail=f"Invalid status transition: {current.value} -> {new.value}",
        )
