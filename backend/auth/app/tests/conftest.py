"""Pytest fixtures for the auth service tests.

Tests run against the isolated ``*_test`` database. The six default users are
seeded with pre-computed password hashes (hashing is done once per session,
not once per test) for speed.
"""

from __future__ import annotations

import hotelos_shared.utils.redis_client as _redis_module
import pytest
import pytest_asyncio
from hotelos_shared.auth import hash_password
from hotelos_shared.config import settings
from hotelos_shared.db import get_db, to_async_url, to_test_url
from hotelos_shared.enums import UserRole
from hotelos_shared.models import User
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.main import app
from app.rate_limit import limiter

# Hash the two default passwords once for the whole test session.
_ADMIN_HASH = hash_password("admin123")
_PASS_HASH = hash_password("pass123")

_SEED_USERS = [
    ("admin", _ADMIN_HASH, UserRole.ADMIN, "Administrator"),
    ("receptionist", _PASS_HASH, UserRole.RECEPTIONIST, "Front Desk"),
    ("cleaner", _PASS_HASH, UserRole.HOUSEKEEPING, "Housekeeper"),
    ("kitchen", _PASS_HASH, UserRole.KITCHEN, "Kitchen Staff"),
    ("technician", _PASS_HASH, UserRole.MAINTENANCE, "Maintenance Technician"),
    ("manager", _PASS_HASH, UserRole.MANAGER, "Manager"),
]


@pytest.fixture(autouse=True)
def _rate_limiting_disabled():
    """Rate limiting is off by default; test_rate_limit re-enables it."""
    limiter.enabled = False
    yield
    limiter.enabled = False


@pytest_asyncio.fixture(autouse=True)
async def _isolated_redis():
    """Give each test its own Redis client.

    The shared Redis client is a module-level singleton; pytest-asyncio runs
    each test on a fresh event loop, so the singleton must be reset between
    tests or it ends up bound to a closed loop.
    """
    _redis_module._client = None
    yield
    client = _redis_module._client
    if client is not None:
        try:
            await client.aclose()
        except Exception:
            pass
        _redis_module._client = None


@pytest_asyncio.fixture
async def db_session():
    """Yield a session against the test DB, pre-seeded with the default users."""
    engine = create_async_engine(
        to_async_url(to_test_url(settings.DATABASE_URL)), poolclass=NullPool
    )
    factory = async_sessionmaker(engine, expire_on_commit=False)
    session = factory()
    try:
        await session.execute(text("TRUNCATE users RESTART IDENTITY CASCADE"))
        for username, pw_hash, role, full_name in _SEED_USERS:
            session.add(
                User(
                    username=username,
                    password_hash=pw_hash,
                    role=role,
                    full_name=full_name,
                    active=True,
                )
            )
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


@pytest_asyncio.fixture
async def client(db_session):
    """An httpx client bound to the app, with the DB pointed at the test session."""

    async def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http_client:
        yield http_client
    app.dependency_overrides.clear()
