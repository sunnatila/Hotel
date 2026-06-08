"""Async SQLAlchemy engine, session factory and FastAPI-style dependency."""

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from .config import settings


def to_async_url(url: str) -> str:
    """Normalize a PostgreSQL URL to use the async ``asyncpg`` driver.

    Accepts ``postgresql://``, ``postgres://`` and ``postgresql+psycopg://`` forms
    so the same ``DATABASE_URL`` works for both sync tooling and the async engine.
    """
    for prefix in ("postgresql+asyncpg://",):
        if url.startswith(prefix):
            return url
    for prefix in ("postgresql+psycopg://", "postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+asyncpg://" + url[len(prefix) :]
    return url


def to_test_url(url: str) -> str:
    """Return ``url`` pointing at the ``<database>_test`` sibling database.

    Used by the test suite so it can never run against the production
    database. ``.../hotelos`` becomes ``.../hotelos_test``; a URL already
    ending in ``_test`` is returned unchanged.
    """
    base, sep, tail = url.rpartition("/")
    if not sep:
        return url
    name, query_sep, query = tail.partition("?")
    if name.endswith("_test"):
        return url
    return f"{base}/{name}_test{query_sep}{query}"


engine = create_async_engine(
    to_async_url(settings.DATABASE_URL),
    echo=False,
    pool_pre_ping=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield a database session, rolling back on error and always closing it.

    Intended for use as a FastAPI dependency::

        @router.get("/rooms")
        async def list_rooms(db: AsyncSession = Depends(get_db)):
            ...
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
