"""Shared FastAPI dependencies for the maintenance service."""

from fastapi import Request
from hotelos_shared.auth import require_role
from hotelos_shared.broker import BrokerClient
from hotelos_shared.enums import UserRole

# Receptionists (and managers/admins) raise maintenance requests.
require_request_creator = require_role(
    UserRole.RECEPTIONIST, UserRole.MANAGER, UserRole.ADMIN
)
# Technicians (and managers/admins) assign and update requests.
# The domain "technician" role maps to UserRole.MAINTENANCE.
require_maintenance_updater = require_role(
    UserRole.MAINTENANCE, UserRole.MANAGER, UserRole.ADMIN
)
# Technicians and managers/admins may view the queue and technicians.
require_maintenance_viewer = require_role(
    UserRole.MAINTENANCE, UserRole.MANAGER, UserRole.ADMIN
)


def get_broker(request: Request) -> BrokerClient:
    """Return the broker client attached to the app during startup."""
    return request.app.state.broker
