<div align="center">

# 🏨 HotelOS

**Real-time Hotel Management System for the Modern Hospitality Industry**

[![pipeline status](https://gitlab.com/Elyorbek00/hotelos/badges/main/pipeline.svg)](https://gitlab.com/Elyorbek00/hotelos/-/commits/main)
[![coverage report](https://gitlab.com/Elyorbek00/hotelos/badges/main/coverage.svg)](https://gitlab.com/Elyorbek00/hotelos/-/commits/main)
[![Latest Release](https://gitlab.com/Elyorbek00/hotelos/-/badges/release.svg)](https://gitlab.com/Elyorbek00/hotelos/-/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/python-3.12-3776AB.svg?logo=python&logoColor=white)](https://www.python.org/downloads/release/python-3120/)
[![Node 20](https://img.shields.io/badge/node-20-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/docker-compose-2496ED.svg?logo=docker&logoColor=white)](https://docs.docker.com/compose/)

</div>

---

## What is HotelOS?

**HotelOS is a complete back-of-house operating system for small and mid-sized hotels.** Front-desk check-ins, housekeeping queues, in-room ordering, maintenance tickets, billing, and live KPIs all live in one place — built as six independent microservices that talk to each other over RabbitMQ and stream updates to the staff dashboard in real time through WebSockets.

**Two frontends, one stack.** Staff get a full-featured React dashboard with role-based views (admin, manager, receptionist, housekeeping, kitchen, maintenance). Guests get a separate touch-optimized tablet app that lives in each room — they can browse the menu, place orders, request cleaning, and report issues without ever picking up a phone.

**Production-grade from day one.** Every service is Dockerized, instrumented with Prometheus metrics, dashboarded in Grafana, alerted on with Alertmanager rules, and gated through a multi-stage GitLab CI/CD pipeline that lints, tests, builds, runs end-to-end scenarios, and deploys. Eight BTEC-style integration scenarios run on every merge request — covering check-in fallback, race-safe concurrent bookings, full order lifecycle, critical-maintenance escalation, and billing.

---

## ✨ Features

- ✅ **Real-time dashboard** with live KPIs (active stays, occupancy, revenue, pending orders) updating through a WebSocket fan-out gateway
- ✅ **6 backend microservices** — `auth`, `reception`, `housekeeping`, `room_service`, `maintenance`, `ws_gateway` — coordinated via **RabbitMQ** domain events
- ✅ **Two frontend apps** — Staff Dashboard (React + Vite + Tailwind + shadcn/ui) and In-Room Guest Tablet (React + touch-optimized layout)
- ✅ **WebSocket live updates everywhere** — room status changes, new orders, maintenance issues, and check-ins push to every connected client in < 100 ms
- ✅ **Role-Based Access Control** with JWT refresh tokens, scoped API tokens for tablet devices, and per-route permission checks
- ✅ **8 BTEC test scenarios fully working** — automated end-to-end pytest suite that boots the entire stack and exercises the business flows
- ✅ **Production-ready operations** — Docker Compose for local dev, image registry deploys, Prometheus + Grafana monitoring, structured JSON logs, audit trails, alerting rules
- ✅ **Multi-language guest experience** — Uzbek, Russian, English UI with inline SVG flags (no emoji fallback issues on Windows kiosks)
- ✅ **WebRTC P2P voice calls** from the tablet to reception — no third-party service, fully local
- ✅ **Real-time notifications** with unread badge counter, per-notification dismissal, and audio alerts for new guest requests

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Staff Frontend** | ![React](https://img.shields.io/badge/-React-20232A?logo=react) ![TypeScript](https://img.shields.io/badge/-TypeScript-007ACC?logo=typescript&logoColor=white) ![Vite](https://img.shields.io/badge/-Vite-646CFF?logo=vite&logoColor=white) ![Tailwind](https://img.shields.io/badge/-Tailwind-06B6D4?logo=tailwindcss&logoColor=white) ![Zustand](https://img.shields.io/badge/-Zustand-000?logo=react&logoColor=white) ![ReactQuery](https://img.shields.io/badge/-React%20Query-FF4154?logo=reactquery&logoColor=white) |
| **Guest Tablet** | ![React](https://img.shields.io/badge/-React-20232A?logo=react) ![TypeScript](https://img.shields.io/badge/-TypeScript-007ACC?logo=typescript&logoColor=white) ![Vite](https://img.shields.io/badge/-Vite-646CFF?logo=vite&logoColor=white) ![Tailwind](https://img.shields.io/badge/-Tailwind-06B6D4?logo=tailwindcss&logoColor=white) |
| **Backend** | ![Python](https://img.shields.io/badge/-Python%203.12-3776AB?logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/-FastAPI-009688?logo=fastapi&logoColor=white) ![SQLAlchemy](https://img.shields.io/badge/-SQLAlchemy-D71F00) ![Pydantic](https://img.shields.io/badge/-Pydantic-E92063?logo=pydantic&logoColor=white) ![Alembic](https://img.shields.io/badge/-Alembic-6BA539) |
| **Data** | ![PostgreSQL](https://img.shields.io/badge/-PostgreSQL%2016-336791?logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/-Redis%207-DC382D?logo=redis&logoColor=white) ![RabbitMQ](https://img.shields.io/badge/-RabbitMQ%203.13-FF6600?logo=rabbitmq&logoColor=white) |
| **Real-time** | ![WebSocket](https://img.shields.io/badge/-WebSocket-010101?logo=socketdotio&logoColor=white) ![WebRTC](https://img.shields.io/badge/-WebRTC-333333?logo=webrtc&logoColor=white) |
| **Edge** | ![Nginx](https://img.shields.io/badge/-Nginx-009639?logo=nginx&logoColor=white) |
| **Observability** | ![Prometheus](https://img.shields.io/badge/-Prometheus-E6522C?logo=prometheus&logoColor=white) ![Grafana](https://img.shields.io/badge/-Grafana-F46800?logo=grafana&logoColor=white) ![structlog](https://img.shields.io/badge/-structlog-2C3E50) |
| **Packaging** | ![Docker](https://img.shields.io/badge/-Docker-2496ED?logo=docker&logoColor=white) ![Compose](https://img.shields.io/badge/-Compose-2496ED?logo=docker&logoColor=white) |
| **CI/CD** | ![GitLab CI](https://img.shields.io/badge/-GitLab%20CI-FC6D26?logo=gitlab&logoColor=white) ![pre--commit](https://img.shields.io/badge/-pre--commit-FAB040?logo=precommit&logoColor=white) |

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><strong>1. Dashboard — live KPIs</strong><br/><img src="docs/screenshots/01-dashboard.png" alt="Staff dashboard showing live KPIs: active stays, occupancy, revenue, pending orders"/></td>
    <td width="50%"><strong>2. Rooms grid — all floors</strong><br/><img src="docs/screenshots/02-rooms.png" alt="Rooms grid colored by status — available, occupied, cleaning, dirty, maintenance"/></td>
  </tr>
  <tr>
    <td><strong>3. Check-in flow</strong><br/><img src="docs/screenshots/03-checkin.png" alt="Check-in form with guest details and room-type selection"/></td>
    <td><strong>4. Housekeeping Kanban</strong><br/><img src="docs/screenshots/04-housekeeping.png" alt="Housekeeping kanban with dirty / cleaning / clean columns"/></td>
  </tr>
  <tr>
    <td><strong>5. Kitchen view — pending orders</strong><br/><img src="docs/screenshots/05-kitchen.png" alt="Kitchen dashboard listing pending and in-progress room-service orders"/></td>
    <td><strong>6. Maintenance panel</strong><br/><img src="docs/screenshots/06-maintenance.png" alt="Maintenance ticket board with severity tags and technician assignment"/></td>
  </tr>
  <tr>
    <td><strong>7. Settings — users & integrations</strong><br/><img src="docs/screenshots/07-settings.png" alt="Settings page with tabs for users, rooms, tariffs, menu, integrations, audit log"/></td>
    <td><strong>8. Guest tablet — menu</strong><br/><img src="docs/screenshots/08-tablet-menu.png" alt="In-room tablet showing the food and beverage menu with photos"/></td>
  </tr>
</table>

> Screenshots live in [`docs/screenshots/`](docs/screenshots/). If the PNGs aren't there yet, run `make screenshots` (planned) or take fresh ones from a live local stack.

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Clients
        Staff[Staff Browser]
        Tablet[In-room Tablet]
    end

    subgraph Edge
        Nginx[Nginx :80]
    end

    subgraph Frontends
        FE[Staff Dashboard]
        FEG[Guest Tablet]
    end

    subgraph Backend
        Auth[auth :8000]
        Recv[reception :8001]
        HK[housekeeping :8002]
        RS[room_service :8003]
        Mtn[maintenance :8004]
        WSG[ws_gateway :8005]
    end

    subgraph Infra
        PG[(PostgreSQL)]
        Redis[(Redis)]
        MQ[[RabbitMQ]]
    end

    Staff --> Nginx --> FE
    Tablet --> Nginx --> FEG
    Nginx -->|/api/*| Auth & Recv & HK & RS & Mtn
    Nginx -->|/ws| WSG

    Auth & Recv & HK & RS & Mtn --> PG
    Auth & Recv & HK & RS & Mtn -->|publish| MQ
    MQ -->|consume| Recv & HK & RS & Mtn & WSG
    WSG --> Redis
    WSG -.push.- Staff & Tablet
```

Full diagrams (event flows, ERD, sequence charts) are in **[ARCHITECTURE.md](ARCHITECTURE.md)**.

---

## 🚀 Get Started in 60 Seconds

```bash
git clone https://gitlab.com/Elyorbek00/hotelos.git
cd hotelos
cp .env.example .env
docker compose up -d
make seed                # load demo rooms, guests, menu, users
# open http://localhost — staff dashboard
# open http://localhost:5174 — in-room tablet
```

The first `docker compose up` builds 8 images and pulls Postgres/Redis/RabbitMQ. After the initial build (~3 min) subsequent starts are ~10 seconds.

For a non-Docker dev setup, see **[INSTALL.md](INSTALL.md)**.

---

## 🔐 Default Credentials

> ⚠️ **DEVELOPMENT ONLY.** Change every password before deploying anywhere reachable. Production deploys should remove the seeded demo users entirely — the seeder is gated behind `SEED_DEFAULT_USERS=true`.

| Role           | Username       | Password    | Can do |
|----------------|----------------|-------------|--------|
| Administrator  | `admin`        | `admin123`  | Full access — users, integrations, audit log, all data |
| Manager        | `manager`      | `pass123`   | All operational pages + audit log, no system settings |
| Receptionist   | `receptionist` | `pass123`   | Check-in, check-out, rooms, billing, guest requests |
| Housekeeping   | `cleaner`      | `pass123`   | Cleaning queue, mark clean/dirty |
| Kitchen        | `kitchen`      | `pass123`   | Orders queue (accept, start, ready, served) |
| Maintenance    | `technician`   | `pass123`   | Maintenance tickets, mark in-progress/resolved |

---

## 🌐 URLs

With the stack running on your machine:

| Service               | URL                            | Credentials                |
|-----------------------|--------------------------------|----------------------------|
| Staff frontend        | http://localhost               | seeded users above         |
| Guest tablet          | http://localhost:5174          | binds to room via `hos_*` token |
| Aggregated API docs   | http://localhost/api-docs      | —                          |
| `auth` Swagger        | http://localhost/api/auth/docs | —                          |
| `reception` Swagger   | http://localhost:8001/docs     | —                          |
| `housekeeping` Swagger| http://localhost:8002/docs     | —                          |
| `room_service` Swagger| http://localhost:8003/docs     | —                          |
| `maintenance` Swagger | http://localhost:8004/docs     | —                          |
| RabbitMQ UI           | http://localhost:15672         | `guest` / `guest`          |
| Grafana               | http://localhost:3001          | `admin` / `admin` (rotates on first login) |
| Prometheus            | http://localhost:9090          | —                          |

---

## 🧪 Test Scenarios

Eight end-to-end scenarios in [`backend/e2e/test_scenarios.py`](backend/e2e/test_scenarios.py) exercise the system through the real HTTP/WebSocket surface. Run them locally against a live stack:

```bash
docker compose up -d --wait
docker compose run --rm seed python -m seed.seed --reset
pytest backend/e2e/test_scenarios.py
```

| ID    | Scenario | What it proves |
|-------|----------|----------------|
| TS-01 | Floor preference fallback | Check-in falls back gracefully when the preferred floor is full |
| TS-02 | Check-out → dirty + invoice | Check-out moves the room to `dirty` and produces a billing record |
| TS-03 | Cleaning lifecycle | Housekeeping flow `dirty → cleaning → clean` updates everywhere |
| TS-04 | Full order lifecycle | Tablet order → kitchen accepts → in-progress → ready → served → billed |
| TS-05 | Critical maintenance | A critical issue is auto-assigned to the on-shift technician |
| TS-06 | Concurrent check-ins | Two simultaneous check-ins of the same type don't conflict |
| TS-07 | All suites occupied | Suite check-in when none available returns `409 Conflict`, not `500` |
| TS-08 | Invalid input | Bad `room_type` returns `422 Unprocessable Entity` with field details |

**Quick `curl` example — TS-01 (check-in):**

```bash
TOKEN=$(curl -s -X POST http://localhost/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq -r .access_token)

curl -X POST http://localhost/api/reception/checkin \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "full_name": "Anvar Karimov",
    "passport": "AB1234567",
    "phone": "+998901234567",
    "room_type": "double",
    "preferred_floor": 2
  }'
```

---

## 💻 Development

- **Setup (manual, no Docker):** [INSTALL.md](INSTALL.md)
- **Contribution guide:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Architecture deep-dive:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Version history:** [CHANGELOG.md](CHANGELOG.md)
- **Demo video script:** [DEMO_VIDEO_SCRIPT.md](DEMO_VIDEO_SCRIPT.md)
- **CI secrets reference:** [SECRETS.md](SECRETS.md)

**Common commands:**

```bash
make up          # start the stack (background, --build)
make dev         # start with hot reload (frontend + backend)
make down        # stop and remove containers
make logs        # tail logs from all services
make migrate     # run alembic upgrade head in every backend
make seed        # idempotent demo data
make test        # unit tests (per-service)
make test-e2e    # full stack end-to-end scenarios
make lint        # ruff + black + prettier + eslint
```

---

## 🤝 Contributing

Bug reports, feature requests, and merge requests welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for branching strategy, commit conventions, and the MR checklist.

---

## 📄 License

Released under the [MIT License](LICENSE). Free for commercial and personal use.
