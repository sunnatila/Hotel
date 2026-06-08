"""Redis-backed store for refresh tokens.

Keys are ``hotelos:refresh:{sha256(token)}`` -> user id, with a 7-day TTL.
"""

from __future__ import annotations

from hotelos_shared.utils.redis_client import get_redis

from app.config import settings
from app.security import hash_refresh_token

_KEY_TEMPLATE = "hotelos:refresh:{}"


def _key(token: str) -> str:
    return _KEY_TEMPLATE.format(hash_refresh_token(token))


async def store_refresh_token(token: str, user_id: str) -> None:
    """Store a refresh token for a user with the configured TTL."""
    redis = await get_redis()
    ttl_seconds = settings.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60
    await redis.set(_key(token), user_id, ex=ttl_seconds)


async def lookup_refresh_token(token: str) -> str | None:
    """Return the user id for a refresh token, or None if it is unknown."""
    redis = await get_redis()
    return await redis.get(_key(token))


async def revoke_refresh_token(token: str) -> bool:
    """Delete a refresh token; return True if it existed."""
    redis = await get_redis()
    deleted = await redis.delete(_key(token))
    return deleted > 0
