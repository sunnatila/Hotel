"""Shared FastAPI dependencies for the room service."""

from fastapi import Request
from hotelos_shared.auth import require_role
from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import UserRole

# Receptionists (and managers/admins) place orders on behalf of guests.
require_order_creator = require_role(
    UserRole.RECEPTIONIST, UserRole.MANAGER, UserRole.ADMIN
)
# Kitchen staff (and managers/admins) advance order status.
require_status_updater = require_role(
    UserRole.KITCHEN, UserRole.MANAGER, UserRole.ADMIN
)
# Only admins manage the menu.
require_admin = require_role(UserRole.ADMIN)


def get_broker(request: Request) -> BrokerClient:
    """Return the broker client attached to the app during startup."""
    return request.app.state.broker
