"""Authentication service configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """Auth settings — extends the shared settings."""

    SERVICE_NAME: str = "auth"
    PORT: int = 8006

    # Refresh tokens live in Redis for this many days.
    REFRESH_TOKEN_TTL_DAYS: int = 7

    # slowapi rate limit applied to the login endpoint.
    LOGIN_RATE_LIMIT: str = "5/minute"


settings = Settings()
