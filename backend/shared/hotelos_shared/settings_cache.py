"""Redis-cached reader for the `system_settings` table.

A hot read path that lets every service consult tax_rate / hotel.name / etc.
without slamming Postgres. Cache TTL is 60 seconds; an event subscriber can
also call ``invalidate_setting()`` to drop a key immediately on update.
"""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from .db import AsyncSessionLocal
from .models import SystemSetting
from .utils.redis_client import get_redis

CACHE_TTL_SECONDS = 60
KEY_PREFIX = "hotelos:settings:"


def _cache_key(key: str) -> str:
    return f"{KEY_PREFIX}{key}"


async def get_setting(key: str, default: Any = None) -> Any:
    """Return the setting's parsed JSON value, with a 60-second Redis cache."""
    redis = await get_redis()
    cached = await redis.get(_cache_key(key))
    if cached is not None:
        try:
            return json.loads(cached)
        except json.JSONDecodeError:
            pass  # corrupted cache, fall through to DB

    async with AsyncSessionLocal() as session:
        row = await session.scalar(
            select(SystemSetting).where(SystemSetting.key == key)
        )
    if row is None:
        return default

    await redis.setex(_cache_key(key), CACHE_TTL_SECONDS, json.dumps(row.value))
    return row.value


async def set_setting(key: str, value: Any) -> None:
    """Write a setting to the DB and refresh the cache."""
    async with AsyncSessionLocal() as session:
        row = await session.scalar(
            select(SystemSetting).where(SystemSetting.key == key)
        )
        if row is None:
            row = SystemSetting(key=key, value=value)
            session.add(row)
        else:
            row.value = value
        await session.commit()
    await invalidate_setting(key)


async def invalidate_setting(key: str) -> None:
    """Drop a single setting from the Redis cache (forces next read from DB)."""
    redis = await get_redis()
    await redis.delete(_cache_key(key))
