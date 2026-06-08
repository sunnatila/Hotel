"""Shared pytest fixtures for the HotelOS end-to-end test suite."""

from __future__ import annotations

import asyncio
import os

import httpx
import pytest

API_BASE = os.environ.get("API_BASE", "http://nginx/api").rstrip("/")
ADMIN_USERNAME = os.environ.get("E2E_ADMIN_USER", "admin")
ADMIN_PASSWORD = os.environ.get("E2E_ADMIN_PASSWORD", "admin123")
# How long to keep retrying the initial login while the stack finishes booting.
STARTUP_TIMEOUT = float(os.environ.get("E2E_STARTUP_TIMEOUT", "90"))


@pytest.fixture(scope="session")
async def admin_token() -> str:
    """Log in once per test session and reuse the token.

    The stack may still be warming up when the suite starts (services connecting
    to Postgres/RabbitMQ, nginx resolving upstreams), so retry the login until it
    succeeds or ``STARTUP_TIMEOUT`` seconds elapse.
    """
    deadline = asyncio.get_event_loop().time() + STARTUP_TIMEOUT
    last_error = "no attempt made"
    async with httpx.AsyncClient(timeout=20) as client:
        while True:
            try:
                response = await client.post(
                    f"{API_BASE}/auth/login",
                    json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
                )
                if response.status_code == 200:
                    return response.json()["access_token"]
                last_error = f"HTTP {response.status_code}: {response.text}"
            except httpx.HTTPError as exc:
                last_error = f"{type(exc).__name__}: {exc}"
            if asyncio.get_event_loop().time() >= deadline:
                raise AssertionError(
                    f"admin login never succeeded within {STARTUP_TIMEOUT}s "
                    f"(last error: {last_error})"
                )
            await asyncio.sleep(3)


@pytest.fixture
async def client(admin_token: str) -> httpx.AsyncClient:
    """An authenticated httpx client bound to the API base URL."""
    async with httpx.AsyncClient(
        base_url=API_BASE,
        timeout=20,
        headers={"Authorization": f"Bearer {admin_token}"},
    ) as c:
        yield c


@pytest.fixture(scope="session")
def api_base() -> str:
    return API_BASE
