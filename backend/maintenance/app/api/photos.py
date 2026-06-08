"""Photo endpoints: upload + list + delete `before`/`after` photos.

The technician's tablet posts the file as multipart/form-data; the bytes
land in MinIO and only the pointer + size live in Postgres. On listing
we mint a fresh presigned GET URL each time so the bucket can stay
private.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from hotelos_shared.auth import get_current_user
from hotelos_shared.db import get_db
from hotelos_shared.enums import MaintPhotoKind
from hotelos_shared.logging import get_logger
from hotelos_shared.models import MaintenanceRequest, User
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.dependencies import require_maintenance_updater, require_maintenance_viewer
from app.schemas import MaintenancePhotoDTO
from app.services import photo_service, storage

logger = get_logger("maintenance.photos")

router = APIRouter(prefix="/api/maintenance/requests", tags=["Photos"])

_ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
}


def _to_dto(photo) -> MaintenancePhotoDTO:
    return MaintenancePhotoDTO(
        id=photo.id,
        request_id=photo.request_id,
        kind=photo.kind,
        content_type=photo.content_type,
        size_bytes=photo.size_bytes,
        uploaded_at=photo.uploaded_at,
        uploaded_by=photo.uploaded_by,
        url=storage.presigned_url(photo.object_key),
    )


@router.get(
    "/{request_id}/photos",
    response_model=list[MaintenancePhotoDTO],
    summary="List before/after photos for a request",
    dependencies=[Depends(require_maintenance_viewer)],
    responses={404: {"description": "Request not found."}},
)
async def list_request_photos(
    request_id: uuid.UUID,
    kind: MaintPhotoKind | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[MaintenancePhotoDTO]:
    """Return all photos for the request, with fresh presigned URLs."""
    if await db.get(MaintenanceRequest, request_id) is None:
        raise HTTPException(404, "Maintenance request not found")
    photos = await photo_service.list_photos(db, request_id=request_id, kind=kind)
    return [_to_dto(p) for p in photos]


@router.post(
    "/{request_id}/photos",
    response_model=list[MaintenancePhotoDTO],
    status_code=201,
    summary="Upload before/after photos for a request",
    responses={
        400: {"description": "No files, oversized file, or unsupported content-type."},
        404: {"description": "Request not found."},
    },
)
async def upload_request_photos(
    request_id: uuid.UUID,
    kind: MaintPhotoKind = Form(...),
    files: list[UploadFile] = File(...),
    user: User = Depends(require_maintenance_updater),
    db: AsyncSession = Depends(get_db),
) -> list[MaintenancePhotoDTO]:
    """Attach one or more photos to the request. Multiple uploads are allowed."""
    if not files:
        raise HTTPException(400, "At least one file is required")

    request = await db.get(MaintenanceRequest, request_id)
    if request is None:
        raise HTTPException(404, "Maintenance request not found")

    created = []
    for upload in files:
        content_type = (upload.content_type or "").lower()
        if content_type not in _ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                400, f"Unsupported content-type: {upload.content_type!r}"
            )
        data = await upload.read()
        if not data:
            raise HTTPException(400, "Empty file")
        if len(data) > settings.MAINT_PHOTO_MAX_BYTES:
            raise HTTPException(
                400,
                f"File exceeds {settings.MAINT_PHOTO_MAX_BYTES} bytes",
            )

        object_key = storage.build_object_key(
            request_id, kind.value, upload.filename or "photo"
        )
        storage.upload_bytes(
            object_key=object_key, data=data, content_type=content_type
        )

        photo = await photo_service.create_photo(
            db,
            request_id=request_id,
            kind=kind,
            object_key=object_key,
            content_type=content_type,
            size_bytes=len(data),
            uploaded_by=user.id,
        )
        created.append(photo)

    await db.commit()
    logger.info(
        "maintenance_photos_uploaded",
        request_id=str(request_id),
        kind=kind.value,
        count=len(created),
        user_id=str(user.id),
    )
    return [_to_dto(p) for p in created]


@router.delete(
    "/{request_id}/photos/{photo_id}",
    status_code=204,
    summary="Delete a photo",
    dependencies=[Depends(require_maintenance_updater)],
    responses={404: {"description": "Photo not found."}},
)
async def delete_request_photo(
    request_id: uuid.UUID,
    photo_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
) -> None:
    photo = await photo_service.get_photo(db, photo_id)
    if photo is None or photo.request_id != request_id:
        raise HTTPException(404, "Photo not found")

    object_key = photo.object_key
    await photo_service.delete_photo(db, photo)
    await db.commit()

    # Best-effort: blob removal after the row commits. If the bucket is
    # already gone (dev reset) we still want the DB delete to stick.
    try:
        storage.delete_object(object_key)
    except Exception as exc:  # noqa: BLE001 — bucket-side issues shouldn't 500
        logger.warning(
            "maintenance_photo_blob_delete_failed",
            object_key=object_key,
            error=str(exc),
        )
