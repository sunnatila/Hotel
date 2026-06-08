"""HotelOS end-to-end scenario tests.

Each scenario hits the live HTTP API. Tests use unique passports / issue
texts so they are order-independent, and clean up the state they create
in a `try/finally` block so the suite can be re-run safely.
"""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any

import httpx
import pytest

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _unique_passport(tag: str) -> str:
    """A passport string unique to this test run."""
    return f"{tag}-{uuid.uuid4().hex[:8]}"


async def _checkout(client: httpx.AsyncClient, stay_id: str) -> httpx.Response:
    return await client.post(
        f"/reception/checkout/{stay_id}",
        json={
            "minibar_used": False,
            "late_checkout": False,
            "premium_wifi": False,
            "discount": "0",
        },
    )


async def _clean_room(client: httpx.AsyncClient, room_id: str) -> None:
    """Run a dirty room through the cleaning workflow back to AVAILABLE."""
    cleaners = (await client.get("/housekeeping/cleaners")).json()
    if not cleaners:
        return
    cleaner_id = cleaners[0]["id"]
    start = await client.post(
        f"/housekeeping/start/{room_id}", json={"cleaner_id": cleaner_id}
    )
    if start.status_code != 200:
        return
    await client.post(f"/housekeeping/complete/{room_id}")


async def _restore(client: httpx.AsyncClient, stay_id: str, room_id: str) -> None:
    """Check out and immediately clean — restores the room to AVAILABLE."""
    result = await _checkout(client, stay_id)
    if result.status_code == 200:
        await _clean_room(client, room_id)


async def _resolve_request(client: httpx.AsyncClient, request_id: str) -> None:
    # ASSIGNED requests must transit through IN_PROGRESS before RESOLVED.
    for status in ("in_progress", "resolved"):
        await client.patch(
            f"/maintenance/requests/{request_id}/status",
            json={"status": status},
        )


# ---------------------------------------------------------------------------
# TS-01: Floor preference fallback
# ---------------------------------------------------------------------------


async def test_ts01_checkin_floor_fallback(client: httpx.AsyncClient) -> None:
    """Floor 3 has no rooms — algorithm falls back to any floor with a double."""
    passport = _unique_passport("TS01")
    response = await client.post(
        "/reception/checkin",
        json={
            "full_name": "TS01 Guest",
            "passport": passport,
            "phone": "+998900000001",
            "room_type": "double",
            "floor_preference": 3,
        },
    )
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    try:
        assert body["room"]["type"] == "double"
        assert body["room"]["number"] > 0
    finally:
        await _restore(client, body["stay_id"], body["room"]["id"])


# ---------------------------------------------------------------------------
# TS-02: Check-out generates invoice + room becomes dirty
# ---------------------------------------------------------------------------


async def test_ts02_checkout_dirty_and_invoice(
    client: httpx.AsyncClient,
) -> None:
    # Setup: fresh check-in we own.
    passport = _unique_passport("TS02")
    checkin = await client.post(
        "/reception/checkin",
        json={
            "full_name": "TS02 Guest",
            "passport": passport,
            "phone": "+998900000002",
            "room_type": "double",
        },
    )
    assert checkin.status_code == 201, checkin.text
    body = checkin.json()
    room_number = body["room"]["number"]
    room_id = body["room"]["id"]

    # Count dirty rooms before checkout.
    rooms_before = (await client.get("/reception/rooms")).json()
    dirty_before = sum(1 for r in rooms_before if r["status"] == "dirty")

    response = await _checkout(client, body["stay_id"])
    assert response.status_code == 200, response.text
    result = response.json()
    invoice = result["invoice"]
    assert "id" in invoice
    assert float(invoice["total"]) > 0

    rooms_after = (await client.get("/reception/rooms")).json()
    dirty_after = sum(1 for r in rooms_after if r["status"] == "dirty")
    room_after = next(r for r in rooms_after if r["number"] == room_number)
    assert room_after["status"] == "dirty"
    assert dirty_after == dirty_before + 1

    # Restore room state so the rest of the suite has an available double.
    await _clean_room(client, room_id)


# ---------------------------------------------------------------------------
# TS-03: Cleaning lifecycle (dirty -> cleaning -> clean)
# ---------------------------------------------------------------------------


