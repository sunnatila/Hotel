"""Order pricing — line totals and order totals.

All money is handled as Decimal and rounded to 2 decimal places.
"""

from __future__ import annotations

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

_CENTS = Decimal("0.01")


def _money(value: Decimal | int | float | str) -> Decimal:
    """Quantize a numeric value to a 2-decimal Decimal."""
    return Decimal(value).quantize(_CENTS, rounding=ROUND_HALF_UP)


def line_total(quantity: int, unit_price: Decimal | str) -> Decimal:
    """Return the total for a single order line (quantity x unit price)."""
    return _money(Decimal(quantity) * Decimal(unit_price))


def calculate_order_total(
    line_items: Iterable[tuple[int, Decimal | str]],
) -> Decimal:
    """Sum the line totals of ``(quantity, unit_price)`` pairs into an order total."""
    total = sum(
        (line_total(quantity, unit_price) for quantity, unit_price in line_items),
        Decimal("0"),
    )
    return _money(total)
