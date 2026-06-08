# Architecture

> A technical deep-dive into HotelOS — services, events, data model, and the
> decisions behind them. For a 60-second tour of the project, see
> [README.md](README.md).

---

## Table of contents

1. [System overview](#1-system-overview)
2. [Services](#2-services)
3. [Event flows](#3-event-flows)
4. [Database ERD](#4-database-erd)
5. [Folder structure](#5-folder-structure)
6. [Decision log](#6-decision-log)
7. [Scalability](#7-scalability)
8. [Security](#8-security)
9. [Observability](#9-observability)

---

## 1. System overview

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        Browser[Staff browser]
        Tablet[Guest tablet]
    end

    subgraph Edge["Edge"]
        Nginx[Nginx :80]
    end

    subgraph FE["Frontends"]
        FEstaff[Staff Dashboard<br/>React + Vite]
        FEguest[Guest Tablet<br/>React + Vite]
    end

    subgraph BE["Backend microservices"]
        Auth[auth :8000<br/>JWT, RBAC, audit]
        Reception[reception :8001<br/>check-in/out, rooms]
        Housekeeping[housekeeping :8002<br/>cleaning queue]
        RoomService[room_service :8003<br/>orders, menu]
        Maintenance[maintenance :8004<br/>tickets, technicians]
        WSGateway[ws_gateway :8005<br/>real-time fan-out]
    end

    subgraph Data["Data plane"]
        PG[(PostgreSQL 16)]
        Redis[(Redis 7)]
        MQ[[RabbitMQ 3.13]]
    end

    subgraph Obs["Observability"]
        Prom[Prometheus]
        Graf[Grafana]
    end

    Browser --> Nginx
    Tablet --> Nginx
    Nginx -->|/| FEstaff
    Nginx -->|/tablet| FEguest
    Nginx -->|/api/auth/*| Auth
    Nginx -->|/api/reception/*| Reception
    Nginx -->|/api/housekeeping/*| Housekeeping
    Nginx -->|/api/orders/*| RoomService
    Nginx -->|/api/maintenance/*| Maintenance
    Nginx -->|/ws| WSGateway

    Auth & Reception & Housekeeping & RoomService & Maintenance --> PG
    Auth & Reception & Housekeeping & RoomService & Maintenance -->|publish| MQ
    MQ -->|consume| Reception & Housekeeping & RoomService & Maintenance & WSGateway
    WSGateway --> Redis
    WSGateway -.push.- Browser
    WSGateway -.push.- Tablet

    Prom -.scrape.-> Auth & Reception & Housekeeping & RoomService & Maintenance & WSGateway
    Graf --> Prom
```

---

## 2. Services

| Service | Port | Owns | Listens to |
|---|---|---|---|
| `auth` | 8000 | `users`, `audit_log`, API tokens, integrations | — |
| `reception` | 8001 | `rooms`, `guests`, `stays`, `invoices` | `cleaning.completed`, `order.served`, `maintenance.resolved` |
| `housekeeping` | 8002 | `cleaners`, `cleaning_logs` | `stay.checked_out`, `stay.checked_in` |
| `room_service` | 8003 | `menu_items`, `orders`, `order_items` | `stay.checked_out` (cancel pending orders) |
| `maintenance` | 8004 | `technicians`, `maintenance_requests` | `stay.checked_in` (warn on flagged rooms) |
| `ws_gateway` | 8005 | nothing — stateless | every domain event → fan-out to clients |

All services use the same `hotelos_shared` package (`backend/shared/`) for:

- DB session + async engine
- Event bus (publish + consume helpers around `aio-pika`)
- Auth (JWT verify, RBAC dependency, password hashing)
- Logging (structlog JSON), metrics (Prometheus instrumentator + custom histograms)
- Configuration (Pydantic settings)

Each service owns its tables and is the only writer; cross-service reads happen via events, not direct DB joins.

---

## 3. Event flows

### 3.1 Check-in

```mermaid
sequenceDiagram
    autonumber
    participant FE as Staff frontend
    participant R as reception
    participant DB as PostgreSQL
    participant MQ as RabbitMQ
    participant HK as housekeeping
    participant Mtn as maintenance
    participant WS as ws_gateway

    FE->>R: POST /api/reception/checkin
    R->>R: room_assignment algorithm<br/>(preferred floor → fallback)
    R->>DB: INSERT guest, INSERT stay,<br/>UPDATE room.status='occupied'
    R->>MQ: publish stay.checked_in
    R-->>FE: 201 {stay_id, room_no}
    par fan-out
        MQ->>HK: stay.checked_in
        HK->>HK: prime cleaning slot for check-out day
    and
        MQ->>Mtn: stay.checked_in
        Mtn->>Mtn: warn if room has open issues
    and
        MQ->>WS: stay.checked_in
        WS-->>FE: push room.updated, dashboard.tick
    end
```

### 3.2 Check-out (with billing)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Staff frontend
    participant R as reception
    participant DB as PostgreSQL
    participant MQ as RabbitMQ
    participant HK as housekeeping
    participant WS as ws_gateway

    FE->>R: POST /api/reception/checkout/{stay_id}
    R->>R: billing algorithm<br/>(nights × rate + orders − discounts)
    R->>DB: INSERT invoice, UPDATE stay.status='checked_out',<br/>UPDATE room.status='dirty'
    R->>MQ: publish stay.checked_out
    R-->>FE: 200 {invoice}
    par
        MQ->>HK: stay.checked_out
        HK->>DB: INSERT cleaning_log(status='pending')
    and
        MQ->>WS: stay.checked_out, room.updated
        WS-->>FE: push invoice, room dirty
    end
```

### 3.3 Order lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant T as Guest tablet
    participant RS as room_service
    participant DB as PostgreSQL
    participant MQ as RabbitMQ
    participant K as Kitchen view (staff FE)
    participant Recv as reception
    participant WS as ws_gateway

    T->>RS: POST /api/orders (Bearer hos_*)
    RS->>DB: INSERT order(status='pending'), order_items
    RS->>MQ: publish order.created
    RS-->>T: 201 {order_id}
    MQ->>WS: order.created
    WS-->>K: push new order (sound + badge)

    K->>RS: PATCH /api/orders/{id} {status='accepted'}
    RS->>MQ: order.status_changed
    MQ->>WS: → push to tablet ("Order accepted")

    Note over K,RS: chef marks in_progress → ready → served

    RS->>MQ: order.served
    MQ->>Recv: add to current stay's bill
    MQ->>WS: → tablet shows "Enjoy your meal"
```

### 3.4 Maintenance request

```mermaid
sequenceDiagram
    autonumber
    participant Src as Guest tablet / Staff FE
    participant Mtn as maintenance
    participant DB as PostgreSQL
    participant MQ as RabbitMQ
    participant Tech as Technician (staff FE)
    participant WS as ws_gateway

    Src->>Mtn: POST /api/maintenance {urgency, description}
    Mtn->>Mtn: if urgency=='critical' →<br/>auto-assign on-shift technician
    Mtn->>DB: INSERT maintenance_request
    Mtn->>MQ: publish maintenance.created
    Mtn-->>Src: 201 {ticket_id}
    MQ->>WS: maintenance.created
    WS-->>Tech: push (sound + red badge if critical)

    Tech->>Mtn: PATCH /api/maintenance/{id} {status='in_progress'}
    Tech->>Mtn: PATCH /api/maintenance/{id} {status='resolved'}
    Mtn->>MQ: maintenance.resolved
    MQ->>WS: → dashboard tick, room flag cleared
```

---

## 4. Database ERD

```mermaid
erDiagram
    USERS ||--o{ AUDIT_LOG : "writes"
    USERS ||--o{ API_TOKENS : "owns"

    ROOMS ||--o{ STAYS : "hosts"
    ROOMS ||--o{ CLEANING_LOGS : "queued for"
    ROOMS ||--o{ MAINTENANCE_REQUESTS : "reported on"

    GUESTS ||--o{ STAYS : "books"
    STAYS ||--o{ ORDERS : "places"
    STAYS ||--|| INVOICES : "billed"

    MENU_ITEMS ||--o{ ORDER_ITEMS : "menu_item_id"
    ORDERS ||--o{ ORDER_ITEMS : "contains"

    CLEANERS ||--o{ CLEANING_LOGS : "assigned"
    TECHNICIANS ||--o{ MAINTENANCE_REQUESTS : "assigned"

    USERS {
        int id PK
        string username UK
        string password_hash
        enum role
        string full_name
        bool active
    }
    ROOMS {
        int number PK
        int floor
        enum type
        decimal nightly_rate
        enum proximity
        enum status
    }
    GUESTS {
        int id PK
        string full_name
        string passport
        string phone
    }
    STAYS {
        int id PK
        int guest_id FK
        int room_number FK
        timestamp check_in_at
        timestamp check_out_at
        enum status
    }
    INVOICES {
        int id PK
        int stay_id FK
        decimal total
        decimal room_charge
        decimal orders_charge
        decimal discount
        timestamp issued_at
    }
    ORDERS {
        int id PK
        int stay_id FK
        enum status
        decimal total
        timestamp created_at
    }
    ORDER_ITEMS {
        int id PK
        int order_id FK
        int menu_item_id FK
        int quantity
        decimal unit_price
    }
    MENU_ITEMS {
        int id PK
        string name
        string category
        decimal price
        string description
        string image_url
    }
    CLEANING_LOGS {
        int id PK
        int room_number FK
        int cleaner_id FK
        enum status
        timestamp started_at
        timestamp finished_at
    }
    CLEANERS {
        int id PK
        string full_name
        bool on_shift
    }
    MAINTENANCE_REQUESTS {
        int id PK
        int room_number FK
        int technician_id FK
        enum urgency
        enum status
        string description
        timestamp created_at
    }
    TECHNICIANS {
        int id PK
        string full_name
        string specialty
        bool on_shift
    }
    AUDIT_LOG {
        int id PK
        int user_id FK
        string action
        string resource
        json payload
        timestamp created_at
    }
    API_TOKENS {
        int id PK
        int user_id FK
        string prefix
        string hashed_secret
        string scopes
        timestamp expires_at
    }
```

---

## 5. Folder structure

```
hotelos/
├── backend/
│   ├── auth/                 # users, JWT, RBAC, audit, integrations
│   ├── reception/            # rooms, guests, stays, billing
│   ├── housekeeping/         # cleaners, cleaning queue
│   ├── room_service/         # menu, orders
│   ├── maintenance/          # technicians, tickets
│   ├── ws_gateway/           # WebSocket fan-out
│   ├── shared/               # hotelos_shared/ — DB, events, auth, logging, metrics
│   ├── seed/                 # idempotent demo-data seeder
│   └── e2e/                  # pytest scenarios that drive the live stack
├── frontend/                 # Staff dashboard (React + Vite + Tailwind + shadcn)
├── frontend-guest/           # In-room tablet (React + Vite)
├── infra/
│   ├── nginx/                # reverse-proxy config
│   ├── prometheus/           # prometheus.yml + alert rules
│   ├── grafana/              # provisioned datasources + dashboards
│   └── postgres/             # init.sql
├── docs/                     # MkDocs source (rendered by `pages` CI job)
├── .gitlab/                  # MR + issue templates
├── docker-compose.yml        # main stack
├── docker-compose.dev.yml    # hot-reload overrides
├── Makefile                  # task runner
├── .gitlab-ci.yml            # pipeline
├── .pre-commit-config.yaml   # local hooks
└── README.md / ARCHITECTURE.md / INSTALL.md / CONTRIBUTING.md
```

---

## 6. Decision log

| Decision | Why |
|---|---|
| **Microservices over monolith** | Each domain (rooms, orders, maintenance) deploys, scales, and fails independently. A jammed kitchen queue must not block check-ins. |
| **RabbitMQ for events** | Durable, broker-side fan-out; easy local dev (`docker run rabbitmq`); battle-tested AMQP semantics. Kafka would be overkill for ~10 events/s. |
| **FastAPI** | Pydantic gives free OpenAPI + request validation; async-first matches the WebSocket gateway; ecosystem (`aio-pika`, `httpx`, `SQLAlchemy 2`) all async. |
| **React + shadcn/ui** | shadcn ships unstyled accessible primitives you own — no version lock-in, no opinion fights with the design. Tailwind keeps the bundle small. |
| **Separate guest app** | The in-room tablet has a totally different threat model (anonymous device, scoped token) and UX (touch, kiosk-locked). Sharing a frontend would couple unrelated lifecycles. |
| **GitLab over GitHub** | Single product for repo + CI + Container Registry + Pages + Issues + Wiki — no GH Actions + DockerHub + Vercel sprawl. |
| **PostgreSQL one DB, schema-per-service** | Operationally cheap for a small hotel; later step is splitting to per-service databases once a service shows lock contention. |
| **structlog + JSON logs** | Aggregator-friendly out of the box; key/value pairs survive grep + jq without a parser. |

---

## 7. Scalability

- **Horizontal scaling per service.** Each service is stateless behind Postgres + Redis, so `docker compose up --scale reception=3` works; Nginx load-balances by simple round-robin. Producer-side idempotency keys protect against duplicate publishes during deploy.
- **Broker partitioning.** RabbitMQ queues are partitioned by `routing_key = <service>.<event_name>`. Hot queues (e.g. `ws_gateway.fanout`) can be sharded by adding consumer instances with `prefetch=1` for fair work distribution.
- **Redis cluster.** The WS gateway uses Redis pub/sub for cross-instance fan-out. Moving to Redis Cluster mode requires only swapping the connection URL — the pub/sub primitives are cluster-safe.
- **Database read replicas.** SQLAlchemy is configured with separate read/write engines; read endpoints (e.g. `GET /api/reception/rooms`) can be routed to a replica without code changes.
- **CDN for the frontends.** Both Vite builds produce hashed, immutable assets — deploy `frontend/dist/` and `frontend-guest/dist/` behind a CDN with year-long cache headers.

---

## 8. Security

### JWT flow

1. Client `POST /api/auth/login` with username + password.
2. Auth verifies hash with `bcrypt`, issues:
   - **access token** — 15 min, signed `HS256`, payload `{sub, role, exp}`
   - **refresh token** — 7 days, stored in `HttpOnly; Secure; SameSite=Strict` cookie
3. Every request carries `Authorization: Bearer <access>`. Services share `JWT_SECRET` via `hotelos_shared.auth` and verify locally — no auth round-trip per call.
4. On 401, frontend silently calls `POST /api/auth/refresh` (cookie sent automatically) and replays the request.

### RBAC matrix

| Endpoint group | admin | manager | receptionist | housekeeping | kitchen | maintenance |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `/api/auth/users` (CRUD) | ✅ | — | — | — | — | — |
| `/api/admin/integrations` | ✅ | — | — | — | — | — |
| `/api/admin/audit-log` | ✅ | ✅ | — | — | — | — |
| `/api/reception/*` | ✅ | ✅ | ✅ | — | — | — |
| `/api/housekeeping/*` | ✅ | ✅ | — | ✅ | — | — |
| `/api/orders/*` (write) | ✅ | ✅ | — | — | ✅ | — |
| `/api/maintenance/*` | ✅ | ✅ | — | — | — | ✅ |
| Guest tablet (`hos_*` scoped tokens) | — | — | — | — | — | — |

### Input validation

Every request body is a Pydantic model — bad input becomes a `422` with a precise field path. Path/query params are coerced and bounded (`Field(ge=1, le=10000)`). SQL is parameterized exclusively via SQLAlchemy 2 — no f-string concatenation.

### WebSocket sanitization

The WS gateway never echoes raw client input. Every push payload is built server-side from a typed event schema; the only message shape clients can send is `{type: "subscribe", channel: ...}` which is validated against a closed allowlist.

### Tablet token security

In-room tablets bind on first use with an admin-issued `hos_*` token (visible once at creation, stored hashed). Tokens are scope-locked (`scope: tablet`), can be revoked instantly from Settings → Integrations, and are rate-limited per device per minute.

---

## 9. Observability

### Metrics catalog (`hotelos_shared.metrics`)

| Metric | Type | Labels | Where |
|---|---|---|---|
| `hotelos_http_requests_total` | Counter | `method`, `handler`, `status` | every service (Instrumentator) |
| `hotelos_http_request_duration_seconds` | Histogram | `method`, `handler` | every service |
| `hotelos_events_published_total` | Counter | `event_name`, `service` | every publisher |
| `hotelos_events_consumed_total` | Counter | `event_name`, `service` | every consumer |
| `hotelos_algorithm_duration_seconds` | Histogram | `algorithm` (`room_assignment`, `billing`) | reception |
| `hotelos_check_in_total` | Counter | `result` (`success`, `failed`) | reception |
| `hotelos_active_stays` | Gauge | — | reception |
| `hotelos_active_websocket_connections` | Gauge | — | ws_gateway |

### Useful PromQL

```promql
# Per-second event rate by name (Grafana → Overview)
sum by (event_name) (rate(hotelos_events_published_total[1m]))

# p95 API latency by service
histogram_quantile(0.95,
  sum by (job, le) (rate(hotelos_http_request_duration_seconds_bucket[5m])))

# Check-in success rate (5 min)
sum(rate(hotelos_check_in_total{result="success"}[5m])) /
  clamp_min(sum(rate(hotelos_check_in_total[5m])), 1e-9)
```

### Log queries (structlog JSON)

Every log line is a single JSON object with `service`, `level`, `event`, `timestamp` and arbitrary structured fields. Pipe `docker compose logs <svc> --no-color` through `jq`:

```bash
# All check-in failures in the last hour
docker compose logs reception --since 1h --no-color \
  | jq -c 'select(.event == "checkin_failed")'

# Slow algorithm runs (> 100 ms)
docker compose logs reception --no-color \
  | jq -c 'select(.algorithm and (.duration_ms > 100))'
```

### Alerts (`infra/prometheus/rules/hotelos.alerts.yml`)

| Alert | Severity | Condition |
|---|---|---|
| `ServiceDown` | critical | `up == 0` for any backend service > 1 min |
| `HighErrorRate` | warning | `> 5%` of HTTP responses are 5xx over 5 min |
| `SlowResponse` | warning | p95 latency `> 2 s` for 10 min |
| `CriticalMaintenanceOpen` | critical | a `critical` maintenance ticket is open `> 30 min` |
| `NoWebSocketConnections` | warning | `hotelos_active_websocket_connections == 0` for 5 min (probably broken fan-out) |
| `OrderBacklog` | warning | `> 10` orders stuck in `pending` for `> 15 min` |
