"""hotelos_shared — shared database models, configuration and utilities for HotelOS."""

from .config import Settings, settings
from .db import AsyncSessionLocal, engine, get_db
from .logging import configure_logging, get_logger
from .models import Base

__all__ = [
    "Settings",
    "settings",
    "engine",
    "AsyncSessionLocal",
    "get_db",
    "Base",
    "configure_logging",
    "get_logger",
]

__version__ = "0.1.0"
