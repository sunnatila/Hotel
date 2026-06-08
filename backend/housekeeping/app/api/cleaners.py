"""Cleaner endpoints: list, create, edit, delete, and assign cleaners."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Cleaner
from pydantic import BaseModel, Field
from sqlalchemy import delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import require_housekeeping_role
from app.schemas import AssignResponse, CleanerDTO
from app.services import cleaner_service, room_service

logger = get_logger("housekeeping.cleaners")

router = APIRouter(
    prefix="/api/housekeeping",
    tags=["Cleaners"],
    dependencies=[Depends(require_housekeeping_role)],
)


@router.get(
    "/cleaners",
    response_model=list[CleanerDTO],
    summary="List all cleaners",
)
async def list_cleaners(db: AsyncSession = Depends(get_db)) -> list[CleanerDTO]:
    """Return every housekeeping cleaner."""
    cleaners = await cleaner_service.list_cleaners(db)
    return [CleanerDTO.model_validate(c) for c in cleaners]


class CreateCleanerBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)


class UpdateCleanerBody(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)


@router.post(
    "/cleaners",
    response_model=CleanerDTO,
    status_code=status.HTTP_201_CREATED,
    summary="Add a cleaner",
)
async def create_cleaner(
    payload: CreateCleanerBody,
    db: AsyncSession = Depends(get_db),
) -> CleanerDTO:
    cleaner = Cleaner(full_name=payload.full_name.strip())
    db.add(cleaner)
    await db.commit()
    await db.refresh(cleaner)
    logger.info("cleaner_created", cleaner_id=str(cleaner.id), name=cleaner.full_name)
    return CleanerDTO.model_validate(cleaner)


@router.patch(
    "/cleaners/{cleaner_id}",
    response_model=CleanerDTO,
    summary="Rename a cleaner",
    responses={404: {"description": "Cleaner not found."}},
)
async def update_cleaner(
    cleaner_id: uuid.UUID,
    payload: UpdateCleanerBody,
    db: AsyncSession = Depends(get_db),
) -> CleanerDTO:
    cleaner = await cleaner_service.get_cleaner(db, cleaner_id)
    if cleaner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cleaner not found")
    if payload.full_name is not None:
        cleaner.full_name = payload.full_name.strip()
    await db.commit()
    await db.refresh(cleaner)
    return CleanerDTO.model_validate(cleaner)


@router.delete(
    "/cleaners/{cleaner_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a cleaner",
    responses={
        404: {"description": "Cleaner not found."},
        409: {"description": "Cleaner currently assigned to a room."},
    },
)
async def delete_cleaner(
    cleaner_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    cleaner = await cleaner_service.get_cleaner(db, cleaner_id)
    if cleaner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cleaner not found")
    if cleaner.current_room is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cleaner is currently assigned to a room — unassign first.",
        )
    await db.execute(sa_delete(Cleaner).where(Cleaner.id == cleaner_id))
    await db.commit()
    logger.info("cleaner_deleted", cleaner_id=str(cleaner_id))
    return None


@router.post(
    "/cleaners/{cleaner_id}/assign/{room_id}",
    response_model=AssignResponse,
    summary="Assign a cleaner to a room",
    responses={404: {"description": "Cleaner or room not found."}},
)
async def assign_cleaner(
    cleaner_id: uuid.UUID,
    room_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> AssignResponse:
    """Set a cleaner's current room assignment."""
    cleaner = await cleaner_service.get_cleaner(db, cleaner_id)
    if cleaner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cleaner not found")

    room = await room_service.get_room(db, room_id)
    if room is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Room not found")

    cleaner.current_room = room.id
    await db.commit()

    logger.info("cleaner_assigned", cleaner_id=str(cleaner_id), room_number=room.number)

    return AssignResponse(
        cleaner_id=cleaner_id,
        room_id=room_id,
        message=f"{cleaner.full_name} assigned to room {room.number}.",
    )
