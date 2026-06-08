"""Shared FastAPI dependencies for the reception service."""

from fastapi import Request
from hotelos_shared.auth import require_role
from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import UserRole


def get_broker(request: Request) -> BrokerClient:
    """Return the broker client attached to the app during startup."""
    return request.app.state.broker


# Admin-only room CRUD (Settings → Rooms & rates tab). Managers may
# still need to bulk-update rates so they're included.
require_room_admin = require_role(UserRole.ADMIN, UserRole.MANAGER)
