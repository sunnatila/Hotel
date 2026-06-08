"""Create the test database (``<database>_test``) if it does not yet exist.

Run before Alembic migrates the test database. Idempotent — safe to run on
every startup. The target name is derived from ``DATABASE_URL``.
"""

from __future__ import annotations

import asyncio
import os

import asyncpg
from sqlalchemy.engine import make_url


async def main() -> None:
    raw_url = os.environ.get(
        "DATABASE_URL",
        "postgresql+asyncpg://hotelos:hotelos@postgres:5432/hotelos",
    )
    url = make_url(raw_url)
    test_db = f"{url.database}_test"

    conn = await asyncpg.connect(
        user=url.username,
        password=url.password,
        host=url.host,
        port=url.port or 5432,
        database=url.database,
    )
    try:
        exists = await conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1", test_db
        )
        if exists:
            print(f"[ensure-test-db] database '{test_db}' already exists")
        else:
            # CREATE DATABASE cannot run inside a transaction block;
            # asyncpg's execute() runs it directly.
            await conn.execute(f'CREATE DATABASE "{test_db}"')
            print(f"[ensure-test-db] created database '{test_db}'")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
