"""Pytest fixtures: a clean async DB session and a fake broker."""

from __future__ import annotations

import pytest
import pytest_asyncio
from hotelos_shared.config import settings
from hotelos_shared.db import to_async_url, to_test_url
from hotelos_shared.events import BaseEvent, EventName
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

# Tables wiped before every DB-backed test, children first via CASCADE.
_TRUNCATE = text(
    "TRUNCATE invoices, order_items, orders, cleaning_logs, "
    "maintenance_requests, stays, guests, rooms, audit_logs "
    "RESTART IDENTITY CASCADE"
)


class FakeBroker:
    """In-memory stand-in for BrokerClient that records published events."""

    def __init__(self) -> None:
        self.published: list[BaseEvent] = []

    async def connect(self, *args, **kwargs) -> None:  # noqa: D102
        return None

    async def close(self) -> None:  # noqa: D102
        return None

    async def subscribe(self, event_name, handler) -> None:  # noqa: D102
        return None

    async def publish(self, event_name, payload) -> BaseEvent:  # noqa: D102
        data = (
            payload.model_dump(mode="json")
            if isinstance(payload, BaseModel)
            else dict(payload)
        )
        event = BaseEvent(event_name=EventName(event_name), payload=data)
        self.published.append(event)
        return event


@pytest_asyncio.fixture
async def db_session():
    """Yield an async DB session against a freshly-truncated schema.

    A dedicated engine is created per test with ``NullPool`` so the connection
    is always bound to the current test's event loop (pytest-asyncio gives each
    test its own loop). Skips the test if PostgreSQL cannot be reached.
    """
    # Tests always run against the *_test database — never production data.
    engine = create_async_engine(
        to_async_url(to_test_url(settings.DATABASE_URL)), poolclass=NullPool
    )
    session_factory = async_sessionmaker(
        engine, expire_on_commit=False, autoflush=False
    )
    session = session_factory()

    try:
        await session.execute(_TRUNCATE)
        await session.commit()
    except Exception:
        await session.close()
        await engine.dispose()
        pytest.skip("PostgreSQL is not available")

    try:
        yield session
    finally:
        await session.close()
        await engine.dispose()


@pytest.fixture
def fake_broker() -> FakeBroker:
    """Return a fresh fake broker for a test."""
    return FakeBroker()