async def test_ts03_cleaning_lifecycle(client: httpx.AsyncClient) -> None:
    # Setup a dirty room: check in then immediately out.
    passport = _unique_passport("TS03")
    checkin = await client.post(
        "/reception/checkin",
        json={
            "full_name": "TS03 Guest",
            "passport": passport,
            "phone": "+998900000003",
            "room_type": "double",
        },
    )
    assert checkin.status_code == 201, checkin.text
    body = checkin.json()
    room_id = body["room"]["id"]
    room_number = body["room"]["number"]

    co = await _checkout(client, body["stay_id"])
    assert co.status_code == 200

    # Pick any cleaner.
    cleaners = (await client.get("/housekeeping/cleaners")).json()
    assert cleaners, "Expected at least one cleaner to exist"
    cleaner_id = cleaners[0]["id"]

    start = await client.post(
        f"/housekeeping/start/{room_id}", json={"cleaner_id": cleaner_id}
    )
    assert start.status_code == 200, start.text
    assert start.json()["status"] == "cleaning"

    complete = await client.post(f"/housekeeping/complete/{room_id}")
    assert complete.status_code == 200, complete.text
    assert complete.json()["status"] == "available"

    # Verify last_cleaned was stamped.
    rooms = (await client.get("/reception/rooms")).json()
    room = next(r for r in rooms if r["number"] == room_number)
    assert room["last_cleaned"] is not None


# ---------------------------------------------------------------------------
# TS-04: Full order lifecycle
# ---------------------------------------------------------------------------


async def test_ts04_order_lifecycle(client: httpx.AsyncClient) -> None:
    # Fresh stay so we don't tangle with other tests' orders.
    passport = _unique_passport("TS04")
    checkin = await client.post(
        "/reception/checkin",
        json={
            "full_name": "TS04 Guest",
            "passport": passport,
            "phone": "+998900000004",
            "room_type": "double",
        },
    )
    assert checkin.status_code == 201, checkin.text
    body = checkin.json()
    stay_id = body["stay_id"]

    try:
        # Pick menu items
        menu = (await client.get("/room-service/menu")).json()
        espresso = next(m for m in menu if m["name"] == "Espresso")
        sandwich = next(m for m in menu if m["name"] == "Club Sandwich")
        expected_total = float(espresso["price"]) * 2 + float(sandwich["price"])

        create = await client.post(
            "/room-service/orders",
            json={
                "stay_id": stay_id,
                "items": [
                    {"menu_item_id": espresso["id"], "quantity": 2},
                    {"menu_item_id": sandwich["id"], "quantity": 1},
                ],
            },
        )
        assert create.status_code in (200, 201), create.text
        order = create.json()
        assert order["status"] == "received"
        assert abs(float(order["total"]) - expected_total) < 0.01

        for transition in ("preparing", "delivering", "delivered"):
            r = await client.patch(
                f"/room-service/orders/{order['id']}/status",
                json={"status": transition},
            )
            assert r.status_code == 200, r.text
            assert r.json()["status"] == transition

        # The delivered order's total should appear in the stay's bill.
        co = await _checkout(client, stay_id)
        assert co.status_code == 200
        result = co.json()
        # subtotal must include at least the order total.
        assert float(result["invoice"]["subtotal"]) >= expected_total - 0.01
        await _clean_room(client, body["room"]["id"])
    except Exception:
        await _restore(client, stay_id, body["room"]["id"])
        raise


# ---------------------------------------------------------------------------
# TS-05: Critical maintenance prioritised + auto-assigned
# ---------------------------------------------------------------------------


