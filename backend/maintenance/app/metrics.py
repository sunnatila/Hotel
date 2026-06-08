"""Prometheus metrics for the maintenance service (exposed at /metrics)."""

from prometheus_client import Counter

REQUESTS_CREATED = Counter(
    "maintenance_requests_created_total", "Total maintenance requests created"
)
REQUESTS_ASSIGNED = Counter(
    "maintenance_requests_assigned_total", "Total maintenance requests assigned"
)
REQUESTS_RESOLVED = Counter(
    "maintenance_requests_resolved_total", "Total maintenance requests resolved"
)
