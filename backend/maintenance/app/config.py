"""Maintenance service configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """Maintenance settings — extends the shared settings."""

    SERVICE_NAME: str = "maintenance"
    PORT: int = 8004

    # Seconds between background auto-assignment sweeps.
    OBSERVER_INTERVAL: float = 30.0

    # --- MinIO / S3 for before/after photos --------------------------------
    # In-cluster endpoint the service uses to upload bytes.
    MINIO_ENDPOINT: str = "minio:9000"
    # Endpoint stamped into presigned URLs handed to browsers. Must be
    # reachable from the user's machine, so it differs from MINIO_ENDPOINT
    # in dev (localhost:9000 vs. the docker hostname).
    MINIO_PUBLIC_ENDPOINT: str = "http://localhost:9000"
    MINIO_ACCESS_KEY: str = "hotelos"
    MINIO_SECRET_KEY: str = "hotelos-minio"
    MINIO_MAINT_BUCKET: str = "maintenance-photos"
    MINIO_SECURE: bool = False
    MINIO_PRESIGN_EXPIRES_SECONDS: int = 3600

    # Per-photo upload cap (8 MiB) — keeps the queue from getting wedged by
    # an unreasonably large file picked from a tablet's camera roll.
    MAINT_PHOTO_MAX_BYTES: int = 8 * 1024 * 1024


settings = Settings()
