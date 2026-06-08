# hotelos-shared

Shared database models, configuration, logging and utilities used across all
HotelOS backend services.

## Contents

- `hotelos_shared/config.py` — application settings (`Settings`).
- `hotelos_shared/db.py` — async SQLAlchemy engine, session factory, `get_db` dependency.
- `hotelos_shared/models.py` — SQLAlchemy 2.0 ORM models.
- `hotelos_shared/enums.py` — domain enumerations.
- `hotelos_shared/logging.py` — structlog JSON logging setup.
- `alembic/` — database migrations.

## Migrations

```bash
# Generate a new migration after changing models
alembic revision --autogenerate -m "describe change"

# Apply migrations
alembic upgrade head
```

`DATABASE_URL` is read from the environment; any `postgresql` / `postgresql+psycopg`
URL is automatically normalized to the async `asyncpg` driver.
