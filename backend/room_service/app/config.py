"""Room Service configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """Room Service settings — extends the shared settings."""

    SERVICE_NAME: str = "room-service"
    PORT: int = 8003


settings = Settings()
