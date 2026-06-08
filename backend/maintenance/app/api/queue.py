"""Queue endpoints: inspect the priority queue and assign the next request."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from sqlalchemy.ext.asyncio import AsyncSession

from app import state
from app.dependencies import (
    get_broker,
    require_maintenance_updater,
    require_maintenance_viewer,
)
from app.metrics import REQUESTS_ASSIGNED
from app.schemas import AssignResultDTO, MaintenanceRequestDTO
from app.services import request_service
from app.services.assignment import assign_next

logger = get_logger("maintenance.queue")

router = APIRouter(prefix="/api/maintenance", tags=["Queue"])


@router.get(
    "/queue",
    response_model=list[MaintenanceRequestDTO],
    summary="Show the maintenance queue in priority order",
    dependencies=[Depends(require_maintenance_viewer)],
)
async def get_queue(db: AsyncSession = Depends(get_db)) -> list[MaintenanceRequestDTO]:
    """Return a snapshot of the priority queue, most urgent first."""
    ordered_ids = state.queue.snapshot()
    if not ordered_ids:
        return []
    rows = await request_service.get_requests_by_ids(db, ordered_ids)
    by_id = {row.id: row for row in rows}
    return [
        MaintenanceRequestDTO.model_validate(by_id[request_id])
        for request_id in ordered_ids
        if request_id in by_id
    ]


@router.post(
    "/assign",
    response_model=AssignResultDTO,
    summary="Assign the next request to a free technician",
    dependencies=[Depends(require_maintenance_updater)],
)
async def assign(
    request: Request, db: AsyncSession = Depends(get_db)
) -> AssignResultDTO:
    """Try to assign the highest-priority request to the next free technician."""
    broker = get_broker(request)
    result = await assign_next(db, broker=broker, queue=state.queue)

    if result.reason == "assigned":
        REQUESTS_ASSIGNED.inc()
        logger.info("request_assigned", request_id=str(result.request.id))
        return AssignResultDTO(
            assigned=True,
            message="Request assigned to a technician.",
            request=MaintenanceRequestDTO.model_validate(result.request),
        )
    if result.reason == "no_free_technicians":
        return AssignResultDTO(assigned=False, message="no free technicians")
    return AssignResultDTO(assigned=False, message="no queued requests")
