"""Rate limiter for the auth service (slowapi).

Kept in its own module so the limiter is a singleton importable by both the
application and the tests (the tests toggle ``limiter.enabled``).
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

# Keyed by client IP — login attempts are limited per source address.
limiter = Limiter(key_func=get_remote_address)
