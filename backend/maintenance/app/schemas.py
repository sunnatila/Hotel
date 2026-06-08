"""Pydantic request/response schemas for the maintenance API."""

from __future__ import annotations

import uuid
from datetime import datetime

from hotelos_shared.enums import MaintPhotoKind, MaintStatus, Urgency
from pydantic import BaseModel, ConfigDict, Field


class TechnicianDTO(BaseModel):
    """A maintenance technician."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "7e1d2c3b-4a5f-6e7d-8c9b-0a1b2c3d4e5f",
                "full_name": "Bob Technician",
                "speciality": "electrical",
                "busy": False,
            }
        },
    )

    id: uuid.UUID
    full_name: str
    speciality: str
    busy: bool


class MaintenanceRequestDTO(BaseModel):
    """A maintenance request."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "3a2b1c0d-9e8f-7a6b-5c4d-3e2f1a0b9c8d",
                "room_id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "issue": "Air conditioning not cooling",
                "urgency": "high",
                "status": "queued",
                "assigned_to": None,
                "reported_at": "2026-05-22T14:00:00Z",
                "resolved_at": None,
                "notes": None,
            }
        },
    )

    id: uuid.UUID
    room_id: uuid.UUID
    issue: str
    urgency: Urgency
    status: MaintStatus
    assigned_to: uuid.UUID | None = None
    reported_at: datetime
    resolved_at: datetime | None = None
    notes: str | None = None


class CreateRequestBody(BaseModel):
    """Body for raising a new maintenance request."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "room_id": "5f1c0e9a-1d2b-4c3d-8e4f-0a1b2c3d4e5f",
                "issue": "Air conditioning not cooling",
                "urgency": "high",
            }
        }
    )

    room_id: uuid.UUID
    issue: str = Field(min_length=1)
    urgency: Urgency


class UpdateStatusBody(BaseModel):
    """Body for changing a request's status (in_progress / resolved / cancelled)."""

    model_config = ConfigDict(json_schema_extra={"example": {"status": "in_progress"}})

    status: MaintStatus


class MaintenancePhotoDTO(BaseModel):
    """A before/after photo attached to a maintenance request.

    ``url`` is a short-lived presigned GET — the browser fetches the bytes
    directly from MinIO using it. Clients should re-list when it's expired
    (the listing call mints a fresh one each time).
    """

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "9f8e7d6c-5b4a-3c2d-1e0f-9a8b7c6d5e4f",
                "request_id": "3a2b1c0d-9e8f-7a6b-5c4d-3e2f1a0b9c8d",
                "kind": "before",
                "content_type": "image/jpeg",
                "size_bytes": 184320,
                "uploaded_at": "2026-05-29T09:42:00Z",
                "uploaded_by": "1b2c3d4e-5f6a-7b8c-9d0e-1f2a3b4c5d6e",
                "url": "http://localhost:9000/maintenance-photos/...?X-Amz-Signature=...",
            }
        },
    )

    id: uuid.UUID
    request_id: uuid.UUID
    kind: MaintPhotoKind
    content_type: str
    size_bytes: int
    uploaded_at: datetime
    uploaded_by: uuid.UUID | None
    url: str


class AssignResultDTO(BaseModel):
    """Result of a /assign attempt — either an assignment or an explanation."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "assigned": False,
                "message": "no free technicians",
                "request": None,
            }
        }
    )

    assigned: bool
    message: str
    request: MaintenanceRequestDTO | None = None
