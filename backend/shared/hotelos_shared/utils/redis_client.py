"""Async Redis client and small helpers for caching and live panel pub/sub."""

from __future__ import annotations

import json
from typing import Any

import redis.asyncio as redis_asyncio

from ..config import settings
from ..logging import get_logger

logger = get_logger("redis")

_client: redis_asyncio.Redis | None = None


async def get_redis() -> redis_asyncio.Redis:
    """Return a shared async Redis client, creating it lazily on first use."""
    global _client
    if _client is None:
        _client = redis_asyncio.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
        )
        logger.info("redis_client_created", url=settings.REDIS_URL)
    return _client


async def close_redis() -> None:
    """Close the shared Redis client if it exists."""
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def set_with_ttl(key: str, value: Any, ttl: int) -> None:
    """Store ``value`` under ``key`` with a ``ttl`` (seconds).

    Non-scalar values are JSON-encoded before being stored.
    """
    client = await get_redis()
    if not isinstance(value, (str, int, float)):
        value = json.dumps(value, default=str)
    await client.set(key, value, ex=ttl)


async def get_json(key: str) -> Any | None:
    """Fetch ``key`` and JSON-decode it, returning None if the key is missing."""
    client = await get_redis()
    raw = await client.get(key)
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except (TypeError, json.JSONDecodeError):
        return raw


async def publish_panel(channel: str, payload: Any) -> int:
    """Publish a JSON payload to a Redis pub/sub channel for live panel updates.

    Returns the number of subscribers that received the message.
    """
    client = await get_redis()
    return await client.publish(channel, json.dumps(payload, default=str))