async def test_ts05_critical_maintenance(client: httpx.AsyncClient) -> None:
    rooms = (await client.get("/reception/rooms")).json()
    # Pick any room that doesn't currently have an open request.
    open_reqs = (await client.get("/maintenance/requests")).json()
    busy_rooms = {
        r["room_id"]
        for r in open_reqs
        if r["status"] in ("queued", "assigned", "in_progress")
    }
    target = next((r for r in rooms if r["id"] not in busy_rooms), rooms[0])

    issue = f"E2E broken faucet {uuid.uuid4().hex[:6]}"
    create = await client.post(
        "/maintenance/requests",
        json={
            "room_id": target["id"],
            "issue": issue,
            "urgency": "critical",
        },
    )
    assert create.status_code in (200, 201), create.text
    request_id = create.json()["id"]

    try:
        # Wait up to ~12s for the background observer to auto-assign.
        deadline = time.time() + 12
        assigned: dict[str, Any] | None = None
        while time.time() < deadline:
            await asyncio.sleep(1)
            current = (await client.get("/maintenance/requests")).json()
            match = next((r for r in current if r["id"] == request_id), None)
            if match and match["status"] in ("assigned", "in_progress"):
                assigned = match
                break

        # Critical request should top the priority queue while still queued.
        queue = (await client.get("/maintenance/queue")).json()
        if queue:
            assert queue[0]["urgency"] == "critical"

        # If a tech was free, auto-assign happened — verify.
        techs = (await client.get("/maintenance/technicians")).json()
        any_free = any(not t["busy"] for t in techs)
        if any_free or assigned is not None:
            # When there were free techs at start, an assignment must occur.
            assert assigned is not None, "Auto-assigner did not pick up the request"
            assert assigned["assigned_to"] is not None
    finally:
        await _resolve_request(client, request_id)


# ---------------------------------------------------------------------------
# TS-06: Concurrent check-ins of the same type — no conflicts
# ---------------------------------------------------------------------------


async def test_ts06_race_two_concurrent_checkins(
    client: httpx.AsyncClient,
) -> None:
    coros = [
        client.post(
            "/reception/checkin",
            json={
                "full_name": f"TS06 Guest {i}",
                "passport": _unique_passport(f"TS06-{i}"),
                "phone": "+998900000060",
                "room_type": "double",
            },
        )
        for i in range(2)
    ]
    results = await asyncio.gather(*coros, return_exceptions=False)
    try:
        statuses = [r.status_code for r in results]
        assert statuses == [201, 201], f"Both should succeed; got {statuses}"
        rooms = [r.json()["room"]["number"] for r in results]
        assert (
            rooms[0] != rooms[1]
        ), f"Concurrent check-ins must land in different rooms; got {rooms}"
    finally:
        for r in results:
            if r.status_code == 201:
                await _restore(client, r.json()["stay_id"], r.json()["room"]["id"])


# ---------------------------------------------------------------------------
# TS-07: All suites occupied -> 409 on the next suite check-in
# ---------------------------------------------------------------------------


async def test_ts07_all_suites_full_returns_409(
    client: httpx.AsyncClient,
) -> None:
    rooms = (await client.get("/reception/rooms")).json()
    available_suites = [
        r for r in rooms if r["type"] == "suite" and r["status"] == "available"
    ]
    if not available_suites:
        pytest.skip("No suites available to set up this scenario")

    held: list[tuple[str, str]] = []  # (stay_id, room_id)
    try:
        # Fill every available suite.
        for index, _ in enumerate(available_suites):
            r = await client.post(
                "/reception/checkin",
                json={
                    "full_name": f"TS07 Guest {index}",
                    "passport": _unique_passport(f"TS07-{index}"),
                    "phone": "+998900000070",
                    "room_type": "suite",
                },
            )
            assert r.status_code == 201, r.text
            held.append((r.json()["stay_id"], r.json()["room"]["id"]))

        # One more suite request must fail with 409.
        overflow = await client.post(
            "/reception/checkin",
            json={
                "full_name": "TS07 Overflow",
                "passport": _unique_passport("TS07-OVF"),
                "phone": "+998900000071",
                "room_type": "suite",
            },
        )
        assert (
            overflow.status_code == 409
        ), f"Expected 409, got {overflow.status_code}: {overflow.text}"
    finally:
        for stay_id, room_id in held:
            await _restore(client, stay_id, room_id)


# ---------------------------------------------------------------------------
# TS-08: Invalid input -> 422 validation error
# ---------------------------------------------------------------------------


async def test_ts08_invalid_room_type_returns_422(
    client: httpx.AsyncClient,
) -> None:
    response = await client.post(
        "/reception/checkin",
        json={
            "full_name": "TS08 Guest",
            "passport": _unique_passport("TS08"),
            "phone": "+998900000080",
            "room_type": "presidential",  # not a valid RoomType
        },
    )
    assert (
        response.status_code == 422
    ), f"Expected 422, got {response.status_code}: {response.text}"
    body = response.json()
    assert "detail" in body
