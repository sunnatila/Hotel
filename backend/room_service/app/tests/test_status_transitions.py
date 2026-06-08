"""Tests for the order status state machine (pure, no DB)."""

import pytest
from fastapi import HTTPException
from hotelos_shared.enums import OrderStatus

from app.algorithms.order_status import can_transition, validate_transition


def test_valid_full_lifecycle():
    # received -> preparing -> delivering -> delivered
    assert can_transition(OrderStatus.RECEIVED, OrderStatus.PREPARING)
    assert can_transition(OrderStatus.PREPARING, OrderStatus.DELIVERING)
    assert can_transition(OrderStatus.DELIVERING, OrderStatus.DELIVERED)


def test_invalid_backwards_transition_rejected():
    # delivered -> preparing is not allowed
    assert not can_transition(OrderStatus.DELIVERED, OrderStatus.PREPARING)
    with pytest.raises(HTTPException) as exc_info:
        validate_transition(OrderStatus.DELIVERED, OrderStatus.PREPARING)
    assert exc_info.value.status_code == 409


def test_skipping_a_step_rejected():
    # received -> delivered (skipping preparing/delivering) is not allowed
    assert not can_transition(OrderStatus.RECEIVED, OrderStatus.DELIVERED)


def test_terminal_states_have_no_transitions():
    assert not can_transition(OrderStatus.DELIVERED, OrderStatus.CANCELLED)
    assert not can_transition(OrderStatus.CANCELLED, OrderStatus.RECEIVED)


def test_cancel_allowed_from_any_active_state():
    assert can_transition(OrderStatus.RECEIVED, OrderStatus.CANCELLED)
    assert can_transition(OrderStatus.PREPARING, OrderStatus.CANCELLED)
    assert can_transition(OrderStatus.DELIVERING, OrderStatus.CANCELLED)


def test_validate_transition_passes_for_valid_move():
    # Should not raise.
    validate_transition(OrderStatus.RECEIVED, OrderStatus.PREPARING)
