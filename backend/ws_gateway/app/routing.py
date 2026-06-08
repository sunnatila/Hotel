"""Role-based event routing — decides which roles receive which events."""

from __future__ import annotations

from hotelos_shared.enums import UserRole

# Every event belongs to one of four client-facing topics.
EVENT_TOPIC: dict[str, str] = {
    "guest.checked_in": "rooms",
    "guest.checked_out": "rooms",
    "room.status_changed": "rooms",
    "room.cleaning_started": "rooms",
    "room.cleaned": "rooms",
    "order.received": "orders",
    "order.status_changed": "orders",
    "order.delivered": "orders",
    "maintenance.requested": "maintenance",
    "maintenance.assigned": "maintenance",
    "maintenance.resolved": "maintenance",
    # Guest tablet service requests (housekeeping/extras/wakeup/taxi/
    # call_reception). Without this entry the gateway would silently
    # drop the event for every role — the staff UI then only sees the
    # request after its next 10s poll.
    "service.requested": "services",
}

ALL_TOPICS: tuple[str, ...] = ("rooms", "orders", "maintenance", "services")

# Events a receptionist may see on the "maintenance" topic — summaries only.
_RECEPTIONIST_MAINTENANCE = {"maintenance.assigned", "maintenance.resolved"}


def topic_for(event_name: str) -> str | None:
    """Return the topic an event belongs to, or None if unknown."""
    return EVENT_TOPIC.get(event_name)


def role_allows_event(role: UserRole, event_name: str) -> bool:
    """Return True if a user with ``role`` is allowed to receive ``event_name``.

    Rules:
      * admin, manager        — everything
      * receptionist          — rooms, orders, maintenance (assigned/resolved only)
      * housekeeping (cleaner)— room events + maintenance.requested
      * kitchen               — orders only
      * maintenance (tech)    — maintenance only
    """
    topic = EVENT_TOPIC.get(event_name)
    if topic is None:
        return False

    if role in (UserRole.ADMIN, UserRole.MANAGER):
        return True

    if role == UserRole.RECEPTIONIST:
        if topic in ("rooms", "orders", "services"):
            return True
        return event_name in _RECEPTIONIST_MAINTENANCE

    if role == UserRole.HOUSEKEEPING:  # the "cleaner" role
        return (
            topic == "rooms"
            or topic == "services"
            or event_name == "maintenance.requested"
        )

    if role == UserRole.KITCHEN:
        return topic == "orders"

    if role == UserRole.MAINTENANCE:  # the "technician" role
        return topic == "maintenance"

    return False
