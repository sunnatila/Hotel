# Changelog

All notable changes to HotelOS are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- (nothing yet — work in progress lands here before the next release)

---

## [1.0.0] — 2026-05-25

First public release.

### Added

- **Six backend microservices** — `auth`, `reception`, `housekeeping`,
  `room_service`, `maintenance`, `ws_gateway` — each with its own Alembic
  migrations, FastAPI app, Pydantic models, structured logging, and
  Prometheus instrumentation.
- **Staff dashboard** (`frontend/`) — React 18 + Vite + Tailwind +
  shadcn/ui. Pages: Dashboard, Rooms, Check-in, Housekeeping (Kanban),
  Kitchen (orders), Maintenance, Settings (users / rooms / tariffs /
  menu / integrations / audit log). Role-based view gating, persistent
  notification panel with unread badge and audio cues.
- **In-room guest tablet** (`frontend-guest/`) — separate Vite app
  served on port 5174. Welcome screen, multi-language switcher (Uzbek /
  Russian / English) with inline SVG flags, menu browser with photos,
  order placement, "call reception" via **WebRTC P2P**, message
  composer for non-urgent requests.
- **Event-driven coordination** — RabbitMQ topic exchange
  `hotelos.events` with per-service queues. Domain events:
  `stay.checked_in`, `stay.checked_out`, `room.updated`, `cleaning.*`,
  `order.*`, `maintenance.*`. Stored as canonical Pydantic
  schemas in `hotelos_shared.events`.
- **WebSocket fan-out gateway** — `ws_gateway` subscribes to every
  event and pushes to connected clients keyed by role + room. Sub-100 ms
  end-to-end latency for room-status and order updates.
- **JWT auth + RBAC** — bcrypt password hashing, 15-min access + 7-day
  refresh tokens, six roles (admin, manager, receptionist,
  housekeeping, kitchen, maintenance), per-route `require_role`
  dependency, audit log of every privileged write.
- **Scoped API tokens** for guest tablets (`hos_*` prefix, hashed at
  rest, instantly revocable from Settings → Integrations).
- **8 BTEC end-to-end test scenarios** (`backend/e2e/test_scenarios.py`)
  driving the full stack via real HTTP/WS — check-in fallback,
  check-out with invoice, cleaning lifecycle, full order lifecycle,
  critical maintenance auto-assign, concurrent check-in race,
  all-suites-full 409, invalid-input 422.
- **Observability stack** — Prometheus 2.55.1 scraping every service's
  `/metrics`, Grafana 11.3 with three provisioned dashboards (Overview,
  Kitchen & Orders, Maintenance & Housekeeping), 6 alert rules
  covering service health, error rate, latency, maintenance backlog,
  WS health, and order backlog.
- **GitLab CI/CD pipeline** — 5 stages (lint → test → build → e2e →
  deploy), parallel matrix for the 6 backend services + 2 frontends,
  Docker-in-Docker image builds pushed to the GitLab Container
  Registry, manual staging + production deploys, MkDocs published to
  GitLab Pages.
- **Pre-commit hooks** — ruff, black, mypy, prettier, eslint,
  detect-secrets, plus generic hygiene.
- **Idempotent seeder** (`backend/seed/seed.py`) — demo rooms across
  two floors, demo guests, menu items with photos, cleaners,
  technicians, and the six default user accounts.
- **MkDocs documentation site** under `docs/` (Architecture,
  Development, Operations) built by the `pages` CI job.

### Security

- Bcrypt password hashes (work factor 12).
- HttpOnly + SameSite=Strict refresh cookie.
- Pydantic-only request bodies; parameterized SQL throughout.
- Per-role permission checks on every privileged endpoint.
- Rate limiting on `/api/auth/login` to deter credential stuffing.

### Known limitations

- Payment gateway integration is stubbed — invoices are calculated and
  stored, but card capture is not implemented.
- The WebRTC P2P call assumes both peers are reachable via a STUN-only
  config; symmetric NAT would need a TURN server.
- Single-database deployment — per-service Postgres splits are
  documented in [ARCHITECTURE.md](ARCHITECTURE.md#7-scalability) but
  not yet automated.

---

[Unreleased]: https://gitlab.com/Elyorbek00/hotelos/-/compare/v1.0.0...main
[1.0.0]: https://gitlab.com/Elyorbek00/hotelos/-/tags/v1.0.0
