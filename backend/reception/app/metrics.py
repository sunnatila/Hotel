"""Prometheus metrics for the reception service.

These counters live in the default registry, which is exposed at ``/metrics``.
"""

from prometheus_client import Counter

CHECKINS = Counter("reception_checkins_total", "Total successful guest check-ins")
CHECKOUTS = Counter("reception_checkouts_total", "Total successful guest check-outs")
