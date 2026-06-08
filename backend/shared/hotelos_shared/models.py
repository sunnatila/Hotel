"""SQLAlchemy 2.0 ORM models for the HotelOS domain."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from .enums import (
    MaintPhotoKind,
    MaintStatus,
    OrderStatus,
    Proximity,
    RoomStatus,
    RoomType,
    ServiceStatus,
    ServiceType,
    StayStatus,
    Urgency,
    UserRole,
)


class Base(DeclarativeBase):
    """Declarative base for all HotelOS models."""


# ---------------------------------------------------------------------------
# Rooms
# ---------------------------------------------------------------------------
class Room(Base):
    __tablename__ = "rooms"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    number: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    floor: Mapped[int] = mapped_column(Integer)
    type: Mapped[RoomType] = mapped_column(SAEnum(RoomType, name="room_type"))
    status: Mapped[RoomStatus] = mapped_column(
        SAEnum(RoomStatus, name="room_status"),
        default=RoomStatus.AVAILABLE,
    )
    nightly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    proximity: Mapped[Proximity] = mapped_column(SAEnum(Proximity, name="proximity"))
    last_cleaned: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    stays: Mapped[list[Stay]] = relationship(back_populates="room")
    maintenance_requests: Mapped[list[MaintenanceRequest]] = relationship(
        back_populates="room"
    )
    cleaning_logs: Mapped[list[CleaningLog]] = relationship(back_populates="room")


# ---------------------------------------------------------------------------
# Guests & stays
# ---------------------------------------------------------------------------
class Guest(Base):
    __tablename__ = "guests"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(255))
    passport: Mapped[str] = mapped_column(String(64), index=True)
    phone: Mapped[str] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    stays: Mapped[list[Stay]] = relationship(back_populates="guest")


class Stay(Base):
    __tablename__ = "stays"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    guest_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("guests.id", ondelete="RESTRICT"), index=True
    )
    room_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rooms.id", ondelete="RESTRICT"), index=True
    )
    check_in_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    check_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[StayStatus] = mapped_column(
        SAEnum(StayStatus, name="stay_status"), default=StayStatus.RESERVED
    )
    notes: Mapped[str | None] = mapped_column(Text)

    guest: Mapped[Guest] = relationship(back_populates="stays")
    room: Mapped[Room] = relationship(back_populates="stays")
    orders: Mapped[list[Order]] = relationship(back_populates="stay")
    invoice: Mapped[Invoice | None] = relationship(back_populates="stay", uselist=False)


# ---------------------------------------------------------------------------
# Room service: menu & orders
# ---------------------------------------------------------------------------
class MenuItem(Base):
    __tablename__ = "menu_items"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(128), index=True)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    # Optional public URL for the dish photo. Showing real pictures to
    # guests on the tablet dramatically lifts add-to-cart rates.
    image_url: Mapped[str | None] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)
    available: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )

    order_items: Mapped[list[OrderItem]] = relationship(back_populates="menu_item")


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    stay_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stays.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[OrderStatus] = mapped_column(
        SAEnum(OrderStatus, name="order_status"), default=OrderStatus.PENDING
    )
    total: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), server_default=text("0")
    )
    # Guest-submitted rating after delivery. 1–5 stars; null until rated.
    rating: Mapped[int | None] = mapped_column(Integer)
    rating_comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    stay: Mapped[Stay] = relationship(back_populates="orders")
    items: Mapped[list[OrderItem]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    menu_item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menu_items.id", ondelete="RESTRICT"), index=True
    )
    quantity: Mapped[int] = mapped_column(Integer, default=1, server_default=text("1"))
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))

    order: Mapped[Order] = relationship(back_populates="items")
    menu_item: Mapped[MenuItem] = relationship(back_populates="order_items")


# ---------------------------------------------------------------------------
# Maintenance
# ---------------------------------------------------------------------------
class Technician(Base):
    __tablename__ = "technicians"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(255))
    speciality: Mapped[str] = mapped_column(String(128))
    busy: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false")
    )

    maintenance_requests: Mapped[list[MaintenanceRequest]] = relationship(
        back_populates="technician"
    )


class MaintenanceRequest(Base):
    __tablename__ = "maintenance_requests"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    room_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rooms.id", ondelete="CASCADE"), index=True
    )
    issue: Mapped[str] = mapped_column(Text)
    urgency: Mapped[Urgency] = mapped_column(
        SAEnum(Urgency, name="urgency"), default=Urgency.MEDIUM
    )
    status: Mapped[MaintStatus] = mapped_column(
        SAEnum(MaintStatus, name="maint_status"), default=MaintStatus.OPEN
    )
    assigned_to: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("technicians.id", ondelete="SET NULL"), index=True
    )
    reported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    notes: Mapped[str | None] = mapped_column(Text)

    room: Mapped[Room] = relationship(back_populates="maintenance_requests")
    technician: Mapped[Technician | None] = relationship(
        back_populates="maintenance_requests"
    )
    photos: Mapped[list[MaintenancePhoto]] = relationship(
        back_populates="request",
        cascade="all, delete-orphan",
        order_by="MaintenancePhoto.uploaded_at",
    )


class MaintenancePhoto(Base):
    """A `before` or `after` photo a technician attached to a request.

    The object itself lives in MinIO under `object_key`; we keep only the
    pointer + metadata in Postgres. URLs are minted as presigned GETs at
    read time so the bucket itself stays private.
    """

    __tablename__ = "maintenance_photos"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    request_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("maintenance_requests.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[MaintPhotoKind] = mapped_column(
        SAEnum(MaintPhotoKind, name="maint_photo_kind"), index=True
    )
    object_key: Mapped[str] = mapped_column(Text, unique=True)
    content_type: Mapped[str] = mapped_column(String(128))
    size_bytes: Mapped[int] = mapped_column(Integer)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )

    request: Mapped[MaintenanceRequest] = relationship(back_populates="photos")


# ---------------------------------------------------------------------------
# Housekeeping
# ---------------------------------------------------------------------------
class Cleaner(Base):
    __tablename__ = "cleaners"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(255))
    current_room: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rooms.id", ondelete="SET NULL"), index=True
    )

    cleaning_logs: Mapped[list[CleaningLog]] = relationship(back_populates="cleaner")
    room: Mapped[Room | None] = relationship()


class CleaningLog(Base):
    __tablename__ = "cleaning_logs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    room_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rooms.id", ondelete="CASCADE"), index=True
    )
    cleaner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("cleaners.id", ondelete="RESTRICT"), index=True
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    room: Mapped[Room] = relationship(back_populates="cleaning_logs")
    cleaner: Mapped[Cleaner] = relationship(back_populates="cleaning_logs")


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role"), default=UserRole.RECEPTIONIST
    )
    full_name: Mapped[str] = mapped_column(String(255))
    active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


# ---------------------------------------------------------------------------
# Billing
# ---------------------------------------------------------------------------
class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    stay_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stays.id", ondelete="CASCADE"), unique=True, index=True
    )
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), server_default=text("0")
    )
    tax: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), server_default=text("0")
    )
    total: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), server_default=text("0")
    )
    discount: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), server_default=text("0")
    )
    nights: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    stay: Mapped[Stay] = relationship(back_populates="invoice")


# ---------------------------------------------------------------------------
# Audit
# ---------------------------------------------------------------------------
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    event_name: Mapped[str] = mapped_column(String(128), index=True)
    actor: Mapped[str | None] = mapped_column(String(128))
    payload: Mapped[dict] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )


# ---------------------------------------------------------------------------
# System settings (admin) and API tokens
# ---------------------------------------------------------------------------
class SystemSetting(Base):
    """Single source of truth for tunable hotel-wide settings.

    `value` is a JSONB blob so callers can store anything from a Decimal-as-str
    to a structured config object. The Redis-cached `get_setting()` helper in
    `hotelos_shared.settings_cache` is the recommended read path.
    """

    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[dict] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )


class ApiToken(Base):
    """Long-lived API token issued from the Settings → Integrations tab."""

    __tablename__ = "api_tokens"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    # Stored as JSONB list (e.g. ["read","write"]).
    scopes: Mapped[list[str]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------------------------------------------------------------------------
# Service requests — guest-initiated, distinct from maintenance_requests
# (which are staff-initiated and have a priority queue).
# ---------------------------------------------------------------------------
class ServiceRequest(Base):
    __tablename__ = "service_requests"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    room_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    service_type: Mapped[ServiceType] = mapped_column(
        SAEnum(ServiceType, name="service_type", native_enum=False),
        nullable=False,
    )
    # Free-form per-type details: e.g. for taxi: {destination, pickup_at, passengers};
    # for wakeup: {scheduled_at}; for extras: {items: [...]}; for housekeeping: {message}.
    details: Mapped[dict] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    status: Mapped[ServiceStatus] = mapped_column(
        SAEnum(ServiceStatus, name="service_status", native_enum=False),
        nullable=False,
        default=ServiceStatus.PENDING,
        server_default=ServiceStatus.PENDING.value,
    )
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    fulfilled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
