"""Order endpoints: create, list, detail and status updates."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request
from hotelos_shared.db import get_db
from hotelos_shared.enums import OrderStatus, StayStatus
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Order, OrderItem, Room, Stay
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.order_status import validate_transition
from app.algorithms.pricing import calculate_order_total, line_total
from app.dependencies import get_broker, require_order_creator, require_status_updater
from app.events.publishers import (
    publish_order_delivered,
    publish_order_received,
    publish_order_status_changed,
)
from app.metrics import ORDERS_CREATED, ORDERS_DELIVERED
from app.schemas import (
    CreateOrderRequest,
    OrderDTO,
    OrderItemDTO,
    RateOrderRequest,
    UpdateStatusRequest,
)
from app.services import menu_service, order_service

logger = get_logger("room-service.orders")

router = APIRouter(prefix="/api/room-service", tags=["Orders"])


def to_order_dto(order: Order) -> OrderDTO:
    """Build an OrderDTO from an order with eagerly-loaded items + menu items."""
    items = [
        OrderItemDTO(
            id=item.id,
            menu_item_id=item.menu_item_id,
            menu_item_name=item.menu_item.name,
            quantity=item.quantity,
            unit_price=item.unit_price,
            line_total=line_total(item.quantity, item.unit_price),
        )
        for item in order.items
    ]
    return OrderDTO(
        id=order.id,
        stay_id=order.stay_id,
        status=order.status,
        total=order.total,
        rating=order.rating,
        rating_comment=order.rating_comment,
        created_at=order.created_at,
        updated_at=order.updated_at,
        items=items,
    )


@router.post(
    "/orders",
    response_model=OrderDTO,
    status_code=201,
    summary="Create a room-service order",
    dependencies=[Depends(require_order_creator)],
    responses={
        404: {"description": "Stay or menu item not found."},
        409: {"description": "Stay is not active, or a menu item is unavailable."},
    },
)
async def create_order(
    payload: CreateOrderRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> OrderDTO:
    """Create an order for an active stay; the total is computed from the items."""
    broker = get_broker(request)

    stay = await db.get(Stay, payload.stay_id)
    if stay is None:
        raise HTTPException(404, "Stay not found")
    if stay.status != StayStatus.CHECKED_IN:
        raise HTTPException(409, "Stay is not active")

    room = await db.get(Room, stay.room_id)

    now = datetime.now(UTC)
    order = Order(
        stay_id=stay.id,
        status=OrderStatus.RECEIVED,
        total=Decimal("0.00"),
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    await db.flush()

    line_pairs: list[tuple[int, Decimal]] = []
    items_payload: list[dict] = []
    for line in payload.items:
        menu_item = await menu_service.get_menu_item(db, line.menu_item_id)
        if menu_item is None:
            raise HTTPException(404, f"Menu item {line.menu_item_id} not found")
        if not menu_item.available:
            raise HTTPException(409, f"Menu item '{menu_item.name}' is not available")
        db.add(
            OrderItem(
                order_id=order.id,
                menu_item_id=menu_item.id,
                quantity=line.quantity,
                unit_price=menu_item.price,
            )
        )
        line_pairs.append((line.quantity, menu_item.price))
        items_payload.append(
            {
                "menu_item_id": str(menu_item.id),
                "name": menu_item.name,
                "quantity": line.quantity,
                "unit_price": str(menu_item.price),
            }
        )

    order.total = calculate_order_total(line_pairs)
    await db.flush()
    await db.commit()

    logger.info("order_created", order_id=str(order.id), total=str(order.total))

    # API tokens issued for in-room tablets all start with ``hos_``.
    # Reception staff log in with a regular JWT, so the absence of that
    # prefix flags the order as front-desk-entered.
    auth_header = request.headers.get("authorization", "")
    source = "tablet" if "hos_" in auth_header else "staff"
    await publish_order_received(
        broker,
        order_id=order.id,
        stay_id=stay.id,
        room_number=room.number,
        items=items_payload,
        total=order.total,
        source=source,
    )
    ORDERS_CREATED.inc()

    loaded = await order_service.get_order_with_items(db, order.id)
    return to_order_dto(loaded)


@router.get(
    "/orders",
    response_model=list[OrderDTO],
    summary="List orders (optionally filtered)",
)
async def list_orders(
    status: OrderStatus | None = None,
    room: int | None = None,
    stay_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[OrderDTO]:
    """List orders, optionally filtered by status, room number, or stay.

    The tablet's "My Orders" view passes ``stay_id`` so a new guest
    in the same room never sees the previous occupant's history.
    """
    orders = await order_service.list_orders(
        db,
        status=status,
        room_number=room,
        stay_id=stay_id,
    )
    return [to_order_dto(order) for order in orders]


@router.get(
    "/orders/{order_id}",
    response_model=OrderDTO,
    summary="Get an order with its items",
    responses={404: {"description": "Order not found."}},
)
async def get_order(
    order_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> OrderDTO:
    """Return a single order with its line items."""
    order = await order_service.get_order_with_items(db, order_id)
    if order is None:
        raise HTTPException(404, "Order not found")
    return to_order_dto(order)


@router.patch(
    "/orders/{order_id}/status",
    response_model=OrderDTO,
    summary="Update an order's status",
    dependencies=[Depends(require_status_updater)],
    responses={
        404: {"description": "Order not found."},
        409: {"description": "Invalid status transition."},
    },
)
async def update_order_status(
    order_id: uuid.UUID,
    payload: UpdateStatusRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> OrderDTO:
    """Advance an order's status, enforcing the allowed lifecycle transitions."""
    broker = get_broker(request)

    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Order not found")

    old_status = order.status
    validate_transition(old_status, payload.status)
    order.status = payload.status
    await db.commit()

    logger.info(
        "order_status_changed",
        order_id=str(order.id),
        old=old_status.value,
        new=payload.status.value,
    )

    await publish_order_status_changed(
        broker, order_id=order.id, old=old_status, new=payload.status
    )
    if payload.status == OrderStatus.DELIVERED:
        await publish_order_delivered(broker, order_id=order.id, total=order.total)
        ORDERS_DELIVERED.inc()

    loaded = await order_service.get_order_with_items(db, order.id)
    return to_order_dto(loaded)


@router.post(
    "/orders/{order_id}/rating",
    response_model=OrderDTO,
    summary="Submit a 1–5 star rating + optional comment (guest tablet)",
    responses={
        404: {"description": "Order not found."},
        409: {"description": "Order has not been delivered yet."},
    },
)
async def rate_order(
    order_id: uuid.UUID,
    payload: RateOrderRequest,
    db: AsyncSession = Depends(get_db),
) -> OrderDTO:
    """Record a guest's after-delivery rating. Open endpoint — the tablet
    posts from the in-room device on behalf of the guest.

    Guards:
      * order must exist
      * order must be in ``delivered`` state (no rating mid-prep)
      * first submission sets the star score; later submissions can only
        edit the comment so the score stays honest.
    """
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Order not found")
    if order.status != OrderStatus.DELIVERED:
        raise HTTPException(409, "You can only rate a delivered order.")

    if order.rating is None:
        order.rating = payload.rating
    order.rating_comment = payload.comment
    await db.commit()

    logger.info(
        "order_rated",
        order_id=str(order.id),
        rating=order.rating,
        has_comment=bool(order.rating_comment),
    )

    loaded = await order_service.get_order_with_items(db, order.id)
    return to_order_dto(loaded)
