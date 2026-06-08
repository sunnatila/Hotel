"""Authentication service FastAPI application."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from hotelos_shared.db import AsyncSessionLocal
from hotelos_shared.logging import configure_logging, get_logger
from hotelos_shared.metrics import setup_observability
from hotelos_shared.middleware import setup_middleware
from hotelos_shared.utils.redis_client import close_redis
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api import (
    api_tokens,
    audit,
    auth,
    integrations,
    me,
    users,
)
from app.api import (
    settings as settings_api,
)
from app.config import settings
from app.rate_limit import limiter
from app.seed import seed_users

logger = get_logger("auth")

TAGS_METADATA = [
    {"name": "Authentication", "description": "Login, token refresh and logout."},
    {"name": "Users", "description": "User account management (admin / manager)."},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Seed the default user accounts on startup."""
    configure_logging(service_name=settings.SERVICE_NAME)
    logger.info("auth_starting")

    async with AsyncSessionLocal() as db:
        created = await seed_users(db)
    logger.info("auth_started", users_seeded=created)

    yield

    await close_redis()
    logger.info("auth_stopped")


app = FastAPI(
    title="HotelOS Authentication Service",
    description="Login, JWT issuance, refresh tokens and user management.",
    version="0.1.0",
    openapi_tags=TAGS_METADATA,
    lifespan=lifespan,
)

# Rate limiting (slowapi) — wired before the routers are added.
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

setup_middleware(app)
setup_observability(app, service_name="auth")

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(audit.router)
app.include_router(me.router)
app.include_router(settings_api.router)
app.include_router(api_tokens.router)
app.include_router(integrations.router)


@app.get("/health", tags=["ops"], summary="Health check")
async def health() -> dict:
    """Readiness probe: rolls up DB + RabbitMQ + Redis connectivity."""
    from hotelos_shared.health import health_status

    return await health_status(settings.SERVICE_NAME)
