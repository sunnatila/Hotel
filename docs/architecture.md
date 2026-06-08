# Architecture

See [ARCHITECTURE.md](../ARCHITECTURE.md) in the repo root for the canonical
diagram and service responsibilities.

## Services

| Service        | Port | Responsibility                                  |
|----------------|------|-------------------------------------------------|
| `auth`         | 8000 | JWT issuance, user/role management              |
| `reception`    | 8001 | Bookings, check-in/check-out, room assignment   |
| `housekeeping` | 8002 | Room cleaning queue and statuses                |
| `room_service` | 8003 | F&B / amenity orders from guest tablets         |
| `maintenance`  | 8004 | Issue reporting, work-order tracking            |
| `ws_gateway`   | 8005 | WebSocket fan-out for real-time UI updates      |

All services share `backend/shared/hotelos_shared` for events, metrics, and
observability setup.
