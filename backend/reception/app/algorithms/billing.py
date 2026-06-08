"""Billing algorithm — turns a stay into an invoice breakdown.

Rules:
  * nights   = (checkout - checkin).days, with a minimum of 1
  * subtotal = nightly_rate * nights + delivered orders + extra fees
  * extra fees = minibar, premium wifi, and late checkout (+50% of one night)
  * discount is capped at the subtotal, then subtracted
  * tax      = subtotal * TAX_RATE
  * total    = subtotal + tax

All money is handled as Decimal and rounded to 2 decimal places.
"""
.
from __future__ import annotations

from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from pydantic import BaseModel

_CENTS = Decimal("0.01")


def _money(value: Decimal | int | float | str) -> Decimal:
    """Quantize any numeric value to a 2-decimal Decimal."""
    return Decimal(value).quantize(_CENTS, rounding=ROUND_HALF_UP)


class BillingBreakdown(BaseModel):
    """Itemized result of the billing calculation."""

    nights: int
    room_charge: Decimal
    orders_total: Decimal
    fees: dict[str, Decimal]
    fees_total: Decimal
    subtotal: Decimal  # after discount
    discount: Decimal
    tax: Decimal
    total: Decimal


def calculate_billing(
    *,
    nightly_rate: Decimal,
    check_in_at: datetime,
    check_out_at: datetime,
    orders_total: Decimal = Decimal("0"),
    minibar: bool = False,
    late_checkout: bool = False,
    premium_wifi: bool = False,
    discount: Decimal = Decimal("0"),
    tax_rate: Decimal = Decimal("0.12"),
    minibar_fee: Decimal = Decimal("25.00"),
    premium_wifi_fee: Decimal = Decimal("15.00"),
    late_checkout_rate: Decimal = Decimal("0.50"),
) -> BillingBreakdown:
    """Compute a full billing breakdown for a stay.

    Edge cases handled:
      * Early / same-day checkout -> nights is clamped to a minimum of 1.
      * A discount larger than the subtotal is capped at the subtotal.
      * A negative discount is treated as zero.
    """
    nightly_rate = Decimal(nightly_rate)
    orders_total = Decimal(orders_total)
    discount = Decimal(discount)
    tax_rate = Decimal(tax_rate)

    # nights — at least 1, even for an early or same-day checkout.
    nights = (check_out_at - check_in_at).days
    if nights < 1:
        nights = 1

    room_charge = nightly_rate * nights

    # Extra fees.
    fees: dict[str, Decimal] = {}
    if minibar:
        fees["minibar"] = _money(minibar_fee)
    if premium_wifi:
        fees["premium_wifi"] = _money(premium_wifi_fee)
    if late_checkout:
        # Late checkout costs an extra fraction of one nightly rate.
        fees["late_checkout"] = _money(nightly_rate * Decimal(late_checkout_rate))
    fees_total = sum(fees.values(), Decimal("0"))

    subtotal = room_charge + orders_total + fees_total

    # Discount: never negative, never more than the subtotal.
    if discount < 0:
        discount = Decimal("0")
    discount = min(discount, subtotal)
    subtotal_after_discount = subtotal - discount

    tax = subtotal_after_discount * tax_rate
    total = subtotal_after_discount + tax

    return BillingBreakdown(
        nights=nights,
        room_charge=_money(room_charge),
        orders_total=_money(orders_total),
        fees=fees,
        fees_total=_money(fees_total),
        subtotal=_money(subtotal_after_discount),
        discount=_money(discount),
        tax=_money(tax),
        total=_money(total),
    )
