"""Idempotent seeding of the default development user accounts."""

from __future__ import annotations

from hotelos_shared.auth import hash_password
from hotelos_shared.enums import UserRole
from hotelos_shared.logging import get_logger
from hotelos_shared.models import User
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("auth.seed")

# (username, password, role, full_name) — DEVELOPMENT credentials only.
DEFAULT_USERS: list[tuple[str, str, UserRole, str]] = [
    ("admin", "admin123", UserRole.ADMIN, "Administrator"),
    ("receptionist", "pass123", UserRole.RECEPTIONIST, "Front Desk"),
    ("cleaner", "pass123", UserRole.HOUSEKEEPING, "Housekeeper"),
    ("kitchen", "pass123", UserRole.KITCHEN, "Kitchen Staff"),
    ("technician", "pass123", UserRole.MAINTENANCE, "Maintenance Technician"),
    ("manager", "pass123", UserRole.MANAGER, "Manager"),
]


async def seed_users(db: AsyncSession) -> int:
    """Create any missing default users. Returns the number created.

    Idempotent: a user is only created when its username does not exist, so
    this is safe to run on every startup.
    """
    created = 0
    for username, password, role, full_name in DEFAULT_USERS:
        result = await db.execute(select(User).where(User.username == username))
        if result.scalars().first() is not None:
            continue
        db.add(
            User(
                username=username,
                password_hash=hash_password(password),
                role=role,
                full_name=full_name,
                active=True,
            )
        )
        created += 1
    if created:
        await db.commit()
    logger.info("seed_users_done", created=created)
    return created
