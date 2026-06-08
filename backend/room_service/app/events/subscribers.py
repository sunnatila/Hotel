"""Event subscribers — react to events from other services."""

from __future__ import annotations

import uuid

from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.enums import OrderStatus
from hotelos_shared.events import BaseEvent, EventName
from hotelos_shared.logging import get_logger

from app.services.order_service import get_active_orders_for_stay

logger = get_logger("room-service.subscribers")


async def handle_checked_out(db, event: BaseEvent) -> None:
    """A guest checked out -> cancel any still-active orders for that stay.

    This is a rare edge case (an order outstanding at check-out time); the
    orders are simply cancelled so they are never delivered or billed.
    """
    stay_id = event.payload.get("stay_id")
    if stay_id is None:
        return
    orders = await get_active_orders_for_stay(db, uuid.UUID(str(stay_id)))
    for order in orders:
        order.status = OrderStatus.CANCELLED
    if orders:
        logger.info(
            "orders_cancelled_on_checkout",
            stay_id=str(stay_id),
            cancelled=len(orders),
        )


async def on_guest_checked_out(event: BaseEvent) -> None:
    """Broker handler for ``guest.checked_out``."""
    async with AsyncSessionLocal() as db:
        await handle_checked_out(db, event)
        await db.commit()


async def register_subscribers(broker: BrokerClient) -> None:
    """Subscribe the room service to the events it cares about."""
    await broker.subscribe(EventName.GUEST_CHECKED_OUT, on_guest_checked_out)
