"""Check-out endpoint: run billing, create the invoice, publish events."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from hotelos_shared.db import get_db
from hotelos_shared.enums import OrderStatus, RoomStatus, StayStatus
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Invoice, Order, Room, Stay
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.algorithms.billing import calculate_billing
from app.config import settings
from app.dependencies import get_broker
from app.events.publishers import publish_checked_out, publish_room_status_changed
from app.metrics import CHECKOUTS
from app.schemas import CheckOutRequest, CheckOutResponse, InvoiceDTO

logger = get_logger("reception.checkout")

router = APIRouter(prefix="/api/reception", tags=["Check-out"])

_CHECKOUT_RESPONSES = {
    200: {
        "description": "Guest checked out and an invoice generated.",
        "content": {
            "application/json": {
                "example": CheckOutResponse.model_config["json_schema_extra"]["example"]
            }
        },
    },
    404: {
        "description": "No stay with the given id.",
        "content": {"application/json": {"example": {"detail": "Stay not found"}}},
    },
    409: {
        "description": "The stay is not currently checked in.",
        "content": {
            "application/json": {
                "example": {"detail": "Stay is not currently checked in"}
            }
        },
    },
}


@router.post(
    "/checkout/{stay_id}",
    response_model=CheckOutResponse,
    summary="Check a guest out",
    responses=_CHECKOUT_RESPONSES,
)
async def check_out(
    stay_id: uuid.UUID,
    payload: CheckOutRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> CheckOutResponse:
    """Compute the bill for a stay, persist an invoice and free the room."""
    broker = get_broker(request)

    stay = await db.get(Stay, stay_id)
    if stay is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Stay not found")
    if stay.status != StayStatus.CHECKED_IN:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Stay is not currently checked in"
        )

    room = await db.get(Room, stay.room_id)

    # Sum delivered room-service orders for this stay.
    orders_total_raw = await db.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(
            Order.stay_id == stay.id, Order.status == OrderStatus.DELIVERED
        )
    )
    orders_total = Decimal(orders_total_raw or 0)

    checkout_at = payload.checkout_at or datetime.now(UTC)
    if checkout_at.tzinfo is None:
        checkout_at = checkout_at.replace(tzinfo=UTC)

    from hotelos_shared.metrics import time_algorithm
    from hotelos_shared.settings_cache import get_setting

    # Tax rate is admin-tunable: read fresh from system_settings (60s cache),
    # falling back to the env default when the row is missing.
    tax_rate_raw = await get_setting("billing.tax_rate", str(settings.TAX_RATE))
    tax_rate = Decimal(str(tax_rate_raw))
    late_pct_raw = await get_setting(
        "billing.late_checkout_fee_percentage", str(settings.LATE_CHECKOUT_RATE)
    )
    late_pct = Decimal(str(late_pct_raw))

    with time_algorithm("billing"):
        breakdown = calculate_billing(
            nightly_rate=Decimal(room.nightly_rate),
            check_in_at=stay.check_in_at,
            check_out_at=checkout_at,
            orders_total=orders_total,
            minibar=payload.minibar_used,
            late_checkout=payload.late_checkout,
            premium_wifi=payload.premium_wifi,
            discount=payload.discount,
            tax_rate=tax_rate,
            minibar_fee=Decimal(str(settings.MINIBAR_FEE)),
            premium_wifi_fee=Decimal(str(settings.PREMIUM_WIFI_FEE)),
            late_checkout_rate=late_pct,
        )

    invoice = Invoice(
        stay_id=stay.id,
        subtotal=breakdown.subtotal,
        tax=breakdown.tax,
        total=breakdown.total,
        discount=breakdown.discount,
        nights=breakdown.nights,
        created_at=datetime.now(UTC),
    )
    db.add(invoice)

    stay.status = StayStatus.CHECKED_OUT
    stay.check_out_at = checkout_at

    previous_status = room.status
    room.status = RoomStatus.DIRTY  # room now needs housekeeping

    await db.flush()
    await db.commit()

    logger.info(
        "guest_checked_out",
        stay_id=str(stay.id),
        invoice_id=str(invoice.id),
        total=str(breakdown.total),
        nights=breakdown.nights,
    )

    await publish_checked_out(
        broker,
        guest_id=stay.guest_id,
        room_id=room.id,
        stay_id=stay.id,
        invoice_id=invoice.id,
    )
    await publish_room_status_changed(
        broker,
        room_id=room.id,
        room_number=room.number,
        old_status=previous_status,
        new_status=RoomStatus.DIRTY,
        actor="reception",
    )
    CHECKOUTS.inc()
    from hotelos_shared.metrics import ACTIVE_STAYS

    ACTIVE_STAYS.dec()

    return CheckOutResponse(
        stay_id=stay.id,
        invoice=InvoiceDTO.model_validate(invoice),
        nights=breakdown.nights,
        message=f"Guest checked out. Total due: {breakdown.total}.",
    )
