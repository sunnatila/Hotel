"""Liveness / readiness probe: DB + RabbitMQ + Redis connectivity.

Each service mounts this behind its ``/health`` endpoint so docker
healthchecks (and humans) get a structured rollup of the dependencies.
"""

from __future__ import annotations

import asyncio
from typing import Any

import aio_pika
from sqlalchemy import text

from .config import settings
from .db import AsyncSessionLocal


async def _check_db() -> dict[str, Any]:
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        return {"ok": True}
    except Exception as exc:  # pragma: no cover - reported in payload
        return {"ok": False, "error": str(exc)[:120]}


async def _check_redis() -> dict[str, Any]:
    try:
        from .utils.redis_client import get_redis

        redis = await get_redis()
        await redis.ping()
        return {"ok": True}
    except Exception as exc:  # pragma: no cover
        return {"ok": False, "error": str(exc)[:120]}


async def _check_broker() -> dict[str, Any]:
    try:
        connection = await aio_pika.connect_robust(settings.RABBITMQ_URL, timeout=2)
        await connection.close()
        return {"ok": True}
    except Exception as exc:  # pragma: no cover
        return {"ok": False, "error": str(exc)[:120]}


async def health_status(service_name: str) -> dict[str, Any]:
    """Aggregate DB / broker / Redis status into a single payload."""
    db, broker, redis = await asyncio.gather(
        _check_db(), _check_broker(), _check_redis()
    )
    all_ok = db["ok"] and broker["ok"] and redis["ok"]
    any_ok = db["ok"] or broker["ok"] or redis["ok"]
    return {
        "status": "healthy" if all_ok else ("degraded" if any_ok else "unhealthy"),
        "service": service_name,
        "checks": {"db": db, "broker": broker, "redis": redis},
    }
