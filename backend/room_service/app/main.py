"""Room Service FastAPI application."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from hotelos_shared.broker import BrokerClient
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware

from app.api import menu, orders, services
from app.config import settings
from app.events.subscribers import register_subscribers

logger = get_logger("room-service")

TAGS_METADATA = [
    {"name": "Menu", "description": "Browse and manage the room-service menu."},
    {"name": "Orders", "description": "Create, track and update in-room orders."},
    {
        "name": "Services",
        "description": "Guest-initiated service requests from tablets.",
    },
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Connect the broker and register subscribers on startup."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("room_service_starting")

    broker = BrokerClient(settings.SERVICE_NAME)
    await broker.connect()
    app.state.broker = broker
    await register_subscribers(broker)

    logger.info("room_service_started")
    yield

    await broker.close()
    logger.info("room_service_stopped")


app = FastAPI(
    title="HotelOS Room Service",
    description="Room Service microservice: in-room food & beverage orders.",
    version="0.1.0",
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

setup_middleware(app)
setup_observability(app, service_name="room_service")

app.include_router(menu.router)
app.include_router(orders.router)
app.include_router(services.router)
app.include_router(services.info_router)


@app.get("/api/room-service/health", tags=["Menu"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)


@app.get("/health", include_in_schema=False)
async def health_root() -> dict:
    """Plain health endpoint — alias of /api/room-service/health."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)
