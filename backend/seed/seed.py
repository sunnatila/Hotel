"""Idempotent demo-data seeder for HotelOS.

Usage (inside a container with `hotelos_shared` installed):

    python seed.py            # upsert — only adds what is missing
    python seed.py --reset    # wipe the data tables first, then insert

The seeder mirrors the BTEC test scenarios — rooms across two floors, two
checked-in guests, a few orders, technicians, cleaners and two open
maintenance requests.
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from hotelos_shared.config import settings
from hotelos_shared.db import to_async_url
from hotelos_shared.enums import (
    MaintStatus,
    OrderStatus,
    Proximity,
    RoomStatus,
    RoomType,
    StayStatus,
    Urgency,
)
from hotelos_shared.models import (
    CleaningLog,
    Cleaner,
    Guest,
    MaintenanceRequest,
    MenuItem,
    Order,
    OrderItem,
    Room,
    Stay,
    Technician,
)
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

# ---------------------------------------------------------------------------
# Seed data
# ---------------------------------------------------------------------------

# (number, floor, type, nightly_rate, proximity)
# Room 105 represents an "Accessible" room — RoomType has no ACCESSIBLE value,
# so it is stored as SINGLE; the accessibility is implicit in the layout.
ROOMS: list[tuple[int, int, RoomType, Decimal, Proximity]] = [
    (101, 1, RoomType.SINGLE, Decimal("80"), Proximity.NEAR_ELEVATOR),
    (102, 1, RoomType.DOUBLE, Decimal("120"), Proximity.NEAR_ELEVATOR),
    (103, 1, RoomType.DOUBLE, Decimal("120"), Proximity.NEAR_STAIRS),
    (104, 1, RoomType.SUITE, Decimal("200"), Proximity.NEAR_ELEVATOR),
    (105, 1, RoomType.SINGLE, Decimal("100"), Proximity.NEAR_STAIRS),
    (201, 2, RoomType.SINGLE, Decimal("85"), Proximity.NEAR_ELEVATOR),
    (202, 2, RoomType.DOUBLE, Decimal("125"), Proximity.NEAR_ELEVATOR),
    (203, 2, RoomType.DOUBLE, Decimal("125"), Proximity.NEAR_STAIRS),
    (204, 2, RoomType.DOUBLE, Decimal("125"), Proximity.NEAR_ELEVATOR),
    (205, 2, RoomType.SUITE, Decimal("210"), Proximity.NEAR_ELEVATOR),
]

# (full_name, passport, phone)
GUESTS: list[tuple[str, str, str]] = [
    ("Anvar Karimov", "AB1234567", "+998901234567"),
    ("Aziza Yusupova", "CD2345678", "+998901234568"),
]

# (name, category, price, description, image_url) — image and description
# show on the in-room tablet so guests can pick by sight.
MENU: list[tuple[str, str, Decimal, str, str]] = [
    (
        "Espresso",
        "Drinks",
        Decimal("4"),
        "Strong, single-origin pull. Best after dinner.",
        "https://images.unsplash.com/photo-1510707577719-ae7c14805e3a?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Cappuccino",
        "Drinks",
        Decimal("5"),
        "Double-shot espresso with steamed milk foam.",
        "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Latte",
        "Drinks",
        Decimal("5"),
        "Smooth espresso with velvety steamed milk.",
        "https://images.unsplash.com/photo-1561882468-9110e03e0f78?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Green Tea",
        "Drinks",
        Decimal("3"),
        "Loose-leaf sencha, served hot.",
        "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Mineral Water",
        "Drinks",
        Decimal("3"),
        "Still or sparkling, 500 ml bottle.",
        "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Fresh Orange Juice",
        "Drinks",
        Decimal("7"),
        "Squeezed to order from Valencian oranges.",
        "https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Club Sandwich",
        "Food",
        Decimal("12"),
        "Triple-decker chicken, bacon, lettuce, tomato.",
        "https://images.unsplash.com/photo-1567234669003-dce7a7a88821?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Caesar Salad",
        "Food",
        Decimal("14"),
        "Romaine, parmesan, anchovy dressing, croutons.",
        "https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Margherita Pizza",
        "Food",
        Decimal("16"),
        "Wood-fired, San Marzano tomato, buffalo mozzarella.",
        "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Pasta Carbonara",
        "Food",
        Decimal("18"),
        "Spaghetti, guanciale, egg yolk, pecorino.",
        "https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "French Fries",
        "Snacks",
        Decimal("6"),
        "Hand-cut Belgian-style, sea salt.",
        "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Chocolate Cake",
        "Snacks",
        Decimal("8"),
        "Dark Belgian chocolate, raspberry coulis.",
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "Fresh Fruit Plate",
        "Snacks",
        Decimal("10"),
        "Seasonal fruit selection — papaya, melon, berries.",
        "https://images.unsplash.com/photo-1490474418585-ba9bad8fd0ea?auto=format&fit=crop&w=600&q=70",
    ),
    (
        "House Wine",
        "Alcohol",
        Decimal("25"),
        "Glass of our chef-recommended red or white.",
        "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=600&q=70",
    ),
]

# (full_name, speciality)
TECHNICIANS: list[tuple[str, str]] = [
    ("Alisher Rashidov", "plumbing"),
    ("Bobur Hamidov", "electrical"),
    ("Daler Sobirov", "general"),
]

CLEANERS: list[str] = [
    "Madina Tursunova",
    "Nilufar Khusanova",
]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


async def _wipe(session: AsyncSession) -> None:
    """Delete in FK-safe order. Users / auth tables are NOT touched."""
    for model in (
        OrderItem,
        Order,
        MaintenanceRequest,
        CleaningLog,
        Stay,
        Guest,
        MenuItem,
        Technician,
        Cleaner,
        Room,
    ):
        await session.execute(delete(model))
    await session.commit()


async def _upsert_rooms(session: AsyncSession) -> dict[int, Room]:
    existing = {r.number: r for r in (await session.execute(select(Room))).scalars()}
    out: dict[int, Room] = {}
    for number, floor, room_type, rate, proximity in ROOMS:
        if number in existing:
            out[number] = existing[number]
            continue
        room = Room(
            number=number,
            floor=floor,
            type=room_type,
            status=RoomStatus.AVAILABLE,
            nightly_rate=rate,
            proximity=proximity,
        )
        session.add(room)
        out[number] = room
    await session.flush()
    return out


async def _upsert_guests(session: AsyncSession) -> dict[str, Guest]:
    existing = {g.passport: g for g in (await session.execute(select(Guest))).scalars()}
    out: dict[str, Guest] = {}
    for name, passport, phone in GUESTS:
        if passport in existing:
            out[passport] = existing[passport]
            continue
        guest = Guest(full_name=name, passport=passport, phone=phone)
        session.add(guest)
        out[passport] = guest
    await session.flush()
    return out


async def _upsert_menu(session: AsyncSession) -> dict[str, MenuItem]:
    existing = {m.name: m for m in (await session.execute(select(MenuItem))).scalars()}
    out: dict[str, MenuItem] = {}
    for name, category, price, description, image_url in MENU:
        if name in existing:
            # Keep existing row but refresh its image/description so a
            # second seed run upgrades old rows missing these fields.
            existing[name].description = description
            existing[name].image_url = image_url
            out[name] = existing[name]
            continue
        item = MenuItem(
            name=name,
            category=category,
            price=price,
            description=description,
            image_url=image_url,
            available=True,
        )
        session.add(item)
        out[name] = item
    await session.flush()
    return out


async def _upsert_technicians(
    session: AsyncSession,
) -> dict[str, Technician]:
    existing = {
        t.full_name: t for t in (await session.execute(select(Technician))).scalars()
    }
    out: dict[str, Technician] = {}
    for name, speciality in TECHNICIANS:
        if name in existing:
            out[name] = existing[name]
            continue
        tech = Technician(full_name=name, speciality=speciality, busy=False)
        session.add(tech)
        out[name] = tech
    await session.flush()
    return out


async def _upsert_cleaners(session: AsyncSession) -> None:
    existing = {c.full_name for c in (await session.execute(select(Cleaner))).scalars()}
    for name in CLEANERS:
        if name in existing:
            continue
        session.add(Cleaner(full_name=name))
    await session.flush()


async def _ensure_active_stay(
    session: AsyncSession,
    *,
    guest: Guest,
    room: Room,
    days_ago: float,
) -> Stay:
    existing = (
        (
            await session.execute(
                select(Stay).where(
                    Stay.guest_id == guest.id,
                    Stay.status == StayStatus.CHECKED_IN,
                )
            )
        )
        .scalars()
        .first()
    )
    if existing is not None:
        return existing
    stay = Stay(
        guest_id=guest.id,
        room_id=room.id,
        check_in_at=_utcnow() - timedelta(days=days_ago),
        status=StayStatus.CHECKED_IN,
    )
    session.add(stay)
    await session.flush()
    return stay


async def _seed_order(
    session: AsyncSession,
    *,
    stay: Stay,
    items: list[tuple[MenuItem, int]],
    status: OrderStatus,
) -> None:
    has_order = (
        (await session.execute(select(Order).where(Order.stay_id == stay.id)))
        .scalars()
        .first()
    )
    if has_order is not None:
        return
    total = sum((m.price * qty for m, qty in items), Decimal("0"))
    order = Order(stay_id=stay.id, status=status, total=total)
    session.add(order)
    await session.flush()
    for item, qty in items:
        session.add(
            OrderItem(
                order_id=order.id,
                menu_item_id=item.id,
                quantity=qty,
                unit_price=item.price,
            )
        )


async def _seed_maintenance(
    session: AsyncSession,
    *,
    room: Room,
    issue: str,
    urgency: Urgency,
    status: MaintStatus,
    minutes_ago: int,
    assigned_to: Technician | None = None,
) -> None:
    OPEN_STATES = (
        MaintStatus.QUEUED,
        MaintStatus.ASSIGNED,
        MaintStatus.IN_PROGRESS,
    )
    has_open = (
        (
            await session.execute(
                select(MaintenanceRequest).where(
                    MaintenanceRequest.room_id == room.id,
                    MaintenanceRequest.status.in_(OPEN_STATES),
                )
            )
        )
        .scalars()
        .first()
    )
    if has_open is not None:
        return
    request = MaintenanceRequest(
        room_id=room.id,
        issue=issue,
        urgency=urgency,
        status=status,
        assigned_to=assigned_to.id if assigned_to is not None else None,
        reported_at=_utcnow() - timedelta(minutes=minutes_ago),
    )
    session.add(request)
    if assigned_to is not None:
        assigned_to.busy = True


# ---------------------------------------------------------------------------
# Driver
# ---------------------------------------------------------------------------


async def seed(*, reset: bool) -> None:
    engine = create_async_engine(to_async_url(settings.DATABASE_URL))
    Session = async_sessionmaker(engine, expire_on_commit=False)

    async with Session() as session:
        if reset:
            print("[seed] wiping existing data…")
            await _wipe(session)

        rooms = await _upsert_rooms(session)
        guests = await _upsert_guests(session)
        menu = await _upsert_menu(session)
        techs = await _upsert_technicians(session)
        await _upsert_cleaners(session)

        # Two demo stays
        anvar_stay = await _ensure_active_stay(
            session, guest=guests["AB1234567"], room=rooms[102], days_ago=2
        )
        aziza_stay = await _ensure_active_stay(
            session, guest=guests["CD2345678"], room=rooms[201], days_ago=0
        )

        # Demo orders
        await _seed_order(
            session,
            stay=anvar_stay,
            items=[(menu["Espresso"], 2), (menu["Club Sandwich"], 1)],
            status=OrderStatus.PREPARING,
        )
        await _seed_order(
            session,
            stay=aziza_stay,
            items=[(menu["Pasta Carbonara"], 1), (menu["Mineral Water"], 1)],
            status=OrderStatus.RECEIVED,
        )

        # Demo maintenance requests
        await _seed_maintenance(
            session,
            room=rooms[105],
            issue="Lampa ishlamayapti",
            urgency=Urgency.MEDIUM,
            status=MaintStatus.QUEUED,
            minutes_ago=30,
        )
        await _seed_maintenance(
            session,
            room=rooms[203],
            issue="Sovuq suv kelmayapti",
            urgency=Urgency.HIGH,
            status=MaintStatus.ASSIGNED,
            minutes_ago=60,
            assigned_to=techs["Alisher Rashidov"],
        )

        # Room-status overrides for the demo state
        rooms[102].status = RoomStatus.OCCUPIED
        rooms[201].status = RoomStatus.OCCUPIED
        rooms[204].status = RoomStatus.DIRTY
        rooms[105].status = RoomStatus.MAINTENANCE

        await session.commit()

    await engine.dispose()
    print("[seed] done.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed HotelOS demo data.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Wipe data tables before inserting (users are preserved).",
    )
    args = parser.parse_args()
    asyncio.run(seed(reset=args.reset))


if __name__ == "__main__":
    main()
