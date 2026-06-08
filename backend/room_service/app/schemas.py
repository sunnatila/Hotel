"""Pydantic request/response schemas for the room service API."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from hotelos_shared.enums import OrderStatus
from pydantic import BaseModel, ConfigDict, Field


class MenuItemDTO(BaseModel):
    """A food / beverage item on the room-service menu."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "a1b2c3d4-0000-0000-0000-000000000001",
                "name": "Club Sandwich",
                "category": "Mains",
                "price": "18.50",
                "available": True,
            }
        },
    )

    id: uuid.UUID
    name: str
    category: str
    price: Decimal
    available: bool
    image_url: str | None = None
    description: str | None = None


class OrderItemDTO(BaseModel):
    """A single line on an order."""

    id: uuid.UUID
    menu_item_id: uuid.UUID
    menu_item_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderDTO(BaseModel):
    """A room-service order with its line items."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": "0d0e0f00-0000-0000-0000-000000000009",
                "stay_id": "11112222-3333-4444-5555-666677778888",
                "status": "received",
                "total": "55.50",
                "created_at": "2026-05-22T14:05:00Z",
                "updated_at": "2026-05-22T14:05:00Z",
                "items": [
                    {
                        "id": "0d0e0f00-0000-0000-0000-00000000000a",
                        "menu_item_id": "a1b2c3d4-0000-0000-0000-000000000001",
                        "menu_item_name": "Club Sandwich",
                        "quantity": 3,
                        "unit_price": "18.50",
                        "line_total": "55.50",
                    }
                ],
            }
        }
    )

    id: uuid.UUID
    stay_id: uuid.UUID
    status: OrderStatus
    total: Decimal
    rating: int | None = None
    rating_comment: str | None = None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemDTO] = Field(default_factory=list)


class RateOrderRequest(BaseModel):
    """Guest rating submitted from the tablet after delivery."""

    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


# --- Requests --------------------------------------------------------------


class OrderLineInput(BaseModel):
    """One requested line of an order."""

    menu_item_id: uuid.UUID
    quantity: int = Field(gt=0, description="Number of units, must be positive")


class CreateOrderRequest(BaseModel):
    """Body for creating a new order."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "stay_id": "11112222-3333-4444-5555-666677778888",
                "items": [
                    {
                        "menu_item_id": "a1b2c3d4-0000-0000-0000-000000000001",
                        "quantity": 3,
                    }
                ],
            }
        }
    )

    stay_id: uuid.UUID
    items: list[OrderLineInput] = Field(min_length=1)


class UpdateStatusRequest(BaseModel):
    """Body for changing an order's status."""

    model_config = ConfigDict(json_schema_extra={"example": {"status": "preparing"}})

    status: OrderStatus


class CreateMenuItemRequest(BaseModel):
    """Body for adding a new menu item (admin only)."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Fresh Orange Juice",
                "category": "Beverages",
                "price": "9.00",
                "available": True,
                "image_url": "https://example.com/oj.jpg",
                "description": "Cold-pressed, served chilled.",
            }
        }
    )

    name: str = Field(min_length=1, max_length=255)
    category: str = Field(min_length=1, max_length=128)
    price: Decimal = Field(gt=0)
    available: bool = True
    image_url: str | None = Field(default=None, max_length=2048)
    description: str | None = Field(default=None, max_length=1000)


class UpdateMenuItemRequest(BaseModel):
    """Body for partial-updating a menu item (admin only). All fields optional."""

    model_config = ConfigDict(
        json_schema_extra={"example": {"price": "10.50", "available": False}}
    )

    name: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, min_length=1, max_length=128)
    price: Decimal | None = Field(default=None, gt=0)
    available: bool | None = None
    image_url: str | None = Field(default=None, max_length=2048)
    description: str | None = Field(default=None, max_length=1000)
