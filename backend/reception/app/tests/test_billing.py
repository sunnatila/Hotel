"""Unit tests for the billing algorithm."""

from datetime import UTC, datetime
from decimal import Decimal

from app.algorithms.billing import calculate_billing


def _dt(day: int) -> datetime:
    return datetime(2026, 1, day, 12, 0, tzinfo=UTC)


def test_normal_billing():
    # 3 nights at 100/night, no extras.
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"), check_in_at=_dt(1), check_out_at=_dt(4)
    )
    assert breakdown.nights == 3
    assert breakdown.room_charge == Decimal("300.00")
    assert breakdown.subtotal == Decimal("300.00")
    assert breakdown.tax == Decimal("36.00")  # 300 * 0.12
    assert breakdown.total == Decimal("336.00")


def test_early_checkout_clamps_to_one_night():
    # Same-day checkout -> 0 calendar days, clamped to a minimum of 1 night.
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"), check_in_at=_dt(1), check_out_at=_dt(1)
    )
    assert breakdown.nights == 1
    assert breakdown.subtotal == Decimal("100.00")
    assert breakdown.total == Decimal("112.00")


def test_billing_with_discount_is_capped():
    # 1 night = 100 subtotal; a 500 discount is capped at the subtotal.
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"),
        check_in_at=_dt(1),
        check_out_at=_dt(2),
        discount=Decimal("500"),
    )
    assert breakdown.discount == Decimal("100.00")
    assert breakdown.subtotal == Decimal("0.00")
    assert breakdown.tax == Decimal("0.00")
    assert breakdown.total == Decimal("0.00")


def test_billing_with_services_and_fees():
    # 2 nights @ 100 = 200, + 50 orders, + fees (25 + 15 + 50) = 90 -> 340.
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"),
        check_in_at=_dt(1),
        check_out_at=_dt(3),
        orders_total=Decimal("50"),
        minibar=True,
        premium_wifi=True,
        late_checkout=True,
        minibar_fee=Decimal("25"),
        premium_wifi_fee=Decimal("15"),
        late_checkout_rate=Decimal("0.50"),
    )
    assert breakdown.nights == 2
    assert breakdown.orders_total == Decimal("50.00")
    assert breakdown.fees_total == Decimal("90.00")
    assert breakdown.fees == {
        "minibar": Decimal("25.00"),
        "premium_wifi": Decimal("15.00"),
        "late_checkout": Decimal("50.00"),
    }
    assert breakdown.subtotal == Decimal("340.00")
    assert breakdown.tax == Decimal("40.80")  # 340 * 0.12
    assert breakdown.total == Decimal("380.80")


def test_ts_billing_scenario_2_nights_with_service():
    # Acceptance scenario: 2 nights x $100 + $25 service = $225, +12% tax = $252.
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"),
        check_in_at=_dt(1),
        check_out_at=_dt(3),
        orders_total=Decimal("25"),
    )
    assert breakdown.nights == 2
    assert breakdown.subtotal == Decimal("225.00")
    assert breakdown.tax == Decimal("27.00")
    assert breakdown.total == Decimal("252.00")


def test_negative_discount_treated_as_zero():
    breakdown = calculate_billing(
        nightly_rate=Decimal("100"),
        check_in_at=_dt(1),
        check_out_at=_dt(2),
        discount=Decimal("-30"),
    )
    assert breakdown.discount == Decimal("0.00")
    assert breakdown.total == Decimal("112.00")
