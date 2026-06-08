"""System settings CRUD — used by Settings → Sozlamalar tab."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from hotelos_shared.auth import require_role
from hotelos_shared.db import AsyncSessionLocal, get_db
from hotelos_shared.enums import UserRole
from hotelos_shared.logging import get_logger
from hotelos_shared.models import Base, SystemSetting, User
from hotelos_shared.settings_cache import invalidate_setting
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("auth.settings")

router = APIRouter(prefix="/api/admin/settings", tags=["System settings"])

require_admin = require_role(UserRole.ADMIN)
require_admin_or_manager = require_role(UserRole.ADMIN, UserRole.MANAGER)


class SettingDTO(BaseModel):
    key: str
    value: Any


class UpdateBody(BaseModel):
    value: Any


@router.get("", response_model=dict[str, Any])
async def list_settings(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin_or_manager),
) -> dict[str, Any]:
    """All settings as a flat key/value map."""
    rows = (await db.execute(select(SystemSetting))).scalars().all()
    return {row.key: row.value for row in rows}


@router.get("/{key}", response_model=SettingDTO)
async def get_one(
    key: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(require_admin_or_manager),
) -> SettingDTO:
    row = await db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Setting not found")
    return SettingDTO(key=row.key, value=row.value)


@router.patch("/{key}", response_model=SettingDTO)
async def update_one(
    key: str,
    payload: UpdateBody,
    db: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
) -> SettingDTO:
    row = await db.scalar(select(SystemSetting).where(SystemSetting.key == key))
    if row is None:
        # Create on first write — keeps the API forgiving for new keys.
        row = SystemSetting(key=key, value=payload.value, updated_by=actor.id)
        db.add(row)
    else:
        row.value = payload.value
        row.updated_by = actor.id
    await db.commit()
    await invalidate_setting(key)
    return SettingDTO(key=row.key, value=row.value)


# ---------------------------------------------------------------------------
# Manual backup (System tab → "Backup now")
# ---------------------------------------------------------------------------


def _sql_literal(value: Any) -> str:
    """Render a Python value as a PostgreSQL literal suitable for INSERT.

    Keeps things pragmatic — we use this for our own data, not arbitrary
    third-party SQL. UUIDs, datetimes, JSON values all serialize through
    ``str(...)``/``json.dumps(...)`` which Postgres accepts back.
    """
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (datetime,)):
        return "'" + value.isoformat() + "'"
    if isinstance(value, (dict, list)):
        return "'" + json.dumps(value, default=str).replace("'", "''") + "'"
    # Anything else — UUID, Decimal, str — render via str().
    return "'" + str(value).replace("'", "''") + "'"


@router.post(
    "/backup-now",
    summary="Stream a fresh portable SQL dump of every app table",
    dependencies=[Depends(require_admin)],
)
async def backup_now(db: AsyncSession = Depends(get_db)) -> StreamingResponse:
    """Generate a plain-SQL backup of every SQLAlchemy-managed table.

    We emit a *restore script*: TRUNCATE each table, then re-INSERT all
    rows in dependency order. This is portable across Postgres versions
    (no ``pg_dump`` server-version coupling) and importable with::

        psql $DATABASE_URL -f hotelos-backup-YYYYMMDD-HHMMSS.sql

    Foreign-key ordering is derived from SQLAlchemy metadata
    (``sorted_tables`` returns parents first), so we TRUNCATE in reverse.
    """

    async def stream():
        sorted_tables = list(Base.metadata.sorted_tables)
        stamp = datetime.now(UTC).isoformat(timespec="seconds")

        yield (
            f"-- HotelOS backup generated at {stamp}\n"
            f"-- Tables: {len(sorted_tables)}\n"
            "BEGIN;\n"
            "SET session_replication_role = 'replica';\n"
        ).encode()

        # Wipe in reverse-FK order (children first) so we don't trip
        # RESTRICT constraints between TRUNCATE batches.
        for tbl in reversed(sorted_tables):
            yield f"TRUNCATE TABLE {tbl.name} RESTART IDENTITY CASCADE;\n".encode()
        yield b"\n"

        # New session per table — keeps memory low even for thousands of rows.
        for tbl in sorted_tables:
            cols = list(tbl.columns)
            col_list = ", ".join(c.name for c in cols)

            yield f"-- {tbl.name}\n".encode()
            async with AsyncSessionLocal() as session:
                result = await session.execute(select(*cols))
                rows = result.all()
            if not rows:
                continue
            for row in rows:
                literals = ", ".join(_sql_literal(v) for v in row)
                yield f"INSERT INTO {tbl.name} ({col_list}) VALUES ({literals});\n".encode()
            yield b"\n"

        yield (b"SET session_replication_role = 'origin';\nCOMMIT;\n")

    # Persist the timestamp so the UI can show "Last backup".
    now_iso = datetime.now(UTC).isoformat(timespec="seconds")
    row = await db.scalar(
        select(SystemSetting).where(SystemSetting.key == "backup.last_run_at")
    )
    if row is None:
        db.add(SystemSetting(key="backup.last_run_at", value=now_iso))
    else:
        row.value = now_iso
    await db.commit()
    await invalidate_setting("backup.last_run_at")
    logger.info("backup_triggered", at=now_iso)

    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    filename = f"hotelos-backup-{stamp}.sql"
    return StreamingResponse(
        stream(),
        media_type="application/sql",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
