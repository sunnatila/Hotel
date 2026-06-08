"""Reception service FastAPI application."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from hotelos_shared.broker import BrokerClient
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware

from app.api import checkin, checkout, guests, rooms
from app.config import settings
from app.events.subscribers import register_subscribers

logger = get_logger("reception")

TAGS_METADATA = [
    {"name": "Check-in", "description": "Guest arrival: room assignment and check-in."},
    {
        "name": "Check-out",
        "description": "Guest departure: billing, invoicing and check-out.",
    },
    {"name": "Rooms", "description": "Room listings and details with occupancy."},
    {"name": "Guests", "description": "Guest profiles and active stays."},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Connect the broker on startup, close it on shutdown."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("reception_starting")

    broker = BrokerClient(settings.SERVICE_NAME)
    await broker.connect()
    app.state.broker = broker
    await register_subscribers(broker)

    logger.info("reception_started")
    yield

    await broker.close()
    logger.info("reception_stopped")


app = FastAPI(
    title="HotelOS Reception Service",
    description="Reception microservice: check-in, check-out, rooms and guests.",
    version="0.1.0",
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

# Shared middleware: CORS, request ids, exception handling, access logging.
setup_middleware(app)

# Prometheus metrics endpoint.
setup_observability(app, service_name="reception")

# API routers.
app.include_router(checkin.router)
app.include_router(checkout.router)
app.include_router(rooms.router)
app.include_router(guests.router)


@app.get("/api/reception/health", tags=["Rooms"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)


@app.get("/health", include_in_schema=False)
async def health_root() -> dict:
    """Plain health endpoint — alias of /api/reception/health."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)
