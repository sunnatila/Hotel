"""Event publishers — emit room-service domain events onto the broker."""

from __future__ import annotations

import uuid
from decimal import Decimal

from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import OrderStatus
from hotelos_shared.events import (
    EventName,
    OrderDelivered,
    OrderReceived,
    OrderStatusChanged,
)


async def publish_order_received(
    broker: BrokerClient,
    *,
    order_id: uuid.UUID,
    stay_id: uuid.UUID,
    room_number: int,
    items: list[dict],
    total: Decimal,
    source: str = "staff",
):
    """Publish an ``order.received`` event.

    ``source`` distinguishes guest-tablet orders from staff-entered ones
    so the staff frontend can suppress duplicate notification chimes
    when a receptionist is the one who just typed the order.
    """
    return await broker.publish(
        EventName.ORDER_RECEIVED,
        OrderReceived(
            order_id=order_id,
            stay_id=stay_id,
            room_number=room_number,
            items=items,
            total=total,
            source=source,
        ),
    )


async def publish_order_status_changed(
    broker: BrokerClient,
    *,
    order_id: uuid.UUID,
    old: OrderStatus,
    new: OrderStatus,
):
    """Publish an ``order.status_changed`` event."""
    return await broker.publish(
        EventName.ORDER_STATUS_CHANGED,
        OrderStatusChanged(order_id=order_id, old=old, new=new),
    )


async def publish_order_delivered(
    broker: BrokerClient, *, order_id: uuid.UUID, total: Decimal
):
    """Publish an ``order.delivered`` event (reception bills it at checkout)."""
    return await broker.publish(
        EventName.ORDER_DELIVERED,
        OrderDelivered(order_id=order_id, total=total),
    )
