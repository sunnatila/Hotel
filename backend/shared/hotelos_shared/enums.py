"""Domain enumerations used across HotelOS models and services."""

import enum


class RoomType(str, enum.Enum):
    """Category of a hotel room."""

    SINGLE = "single"
    DOUBLE = "double"
    TWIN = "twin"
    SUITE = "suite"
    DELUXE = "deluxe"
    FAMILY = "family"


class RoomStatus(str, enum.Enum):
    """Current operational status of a room."""

    AVAILABLE = "available"
    OCCUPIED = "occupied"
    DIRTY = "dirty"
    CLEANING = "cleaning"
    MAINTENANCE = "maintenance"
    OUT_OF_SERVICE = "out_of_service"


class Proximity(str, enum.Enum):
    """Notable location characteristic of a room."""

    NEAR_ELEVATOR = "near_elevator"
    NEAR_STAIRS = "near_stairs"
    CORNER = "corner"
    SEA_VIEW = "sea_view"
    CITY_VIEW = "city_view"
    GARDEN_VIEW = "garden_view"


class StayStatus(str, enum.Enum):
    """Lifecycle state of a guest stay."""

    RESERVED = "reserved"
    CHECKED_IN = "checked_in"
    CHECKED_OUT = "checked_out"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


class OrderStatus(str, enum.Enum):
    """Lifecycle state of a room-service order."""

    PENDING = "pending"
    RECEIVED = "received"
    PREPARING = "preparing"
    DELIVERING = "delivering"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class Urgency(str, enum.Enum):
    """Urgency level of a maintenance request."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class MaintStatus(str, enum.Enum):
    """Lifecycle state of a maintenance request."""

    OPEN = "open"
    QUEUED = "queued"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CANCELLED = "cancelled"


class MaintPhotoKind(str, enum.Enum):
    """Which side of the repair a technician's photo documents."""

    BEFORE = "before"
    AFTER = "after"


class ServiceType(str, enum.Enum):
    """Kind of guest-initiated service request from an in-room tablet."""

    HOUSEKEEPING = "housekeeping"  # Generic clean / tidy request
    WAKEUP = "wakeup"  # Wake-up call at a scheduled time
    TAXI = "taxi"  # Taxi pickup request
    EXTRAS = "extras"  # Extra amenities (towels, pillows, etc.)
    CALL_RECEPTION = "call_reception"  # Guest wants the front desk to call them back


class ServiceStatus(str, enum.Enum):
    """Lifecycle state of a guest service request."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    FULFILLED = "fulfilled"
    CANCELLED = "cancelled"


class UserRole(str, enum.Enum):
    """Role assigned to a system user."""

    ADMIN = "admin"
    MANAGER = "manager"
    RECEPTIONIST = "receptionist"
    HOUSEKEEPING = "housekeeping"
    MAINTENANCE = "maintenance"
    KITCHEN = "kitchen"
