"""Menu endpoints: guest-visible listing + admin CRUD."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from hotelos_shared.db import get_db
from hotelos_shared.logging import get_logger
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import require_admin
from app.schemas import CreateMenuItemRequest, MenuItemDTO, UpdateMenuItemRequest
from app.services import menu_service

logger = get_logger("room-service.menu")

router = APIRouter(prefix="/api/room-service", tags=["Menu"])


@router.get(
    "/menu",
    response_model=list[MenuItemDTO],
    summary="List available menu items",
)
async def list_menu(db: AsyncSession = Depends(get_db)) -> list[MenuItemDTO]:
    """Return every menu item that is currently available to order."""
    items = await menu_service.list_available_menu(db)
    return [MenuItemDTO.model_validate(item) for item in items]


@router.get(
    "/menu/admin",
    response_model=list[MenuItemDTO],
    summary="List every menu item (admin)",
    dependencies=[Depends(require_admin)],
)
async def list_menu_admin(db: AsyncSession = Depends(get_db)) -> list[MenuItemDTO]:
    """Return every menu item including ``available=False`` ones.

    Powers the Settings → Menu tab where managers need to see hidden
    items to re-enable or fully delete them.
    """
    items = await menu_service.list_all_menu(db)
    return [MenuItemDTO.model_validate(item) for item in items]


@router.post(
    "/menu",
    response_model=MenuItemDTO,
    status_code=201,
    summary="Add a menu item (admin)",
    dependencies=[Depends(require_admin)],
)
async def add_menu_item(
    payload: CreateMenuItemRequest, db: AsyncSession = Depends(get_db)
) -> MenuItemDTO:
    """Create a new menu item. Restricted to admins."""
    item = await menu_service.create_menu_item(
        db,
        name=payload.name,
        category=payload.category,
        price=payload.price,
        available=payload.available,
        image_url=payload.image_url,
        description=payload.description,
    )
    await db.commit()
    logger.info("menu_item_created", name=item.name, category=item.category)
    return MenuItemDTO.model_validate(item)


@router.patch(
    "/menu/{item_id}",
    response_model=MenuItemDTO,
    summary="Edit a menu item (admin)",
    dependencies=[Depends(require_admin)],
)
async def update_menu_item(
    item_id: uuid.UUID,
    payload: UpdateMenuItemRequest,
    db: AsyncSession = Depends(get_db),
) -> MenuItemDTO:
    """Partial-update a menu item. Pass only the fields you want to
    change. Restricted to admins."""
    item = await menu_service.get_menu_item(db, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")

    # The schema uses ``None`` as "unset" for every field, so we look at
    # ``model_fields_set`` to tell "clear to NULL" apart from "omit".
    fields_set = payload.model_fields_set
    updated = await menu_service.update_menu_item(
        db,
        item,
        name=payload.name,
        category=payload.category,
        price=payload.price,
        available=payload.available,
        image_url=payload.image_url,
        description=payload.description,
        image_url_set="image_url" in fields_set,
        description_set="description" in fields_set,
    )
    await db.commit()
    logger.info("menu_item_updated", id=str(item_id), fields=list(fields_set))
    return MenuItemDTO.model_validate(updated)


@router.delete(
    "/menu/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a menu item (admin)",
    dependencies=[Depends(require_admin)],
    responses={
        409: {
            "description": "Item is referenced by existing orders — disable instead.",
            "content": {
                "application/json": {
                    "example": {
                        "detail": (
                            "This item appears on existing orders; "
                            "mark it unavailable instead."
                        )
                    }
                }
            },
        }
    },
)
async def delete_menu_item(
    item_id: uuid.UUID, db: AsyncSession = Depends(get_db)
) -> None:
    """Hard-delete a menu item. Returns 409 if the item is referenced
    by any historical order — the admin should toggle ``available``
    off instead so the order history stays intact."""
    item = await menu_service.get_menu_item(db, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")
    try:
        await menu_service.delete_menu_item(db, item)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This item appears on existing orders; mark it unavailable instead.",
        ) from None
    logger.info("menu_item_deleted", id=str(item_id), name=item.name)
