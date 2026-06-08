"""Domain events: names, the BaseEvent envelope and typed payload schemas."""

from __future__ import annotations

import enum
import uuid
from datetime import UTC, datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from .enums import OrderStatus, RoomStatus, Urgency


class EventName(str, enum.Enum):
    """Canonical names of every event published on the broker."""

    GUEST_CHECKED_IN = "guest.checked_in"
    GUEST_CHECKED_OUT = "guest.checked_out"
    ROOM_STATUS_CHANGED = "room.status_changed"
    ROOM_CLEANING_STARTED = "room.cleaning_started"
    ROOM_CLEANED = "room.cleaned"
    ORDER_RECEIVED = "order.received"
    ORDER_STATUS_CHANGED = "order.status_changed"
    ORDER_DELIVERED = "order.delivered"
    MAINTENANCE_REQUESTED = "maintenance.requested"
    MAINTENANCE_ASSIGNED = "maintenance.assigned"
    MAINTENANCE_RESOLVED = "maintenance.resolved"
    SERVICE_REQUESTED = "service.requested"


def _utcnow() -> datetime:
    return datetime.now(UTC)


class BaseEvent(BaseModel):
    """Envelope wrapping every event published to / consumed from the broker."""

    event_id: uuid.UUID = Field(default_factory=uuid.uuid4)
    event_name: EventName
    occurred_at: datetime = Field(default_factory=_utcnow)
    version: int = 1
    payload: dict = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Typed payload schemas — one per event.
# ---------------------------------------------------------------------------
class GuestCheckedIn(BaseModel):
    guest_id: uuid.UUID
    room_id: uuid.UUID
    stay_id: uuid.UUID
    room_number: int


class GuestCheckedOut(BaseModel):
    guest_id: uuid.UUID
    room_id: uuid.UUID
    stay_id: uuid.UUID
    invoice_id: uuid.UUID


class RoomStatusChanged(BaseModel):
    room_id: uuid.UUID
    room_number: int
    old_status: RoomStatus
    new_status: RoomStatus
    actor: str


class CleaningStarted(BaseModel):
    room_id: uuid.UUID
    cleaner_id: uuid.UUID


class RoomCleaned(BaseModel):
    room_id: uuid.UUID


class OrderReceived(BaseModel):
    order_id: uuid.UUID
    stay_id: uuid.UUID
    room_number: int
    items: list[dict]
    total: Decimal
    #: Where the order was placed from — used by the staff frontend to
    #: decide whether to ring the "new order" chime + sidebar badge.
    #: ``"tablet"`` for guest in-room kiosks (API-token auth), ``"staff"``
    #: for orders typed up at the front desk.
    source: str = "staff"


class OrderStatusChanged(BaseModel):
    order_id: uuid.UUID
    old: OrderStatus
    new: OrderStatus


class OrderDelivered(BaseModel):
    order_id: uuid.UUID
    total: Decimal


class MaintenanceRequested(BaseModel):
    request_id: uuid.UUID
    room_id: uuid.UUID
    room_number: int
    urgency: Urgency
    issue: str


class MaintenanceAssigned(BaseModel):
    request_id: uuid.UUID
    technician_id: uuid.UUID


class MaintenanceResolved(BaseModel):
    request_id: uuid.UUID
    duration_minutes: int


class ServiceRequested(BaseModel):
    """Guest-initiated service request from an in-room tablet."""

    request_id: uuid.UUID
    room_id: uuid.UUID
    room_number: int
    service_type: str  # ServiceType value
    # Free-form per-type details, e.g.
    #   extras  -> {"items": ["towels"]}
    #   wakeup  -> {"scheduled_at": "..."}
    #   taxi    -> {"destination": "...", "pickup_at": "...", "passengers": 2}
    details: dict = Field(default_factory=dict)


# Maps each event to its payload schema; used by the broker to validate
# dict payloads before publishing.
EVENT_PAYLOADS: dict[EventName, type[BaseModel]] = {
    EventName.GUEST_CHECKED_IN: GuestCheckedIn,
    EventName.GUEST_CHECKED_OUT: GuestCheckedOut,
    EventName.ROOM_STATUS_CHANGED: RoomStatusChanged,
    EventName.ROOM_CLEANING_STARTED: CleaningStarted,
    EventName.ROOM_CLEANED: RoomCleaned,
    EventName.ORDER_RECEIVED: OrderReceived,
    EventName.ORDER_STATUS_CHANGED: OrderStatusChanged,
    EventName.ORDER_DELIVERED: OrderDelivered,
    EventName.MAINTENANCE_REQUESTED: MaintenanceRequested,
    EventName.MAINTENANCE_ASSIGNED: MaintenanceAssigned,
    EventName.MAINTENANCE_RESOLVED: MaintenanceResolved,
    EventName.SERVICE_REQUESTED: ServiceRequested,
}
