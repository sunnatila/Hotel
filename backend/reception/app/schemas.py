"""Pydantic request/response schemas (DTOs) for the reception API."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from hotelos_shared.enums import Proximity, RoomStatus, RoomType, StayStatus
from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------------------
# Entity DTOs
# ---------------------------------------------------------------------------


class RoomDTO(BaseModel):
    """A hotel room."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "number": 204,
                "floor": 2,
                "type": "double",
                "status": "available",
                "nightly_rate": "120.00",
                "proximity": "city_view",
                "last_cleaned": "2026-05-21T09:30:00Z",
            }
        },
    )

    id: uuid.UUID
    number: int
    floor: int
    type: RoomType
    status: RoomStatus
    nightly_rate: Decimal
    proximity: Proximity
    last_cleaned: datetime | None = None
    #: When the *currently open* cleaning started, if status is CLEANING.
    #: Drives the 1-hour countdown chip on the room card. None for any
    #: other status or when no open cleaning_log exists.
    cleaning_started_at: datetime | None = None


class GuestDTO(BaseModel):
    """A hotel guest."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "9b8c7d6e-5f4a-3b2c-1d0e-9f8a7b6c5d4e",
                "full_name": "Alice Example",
                "passport": "AA1234567",
                "phone": "+998901234567",
                "email": "alice@example.com",
                "notes": None,
                "created_at": "2026-05-22T10:00:00Z",
            }
        },
    )

    id: uuid.UUID
    full_name: str
    passport: str
    phone: str
    email: str | None = None
    notes: str | None = None
    created_at: datetime


class StayDTO(BaseModel):
    """A guest stay (the link between a guest and a room over time)."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "11112222-3333-4444-5555-666677778888",
                "guest_id": "9b8c7d6e-5f4a-3b2c-1d0e-9f8a7b6c5d4e",
                "room_id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "check_in_at": "2026-05-22T14:00:00Z",
                "check_out_at": None,
                "status": "checked_in",
                "notes": None,
            }
        },
    )

    id: uuid.UUID
    guest_id: uuid.UUID
    room_id: uuid.UUID
    check_in_at: datetime
    check_out_at: datetime | None = None
    status: StayStatus
    notes: str | None = None


class InvoiceDTO(BaseModel):
    """A finalized invoice for a stay."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "aaaabbbb-cccc-dddd-eeee-ffff00001111",
                "stay_id": "11112222-3333-4444-5555-666677778888",
                "subtotal": "360.00",
                "tax": "43.20",
                "total": "403.20",
                "discount": "0.00",
                "nights": 3,
                "created_at": "2026-05-25T11:00:00Z",
            }
        },
    )

    id: uuid.UUID
    stay_id: uuid.UUID
    subtotal: Decimal
    tax: Decimal
    total: Decimal
    discount: Decimal
    nights: int
    created_at: datetime


# ---------------------------------------------------------------------------
# Composite DTOs
# ---------------------------------------------------------------------------


class RoomWithGuestDTO(RoomDTO):
    """A room plus the guest currently occupying it, if any."""

    current_guest: GuestDTO | None = None


class RoomDetailDTO(RoomDTO):
    """A room plus its full stay history (most recent first)."""

    stays: list[StayDTO] = Field(default_factory=list)


class GuestDetailDTO(GuestDTO):
    """A guest plus their stay history (most recent first)."""

    stays: list[StayDTO] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Check-in
# ---------------------------------------------------------------------------


class CreateRoomRequest(BaseModel):
    """Body for adding a new room (admin/manager)."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "number": 305,
                "floor": 3,
                "type": "double",
                "status": "available",
                "nightly_rate": "140.00",
                "proximity": "sea_view",
            }
        }
    )

    number: int = Field(gt=0, le=10_000)
    floor: int = Field(ge=0, le=200)
    type: RoomType
    status: RoomStatus = RoomStatus.AVAILABLE
    nightly_rate: Decimal = Field(gt=0)
    proximity: Proximity


class UpdateRoomRequest(BaseModel):
    """Body for partial-updating a room. All fields optional."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {"nightly_rate": "150.00", "status": "out_of_service"}
        }
    )

    number: int | None = Field(default=None, gt=0, le=10_000)
    floor: int | None = Field(default=None, ge=0, le=200)
    type: RoomType | None = None
    status: RoomStatus | None = None
    nightly_rate: Decimal | None = Field(default=None, gt=0)
    proximity: Proximity | None = None


class BulkRateUpdateRequest(BaseModel):
    """Apply a flat % or absolute change to every (or a typed subset of) room.

    ``percent_change`` is interpreted as a multiplier delta — e.g. ``10``
    means +10% (rate × 1.10), ``-5`` means -5% (rate × 0.95).
    ``absolute_change`` adds a fixed amount to every rate.
    Provide exactly one.
    """

    model_config = ConfigDict(
        json_schema_extra={"example": {"percent_change": "10", "room_type": "double"}}
    )

    percent_change: Decimal | None = None
    absolute_change: Decimal | None = None
    room_type: RoomType | None = None


class BulkRateUpdateResponse(BaseModel):
    """How many rooms had their rate adjusted by a bulk operation."""

    updated: int


class CheckInRequest(BaseModel):
    """Guest details and room preferences for a check-in."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "full_name": "Alice Example",
                "passport": "AA1234567",
                "phone": "+998901234567",
                "email": "alice@example.com",
                "notes": "Late arrival expected",
                "room_type": "double",
                "floor_preference": 2,
                "proximity_preference": "city_view",
            }
        }
    )

    full_name: str = Field(min_length=1)
    passport: str = Field(min_length=1)
    phone: str = Field(min_length=1)
    email: str | None = None
    notes: str | None = None

    room_type: RoomType
    floor_preference: int | None = None
    proximity_preference: Proximity | None = None


class CheckInResponse(BaseModel):
    """Result of a successful check-in."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "stay_id": "11112222-3333-4444-5555-666677778888",
                "guest_id": "9b8c7d6e-5f4a-3b2c-1d0e-9f8a7b6c5d4e",
                "room": RoomDTO.model_config["json_schema_extra"]["example"],
                "check_in_at": "2026-05-22T14:00:00Z",
                "message": "Guest Alice Example checked in to room 204.",
            }
        }
    )

    stay_id: uuid.UUID
    guest_id: uuid.UUID
    room: RoomDTO
    check_in_at: datetime
    message: str


# ---------------------------------------------------------------------------
# Check-out
# ---------------------------------------------------------------------------


class CheckOutRequest(BaseModel):
    """Extra charges and adjustments applied at check-out."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "minibar_used": True,
                "late_checkout": False,
                "premium_wifi": True,
                "discount": "20.00",
                "checkout_at": None,
            }
        }
    )

    minibar_used: bool = False
    late_checkout: bool = False
    premium_wifi: bool = False
    discount: Decimal = Decimal("0")
    checkout_at: datetime | None = None


class CheckOutResponse(BaseModel):
    """Result of a successful check-out, including the generated invoice."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "stay_id": "11112222-3333-4444-5555-666677778888",
                "invoice": InvoiceDTO.model_config["json_schema_extra"]["example"],
                "nights": 3,
                "message": "Guest checked out. Total due: 403.20.",
            }
        }
    )

    stay_id: uuid.UUID
    invoice: InvoiceDTO
    nights: int
    message: str
