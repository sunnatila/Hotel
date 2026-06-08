"""Technician endpoints — list, create, edit, delete."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Technician
from pydantic import BaseModel, Field
from sqlalchemy import delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import require_maintenance_viewer
from app.schemas import TechnicianDTO
from app.services import technician_service

logger = get_logger("maintenance.technicians")

router = APIRouter(prefix="/api/maintenance", tags=["Technicians"])

# Restrict to the four specialities seed uses; saves a free-text mess.
Speciality = Literal["plumbing", "electrical", "hvac", "general"]


class CreateTechnicianBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    speciality: Speciality = "general"


class UpdateTechnicianBody(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    speciality: Speciality | None = None
    busy: bool | None = None


@router.get(
    "/technicians",
    response_model=list[TechnicianDTO],
    summary="List technicians with their busy status",
    dependencies=[Depends(require_maintenance_viewer)],
)
async def list_technicians(
    db: AsyncSession = Depends(get_db),
) -> list[TechnicianDTO]:
    """Return every technician and whether they are currently busy."""
    technicians = await technician_service.list_technicians(db)
    return [TechnicianDTO.model_validate(tech) for tech in technicians]


@router.post(
    "/technicians",
    response_model=TechnicianDTO,
    status_code=status.HTTP_201_CREATED,
    summary="Add a technician",
    dependencies=[Depends(require_maintenance_viewer)],
)
async def create_technician(
    payload: CreateTechnicianBody,
    db: AsyncSession = Depends(get_db),
) -> TechnicianDTO:
    tech = Technician(
        full_name=payload.full_name.strip(),
        speciality=payload.speciality,
    )
    db.add(tech)
    await db.commit()
    await db.refresh(tech)
    logger.info("technician_created", technician_id=str(tech.id), name=tech.full_name)
    return TechnicianDTO.model_validate(tech)


@router.patch(
    "/technicians/{technician_id}",
    response_model=TechnicianDTO,
    summary="Edit a technician",
    dependencies=[Depends(require_maintenance_viewer)],
    responses={404: {"description": "Technician not found."}},
)
async def update_technician(
    technician_id: uuid.UUID,
    payload: UpdateTechnicianBody,
    db: AsyncSession = Depends(get_db),
) -> TechnicianDTO:
    tech = await technician_service.get_technician(db, technician_id)
    if tech is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Technician not found")
    if payload.full_name is not None:
        tech.full_name = payload.full_name.strip()
    if payload.speciality is not None:
        tech.speciality = payload.speciality
    if payload.busy is not None:
        tech.busy = payload.busy
    await db.commit()
    await db.refresh(tech)
    return TechnicianDTO.model_validate(tech)


@router.delete(
    "/technicians/{technician_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a technician",
    dependencies=[Depends(require_maintenance_viewer)],
    responses={
        404: {"description": "Technician not found."},
        409: {"description": "Technician is busy on an active request."},
    },
)
async def delete_technician(
    technician_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    tech = await technician_service.get_technician(db, technician_id)
    if tech is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Technician not found")
    if tech.busy:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Technician is busy on a request — re-assign or resolve it first.",
        )
    await db.execute(sa_delete(Technician).where(Technician.id == technician_id))
    await db.commit()
    logger.info("technician_deleted", technician_id=str(technician_id))
    return None
