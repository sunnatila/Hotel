"""Housekeeping service configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """Housekeeping settings — extends the shared settings."""

    SERVICE_NAME: str = "housekeeping"
    PORT: int = 8002


settings = Settings()
