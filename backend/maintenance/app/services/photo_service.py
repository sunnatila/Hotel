"""DB persistence and listing for maintenance before/after photos."""

from __future__ import annotations

import uuid

from hotelos_shared.enums import MaintPhotoKind
from hotelos_shared.models import MaintenancePhoto
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def list_photos(
    db: AsyncSession,
    *,
    request_id: uuid.UUID,
    kind: MaintPhotoKind | None = None,
) -> list[MaintenancePhoto]:
    stmt = select(MaintenancePhoto).where(MaintenancePhoto.request_id == request_id)
    if kind is not None:
        stmt = stmt.where(MaintenancePhoto.kind == kind)
    stmt = stmt.order_by(MaintenancePhoto.uploaded_at.asc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def count_photos(
    db: AsyncSession, *, request_id: uuid.UUID, kind: MaintPhotoKind
) -> int:
    from sqlalchemy import func

    stmt = select(func.count(MaintenancePhoto.id)).where(
        MaintenancePhoto.request_id == request_id,
        MaintenancePhoto.kind == kind,
    )
    return int((await db.execute(stmt)).scalar_one())


async def create_photo(
    db: AsyncSession,
    *,
    request_id: uuid.UUID,
    kind: MaintPhotoKind,
    object_key: str,
    content_type: str,
    size_bytes: int,
    uploaded_by: uuid.UUID | None,
) -> MaintenancePhoto:
    photo = MaintenancePhoto(
        request_id=request_id,
        kind=kind,
        object_key=object_key,
        content_type=content_type,
        size_bytes=size_bytes,
        uploaded_by=uploaded_by,
    )
    db.add(photo)
    await db.flush()
    return photo


async def get_photo(db: AsyncSession, photo_id: uuid.UUID) -> MaintenancePhoto | None:
    return await db.get(MaintenancePhoto, photo_id)


async def delete_photo(db: AsyncSession, photo: MaintenancePhoto) -> None:
    await db.delete(photo)
    await db.flush()
