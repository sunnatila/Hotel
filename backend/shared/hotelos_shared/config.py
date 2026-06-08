"""Application configuration, loaded from environment variables / a `.env` file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings shared by all HotelOS services."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- General -----------------------------------------------------------
    ENV: str = "development"

    # --- Infrastructure connections ----------------------------------------
    DATABASE_URL: str = "postgresql+asyncpg://hotelos:hotelos@localhost:5432/hotelos"
    RABBITMQ_URL: str = "amqp://hotelos:hotelos@localhost:5672/"
    REDIS_URL: str = "redis://localhost:6379/0"

    # --- Authentication / JWT ----------------------------------------------
    JWT_SECRET: str = "change-me-to-a-long-random-string"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60


settings = Settings()
