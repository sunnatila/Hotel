"""Prometheus metrics for the housekeeping service (exposed at /metrics)."""

from prometheus_client import Counter

CLEANINGS_STARTED = Counter(
    "housekeeping_cleanings_started_total", "Total cleaning jobs started"
)
CLEANINGS_COMPLETED = Counter(
    "housekeeping_cleanings_completed_total", "Total cleaning jobs completed"
)
