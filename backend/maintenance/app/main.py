"""Maintenance service FastAPI application."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from hotelos_shared.broker import BrokerClient
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware

from app import state
from app.api import photos, queue, requests, technicians
from app.config import settings
from app.events.subscribers import register_subscribers
from app.observer import queue_observer
from app.services.request_service import rebuild_queue

logger = get_logger("maintenance")

TAGS_METADATA = [
    {"name": "Requests", "description": "Raise, list and update maintenance requests."},
    {"name": "Queue", "description": "The priority queue and request assignment."},
    {"name": "Technicians", "description": "Technician listing and availability."},
    {"name": "Photos", "description": "Before/after photos attached to a request."},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Connect the broker, rebuild the queue and start the background observer."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("maintenance_starting")

    broker = BrokerClient(settings.SERVICE_NAME)
    await broker.connect()
    app.state.broker = broker

    # Rebuild the in-memory priority queue from any QUEUED rows in the DB.
    async with AsyncSessionLocal() as db:
        restored = await rebuild_queue(db, state.queue)
    logger.info("queue_rebuilt", count=restored)

    await register_subscribers(broker)
    app.state.observer_task = asyncio.create_task(
        queue_observer(broker, interval=settings.OBSERVER_INTERVAL)
    )

    logger.info("maintenance_started")
    yield

    app.state.observer_task.cancel()
    try:
        await app.state.observer_task
    except asyncio.CancelledError:
        pass
    await broker.close()
    logger.info("maintenance_stopped")


app = FastAPI(
    title="HotelOS Maintenance Service",
    description="Maintenance microservice: priority-queued repair requests.",
    version="0.1.0",
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

setup_middleware(app)
setup_observability(app, service_name="maintenance")

app.include_router(requests.router)
app.include_router(queue.router)
app.include_router(technicians.router)
app.include_router(photos.router)


@app.get("/api/maintenance/health", tags=["Queue"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)


@app.get("/health", include_in_schema=False)
async def health_root() -> dict:
    """Plain health endpoint — alias of /api/maintenance/health."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)
