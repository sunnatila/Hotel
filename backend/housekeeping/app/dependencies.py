"""Shared FastAPI dependencies for the housekeeping service."""

from fastapi import Request
from hotelos_shared.auth import require_role
from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import UserRole

# Every housekeeping endpoint requires one of these roles.
# Note: the domain "cleaner" role maps to UserRole.HOUSEKEEPING.
require_housekeeping_role = require_role(
    UserRole.HOUSEKEEPING, UserRole.MANAGER, UserRole.ADMIN
)


def get_broker(request: Request) -> BrokerClient:
    """Return the broker client attached to the app during startup."""
    return request.app.state.broker
