"""Database queries for menu items."""

from __future__ import annotations

import uuid
from decimal import Decimal

from hotelos_shared.models import MenuItem
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def list_available_menu(db: AsyncSession) -> list[MenuItem]:
    """Return every menu item that is currently available, by category/name."""
    result = await db.execute(
        select(MenuItem)
        .where(MenuItem.available.is_(True))
        .order_by(MenuItem.category, MenuItem.name)
    )
    return list(result.scalars().all())


async def list_all_menu(db: AsyncSession) -> list[MenuItem]:
    """Return every menu item (including unavailable) — for the admin tab."""
    result = await db.execute(
        select(MenuItem).order_by(MenuItem.category, MenuItem.name)
    )
    return list(result.scalars().all())


async def get_menu_item(db: AsyncSession, item_id: uuid.UUID) -> MenuItem | None:
    """Return a single menu item by id, or None."""
    return await db.get(MenuItem, item_id)


async def create_menu_item(
    db: AsyncSession,
    *,
    name: str,
    category: str,
    price: Decimal,
    available: bool = True,
    image_url: str | None = None,
    description: str | None = None,
) -> MenuItem:
    """Create, flush and return a new menu item."""
    item = MenuItem(
        name=name,
        category=category,
        price=price,
        available=available,
        image_url=image_url,
        description=description,
    )
    db.add(item)
    await db.flush()
    return item


async def update_menu_item(
    db: AsyncSession,
    item: MenuItem,
    *,
    name: str | None = None,
    category: str | None = None,
    price: Decimal | None = None,
    available: bool | None = None,
    image_url: str | None = None,
    description: str | None = None,
    image_url_set: bool = False,
    description_set: bool = False,
) -> MenuItem:
    """Patch the given menu item. None means *don't touch* unless
    the matching ``_set`` flag is True (so callers can explicitly clear
    image_url or description by passing None)."""
    if name is not None:
        item.name = name
    if category is not None:
        item.category = category
    if price is not None:
        item.price = price
    if available is not None:
        item.available = available
    if image_url_set:
        item.image_url = image_url
    if description_set:
        item.description = description
    await db.flush()
    return item


async def delete_menu_item(db: AsyncSession, item: MenuItem) -> None:
    """Hard-delete a menu item. Caller must handle ``IntegrityError`` —
    items referenced by existing order_items will fail the FK check
    and should fall back to ``available=False``.
    """
    await db.delete(item)
    await db.flush()
