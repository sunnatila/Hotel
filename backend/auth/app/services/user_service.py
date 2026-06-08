"""Database queries and mutations for users."""

from __future__ import annotations

import uuid

from hotelos_shared.enums import UserRole
from hotelos_shared.models import User
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def get_user_by_username(db: AsyncSession, username: str) -> User | None:
    """Return a user by username, or None."""
    result = await db.execute(select(User).where(User.username == username))
    return result.scalars().first()


async def get_user(db: AsyncSession, user_id: uuid.UUID) -> User | None:
    """Return a user by id, or None."""
    return await db.get(User, user_id)


async def list_users(db: AsyncSession) -> list[User]:
    """Return all users, ordered by username."""
    result = await db.execute(select(User).order_by(User.username))
    return list(result.scalars().all())


async def create_user(
    db: AsyncSession,
    *,
    username: str,
    password_hash: str,
    full_name: str,
    role: UserRole,
) -> User:
    """Create, flush and return a new user."""
    user = User(
        username=username,
        password_hash=password_hash,
        full_name=full_name,
        role=role,
        active=True,
    )
    db.add(user)
    await db.flush()
    return user
