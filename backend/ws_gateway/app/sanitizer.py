"""Strip sensitive and internal fields from event payloads before broadcast.

Clients never need passports, login credentials, itemized bill breakdowns or
internal cross-reference IDs — those are removed here, at any nesting depth.
The primary entity ids (``room_id``, ``order_id``, ``request_id``) and the
human-readable ``room_number`` are kept so the UI can correlate events.
"""

from __future__ import annotations

from typing import Any

# Keys removed from any outgoing payload, at every level of nesting.
REDACTED_KEYS: frozenset[str] = frozenset(
    {
        # Personal / sensitive data.
        "passport",
        "password",
        "password_hash",
        "email",
        "phone",
        "notes",
        # Full bill details — clients see only the headline `total`.
        "subtotal",
        "tax",
        "discount",
        "items",
        # Internal cross-reference IDs the client UI does not need.
        "guest_id",
        "stay_id",
        "invoice_id",
    }
)


def sanitize_payload(payload: Any) -> Any:
    """Return a copy of ``payload`` with all redacted keys removed."""
    if isinstance(payload, dict):
        return {
            key: sanitize_payload(value)
            for key, value in payload.items()
            if key not in REDACTED_KEYS
        }
    if isinstance(payload, list):
        return [sanitize_payload(item) for item in payload]
    return payload
