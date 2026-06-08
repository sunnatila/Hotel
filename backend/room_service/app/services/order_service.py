"""Database queries for orders."""

from __future__ import annotations

import uuid

from hotelos_shared.enums import OrderStatus
from hotelos_shared.models import Order, OrderItem, Room, Stay
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Statuses an order can no longer leave.
TERMINAL_STATUSES = (OrderStatus.DELIVERED, OrderStatus.CANCELLED)

# Eager-load options so order items + their menu items are available
# without triggering lazy loads (which fail under async).
_WITH_ITEMS = selectinload(Order.items).selectinload(OrderItem.menu_item)


async def get_order_with_items(db: AsyncSession, order_id: uuid.UUID) -> Order | None:
    """Return an order with its items and their menu items eagerly loaded."""
    result = await db.execute(
        select(Order).where(Order.id == order_id).options(_WITH_ITEMS)
    )
    return result.scalars().first()


async def list_orders(
    db: AsyncSession,
    *,
    status: OrderStatus | None = None,
    room_number: int | None = None,
    stay_id: uuid.UUID | None = None,
) -> list[Order]:
    """Return orders, optionally filtered by status, room number, or stay.

    ``stay_id`` is the privacy-safe path the tablet uses — it scopes to
    a single guest's stay so a check-out + new check-in wipes the
    visible history.
    """
    stmt = select(Order).options(_WITH_ITEMS)
    if status is not None:
        stmt = stmt.where(Order.status == status)
    if stay_id is not None:
        stmt = stmt.where(Order.stay_id == stay_id)
    elif room_number is not None:
        stmt = (
            stmt.join(Stay, Order.stay_id == Stay.id)
            .join(Room, Stay.room_id == Room.id)
            .where(Room.number == room_number)
        )
    stmt = stmt.order_by(Order.created_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_active_orders_for_stay(
    db: AsyncSession, stay_id: uuid.UUID
) -> list[Order]:
    """Return non-terminal (still active) orders for a stay."""
    result = await db.execute(
        select(Order).where(
            Order.stay_id == stay_id,
            Order.status.notin_(TERMINAL_STATUSES),
        )
    )
    return list(result.scalars().all())
