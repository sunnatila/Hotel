"""Centralized Prometheus metrics for HotelOS services.

All counters / gauges / histograms live in a single registry so any service
that imports this module reports the same metric names and label sets — keeps
Grafana dashboards trivially simple.

Each service should call :func:`setup_observability(app, service_name)` from
its FastAPI ``main.py`` to:
  * register the standard HTTP request middleware (handled by
    ``prometheus-fastapi-instrumentator``);
  * expose ``GET /metrics`` for Prometheus to scrape.
"""

from __future__ import annotations

import time
from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import FastAPI
from prometheus_client import Counter, Gauge, Histogram
from prometheus_fastapi_instrumentator import Instrumentator

# ---------------------------------------------------------------------------
# Event bus
# ---------------------------------------------------------------------------

EVENTS_PUBLISHED = Counter(
    "hotelos_events_published_total",
    "Domain events successfully published to RabbitMQ.",
    labelnames=("event_name", "service"),
)

EVENTS_CONSUMED = Counter(
    "hotelos_events_consumed_total",
    "Domain events successfully consumed from RabbitMQ.",
    labelnames=("event_name", "service"),
)


# ---------------------------------------------------------------------------
# Algorithm timing
# ---------------------------------------------------------------------------

ALGORITHM_DURATION = Histogram(
    "hotelos_algorithm_duration_seconds",
    "Wall-clock time spent inside a named algorithm.",
    labelnames=("algorithm",),
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)


@contextmanager
def time_algorithm(name: str) -> Iterator[None]:
    """Context manager that records the elapsed time under ``algorithm=name``."""
    start = time.perf_counter()
    try:
        yield
    finally:
        ALGORITHM_DURATION.labels(algorithm=name).observe(time.perf_counter() - start)


# ---------------------------------------------------------------------------
# Reception / occupancy
# ---------------------------------------------------------------------------

CHECK_IN_TOTAL = Counter(
    "hotelos_check_in_total",
    "Check-in attempts at the reception, by outcome.",
    labelnames=("result",),  # "success" | "failed"
)

ACTIVE_STAYS = Gauge(
    "hotelos_active_stays",
    "Currently checked-in stays. Updated on check-in / check-out.",
)


# ---------------------------------------------------------------------------
# WebSocket gateway
# ---------------------------------------------------------------------------

ACTIVE_WS_CONNECTIONS = Gauge(
    "hotelos_active_websocket_connections",
    "Active client WebSocket connections on the gateway.",
)


# ---------------------------------------------------------------------------
# Setup helper
# ---------------------------------------------------------------------------


def setup_observability(app: FastAPI, *, service_name: str) -> None:
    """Wire ``prometheus-fastapi-instrumentator`` onto ``app``.

    Exposes a ``/metrics`` endpoint that reports both the default HTTP
    histograms and every metric declared in this module.
    """
    instrumentator = Instrumentator(
        should_group_status_codes=True,
        should_ignore_untemplated=True,
        should_instrument_requests_inprogress=True,
        excluded_handlers=["/metrics", "/health"],
        inprogress_name="hotelos_http_requests_inprogress",
        inprogress_labels=True,
    )
    instrumentator.instrument(
        app, metric_namespace="hotelos", metric_subsystem=service_name
    )
    instrumentator.expose(app, endpoint="/metrics", include_in_schema=False)
