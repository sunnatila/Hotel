"""Tests for order total calculation (pure, no DB)."""

from decimal import Decimal

from app.algorithms.pricing import calculate_order_total, line_total


def test_line_total():
    assert line_total(4, Decimal("7.25")) == Decimal("29.00")


def test_single_line_order_total():
    assert calculate_order_total([(3, Decimal("18.50"))]) == Decimal("55.50")


def test_multi_line_order_total():
    total = calculate_order_total(
        [
            (2, Decimal("10.00")),
            (1, Decimal("5.25")),
            (3, Decimal("2.00")),
        ]
    )
    # 20.00 + 5.25 + 6.00
    assert total == Decimal("31.25")


def test_empty_order_total_is_zero():
    assert calculate_order_total([]) == Decimal("0.00")


def test_total_is_rounded_to_cents():
    # 3 x 3.333 = 9.999 -> 10.00
    assert calculate_order_total([(3, Decimal("3.333"))]) == Decimal("10.00")
