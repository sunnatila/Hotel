"""User-management endpoints (admin / manager only)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.auth import hash_password, require_role
from hotelos_shared.db import get_db
from hotelos_shared.enums import UserRole
from hotelos_shared.logging import get_logger
from hotelos_shared.models import User
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas import CreateUserRequest, UpdateUserRequest, UserDTO
from app.services import user_service

logger = get_logger("auth.users")

router = APIRouter(prefix="/api/auth", tags=["Users"])

# Role guards.
require_admin = require_role(UserRole.ADMIN)
require_admin_or_manager = require_role(UserRole.ADMIN, UserRole.MANAGER)


@router.post(
    "/users",
    response_model=UserDTO,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user (admin only)",
    dependencies=[Depends(require_admin)],
    responses={409: {"description": "Username already taken."}},
)
async def create_user(
    payload: CreateUserRequest, db: AsyncSession = Depends(get_db)
) -> UserDTO:
    """Create a new user account."""
    existing = await user_service.get_user_by_username(db, payload.username)
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Username already taken")

    user = await user_service.create_user(
        db,
        username=payload.username,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role,
    )
    await db.commit()
    logger.info("user_created", username=user.username, role=user.role.value)
    return UserDTO.model_validate(user)


@router.get(
    "/users",
    response_model=list[UserDTO],
    summary="List all users (admin / manager)",
    dependencies=[Depends(require_admin_or_manager)],
)
async def list_users(db: AsyncSession = Depends(get_db)) -> list[UserDTO]:
    """Return every user account."""
    users = await user_service.list_users(db)
    return [UserDTO.model_validate(user) for user in users]


@router.patch(
    "/users/{user_id}",
    response_model=UserDTO,
    summary="Update a user (admin only)",
    dependencies=[Depends(require_admin)],
    responses={404: {"description": "User not found."}},
)
async def update_user(
    user_id: uuid.UUID,
    payload: UpdateUserRequest,
    db: AsyncSession = Depends(get_db),
) -> UserDTO:
    """Update a user's name, role, active flag and/or password."""
    user = await user_service.get_user(db, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")

    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.role is not None:
        user.role = payload.role
    if payload.active is not None:
        user.active = payload.active
    if payload.password is not None:
        user.password_hash = hash_password(payload.password)

    await db.commit()
    logger.info("user_updated", user_id=str(user_id))
    return UserDTO.model_validate(user)


@router.delete(
    "/users/{user_id}",
    summary="Deactivate or permanently delete a user (admin only)",
    dependencies=[Depends(require_admin)],
    responses={
        404: {"description": "User not found."},
        409: {"description": "Cannot delete the last admin / cannot delete yourself."},
    },
)
async def delete_user(
    user_id: uuid.UUID,
    hard: bool = False,
    actor: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Soft-delete (sets ``active = false``) by default. Pass
    ``?hard=true`` to permanently drop the row.

    Guards:
      * an admin cannot delete their own account;
      * deleting the last active admin is blocked so the system can't
        get locked out.
    """
    user = await user_service.get_user(db, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.id == actor.id:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You cannot delete your own account.",
        )

    # Don't allow removing the last admin in the system.
    if user.role == UserRole.ADMIN:
        from sqlalchemy import func as _func
        from sqlalchemy import select as _select

        active_admins = (
            await db.execute(
                _select(_func.count())
                .select_from(User)
                .where(User.role == UserRole.ADMIN, User.active.is_(True))
            )
        ).scalar_one()
        # On soft delete we'll set this user inactive → would the count drop to 0?
        # On hard delete the user row goes away entirely → same check.
        if active_admins <= 1 and user.active:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Cannot remove the last admin — promote another user first.",
            )

    if hard:
        await db.delete(user)
        await db.commit()
        logger.info("user_deleted", user_id=str(user_id))
        return {"deleted": True, "hard": True}

    user.active = False
    await db.commit()
    logger.info("user_deactivated", user_id=str(user_id))
    return {"deleted": True, "hard": False, "id": str(user_id)}
