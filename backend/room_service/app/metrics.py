"""Prometheus metrics for the room service (exposed at /metrics)."""

from prometheus_client import Counter

ORDERS_CREATED = Counter(
    "room_service_orders_created_total", "Total room-service orders created"
)
ORDERS_DELIVERED = Counter(
    "room_service_orders_delivered_total", "Total room-service orders delivered"
)
