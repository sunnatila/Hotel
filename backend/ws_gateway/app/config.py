"""WebSocket gateway configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """WebSocket gateway settings — extends the shared settings."""

    SERVICE_NAME: str = "ws-gateway"
    PORT: int = 8005

    # Heartbeat (also passed to uvicorn as --ws-ping-interval / --ws-ping-timeout).
    WS_PING_INTERVAL: int = 30
    WS_PING_TIMEOUT: int = 10


settings = Settings()
