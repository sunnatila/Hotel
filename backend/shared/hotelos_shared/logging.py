"""Structured logging based on structlog (JSON in production, console in dev)."""

from __future__ import annotations

import logging
import sys

import structlog

from .config import settings


def configure_logging(
    service_name: str = "hotelos",
    level: str = "INFO",
    json_logs: bool | None = None,
) -> None:
    """Configure structlog and stdlib logging for a service.

    Emits JSON when running in production (or when ``json_logs=True``), and a
    human-friendly colored console format otherwise. uvicorn and SQLAlchemy
    loggers are routed through the same handler, so HTTP access logs become
    structured as well. ``service_name`` is bound to the logging context.
    """
    if json_logs is None:
        json_logs = settings.ENV.lower().startswith("prod")

    log_level = getattr(logging, level.upper(), logging.INFO)

    shared_processors: list = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.processors.StackInfoRenderer(),
    ]

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.processors.format_exc_info,
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    renderer: object = (
        structlog.processors.JSONRenderer()
        if json_logs
        else structlog.dev.ConsoleRenderer(colors=True)
    )
    formatter = structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=shared_processors,
        processors=[
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            renderer,
        ],
    )

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(log_level)

    # Let uvicorn / SQLAlchemy loggers propagate to the root handler above
    # instead of using their own formatting.
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access", "sqlalchemy.engine"):
        lg = logging.getLogger(name)
        lg.handlers.clear()
        lg.propagate = True

    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(service_name=service_name)


def get_logger(name: str | None = None) -> structlog.stdlib.BoundLogger:
    """Return a structlog logger, optionally bound to a name."""
    return structlog.get_logger(name)


def bind_context(**values: object) -> None:
    """Bind key/values (e.g. ``request_id``, ``user_id``) to the logging context."""
    structlog.contextvars.bind_contextvars(**values)
