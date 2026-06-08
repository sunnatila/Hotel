"""Pydantic request/response schemas for the housekeeping API."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from hotelos_shared.enums import Proximity, RoomStatus, RoomType
from pydantic import BaseModel, ConfigDict


class RoomDTO(BaseModel):
    """A hotel room."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    number: int
    floor: int
    type: RoomType
    status: RoomStatus
    nightly_rate: Decimal
    proximity: Proximity
    last_cleaned: datetime | None = None


class QueueItemDTO(RoomDTO):
    """A dirty room in the cleaning queue, with its priority and vacate time."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "number": 204,
                "floor": 2,
                "type": "double",
                "status": "dirty",
                "nightly_rate": "120.00",
                "proximity": "city_view",
                "last_cleaned": "2026-05-20T09:30:00Z",
                "priority": True,
                "last_checkout": "2026-05-22T11:00:00Z",
            }
        },
    )

    priority: bool = False
    last_checkout: datetime | None = None


class CleanerDTO(BaseModel):
    """A housekeeping cleaner."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "7c1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f",
                "full_name": "Maria Cleaner",
                "current_room": None,
            }
        },
    )

    id: uuid.UUID
    full_name: str
    current_room: uuid.UUID | None = None


class StartCleaningRequest(BaseModel):
    """Body for starting a cleaning job — identifies the cleaner."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {"cleaner_id": "7c1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f"}
        }
    )

    cleaner_id: uuid.UUID


class CleaningActionResponse(BaseModel):
    """Result of a start/complete cleaning action."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "room_id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "room_number": 204,
                "status": "cleaning",
                "message": "Cleaning started for room 204.",
            }
        }
    )

    room_id: uuid.UUID
    room_number: int
    status: RoomStatus
    message: str


class AssignResponse(BaseModel):
    """Result of assigning a cleaner to a room."""

    cleaner_id: uuid.UUID
    room_id: uuid.UUID
    message: str
