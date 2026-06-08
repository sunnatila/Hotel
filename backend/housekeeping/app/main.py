"""Housekeeping service FastAPI application."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from hotelos_shared.broker import BrokerClient
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware

from app.api import cleaners, queue
from app.config import settings
from app.events.subscribers import register_subscribers
from app.workers.auto_complete import run_loop as auto_complete_loop

logger = get_logger("housekeeping")

TAGS_METADATA = [
    {
        "name": "Cleaning queue",
        "description": "The dirty-room queue and start/complete cleaning actions.",
    },
    {"name": "Cleaners", "description": "Cleaner listing and room assignment."},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Connect the broker and register subscribers on startup."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("housekeeping_starting")

    broker = BrokerClient(settings.SERVICE_NAME)
    await broker.connect()
    app.state.broker = broker
    await register_subscribers(broker)

    # Background worker: auto-complete cleanings that have been open
    # for ≥ 1 hour so the rooms board doesn't get stuck on a forgotten
    # cleaner. Lives for the whole app lifetime.
    auto_task = asyncio.create_task(
        auto_complete_loop(broker), name="auto-complete-cleanings"
    )

    logger.info("housekeeping_started")
    yield

    auto_task.cancel()
    try:
        await auto_task
    except asyncio.CancelledError:
        pass
    await broker.close()
    logger.info("housekeeping_stopped")


app = FastAPI(
    title="HotelOS Housekeeping Service",
    description="Housekeeping microservice: cleaning queue and cleaners.",
    version="0.1.0",
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

setup_middleware(app)
setup_observability(app, service_name="housekeeping")

app.include_router(queue.router)
app.include_router(cleaners.router)


@app.get("/api/housekeeping/health", tags=["Cleaning queue"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)


@app.get("/health", include_in_schema=False)
async def health_root() -> dict:
    """Plain health endpoint — alias of /api/housekeeping/health."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)
