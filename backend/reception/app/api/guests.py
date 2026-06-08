"""Guest and stay listing endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.db import get_db
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas import GuestDetailDTO, StayDTO
from app.services import guest_service

router = APIRouter(prefix="/api/reception", tags=["Guests"])


class GuestListItemDTO(BaseModel):
    """Compact guest row for the guest list: identity + stay-count + flag
    saying whether they're currently in the hotel."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    passport: str
    phone: str
    email: str | None = None
    created_at: datetime
    stays_count: int
    currently_checked_in: bool


@router.get(
    "/guests",
    response_model=list[GuestListItemDTO],
    summary="List all guests (with optional name/passport search)",
)
async def list_guests(
    search: str | None = None,
    limit: int = 200,
    db: AsyncSession = Depends(get_db),
) -> list[GuestListItemDTO]:
    """Used by the Guests page in the staff frontend."""
    rows = await guest_service.list_guests(db, search=search, limit=limit)
    return [
        GuestListItemDTO(
            id=g.id,
            full_name=g.full_name,
            passport=g.passport,
            phone=g.phone,
            email=g.email,
            created_at=g.created_at,
            stays_count=n,
            currently_checked_in=active,
        )
        for g, n, active in rows
    ]


@router.get(
    "/stays/active",
    response_model=list[StayDTO],
    summary="List active stays",
)
async def list_active_stays(db: AsyncSession = Depends(get_db)) -> list[StayDTO]:
    """Return every stay that is currently checked in."""
    stays = await guest_service.list_active_stays(db)
    return [StayDTO.model_validate(s) for s in stays]


@router.get(
    "/guests/{guest_id}",
    response_model=GuestDetailDTO,
    summary="Get a guest with their stay history",
    responses={
        404: {
            "description": "No guest with the given id.",
            "content": {"application/json": {"example": {"detail": "Guest not found"}}},
        }
    },
)
async def get_guest(
    guest_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> GuestDetailDTO:
    """Return a single guest together with every stay they have had."""
    guest = await guest_service.get_guest(db, guest_id)
    if guest is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Guest not found")

    stays = await guest_service.list_guest_stays(db, guest_id)
    detail = GuestDetailDTO.model_validate(guest)
    detail.stays = [StayDTO.model_validate(s) for s in stays]
    return detail
