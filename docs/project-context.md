---
project: hotelos
version: 1.0.0
last_updated: 2026-06-08
sections_completed: [overview, stack, structure, backend-rules, frontend-rules, events, testing, conventions]
---

# HotelOS — Project Context for AI Agents

> Critical implementation rules and patterns. Read this before writing any code.

---

## 1. What This Project Is

**HotelOS** is a real-time hotel management system — a production-grade monorepo with:
- 6 Python/FastAPI microservices (backend)
- 2 React/TypeScript/Vite frontends (staff dashboard + guest tablet)
- Event bus via RabbitMQ, Redis, PostgreSQL 16, MinIO
- Docker Compose for local dev, GitLab CI for CI/CD

---

## 2. Exact Technology Versions

| Component | Version |
|---|---|
| Python | 3.12 |
| FastAPI | >=0.115 |
| SQLAlchemy | >=2.0 (async mode) |
| Pydantic | >=2.9 (v2 API — no v1 compat) |
| Alembic | >=1.13 |
| aio-pika | >=9.5 |
| Redis client | >=5.0 |
| pytest | >=8.0 |
| pytest-asyncio | >=0.24 |
| React | 18.3.x |
| TypeScript | 5.6.x |
| Vite | 5.4.x |
| Vitest | 2.1.x |
| TanStack Query | v5 (^5.59) |
| Zustand | 4.5.x |
| Tailwind CSS | 3.4.x |
| shadcn/ui | (Radix UI based) |
| react-hook-form | 7.x + zod 3.x |
| axios | 1.7.x |

---

## 3. Monorepo Structure

```
backend/
  auth/          # :8000 — JWT, RBAC, users, audit log, API tokens, rate limiting
  reception/     # :8001 — check-in/out, room assignment, guests, billing, invoices
  housekeeping/  # :8002 — cleaning queue, room status transitions
  room_service/  # :8003 — F&B menu, orders lifecycle
  maintenance/   # :8004 — issue tickets, technician assignment, MinIO photos
  ws_gateway/    # :8005 — WebSocket fan-out (stateless), Redis pub/sub
  shared/        # hotelos_shared — DB, broker, auth, logging, metrics (shared package)
  e2e/           # 8 pytest E2E scenarios (boots real Docker stack)
  seed/          # demo data seeder

frontend/        # Staff dashboard
  src/
    api/         # Plain async functions using apiClient (axios) — NOT React Query hooks
    components/  # Feature folders: dashboard/, rooms/, housekeeping/, orders/, maintenance/, settings/, ui/, common/, layout/
    hooks/       # use-websocket.ts, use-notifications.ts, use-auth.ts, use-rooms.ts, etc.
    lib/         # api-client.ts (axios instance), ws-client.ts
    pages/       # Route-level page components
    stores/      # Zustand stores: auth-store.ts, cleaning-store.ts, events-store.ts, ui-store.ts, unread-store.ts
    types/       # domain.ts — TypeScript mirror of backend domain models

frontend_guest/  # Guest tablet (touch-optimized, no shadcn/ui)
  src/
    components/  # menu, cart, requests, voice call (WebRTC)
    hooks/       # Same pattern as frontend

docs/            # MkDocs docs site
infra/
  postgres/      # init.sql
  nginx/         # nginx.conf
  monitoring/    # Prometheus, Grafana dashboards, Alertmanager
```

---

## 4. Backend — Critical Implementation Rules

### 4.1 Always start Python files with

```python
from __future__ import annotations
```

This is required in every `.py` file across the backend.

### 4.2 Async everywhere

- All DB operations use `AsyncSession` from SQLAlchemy async
- All broker operations are async (aio-pika)
- FastAPI endpoints are `async def`
- Use `await` — never sync DB calls inside async contexts

### 4.3 Pydantic v2 API only

```python
# ✅ Correct
model.model_dump(mode="json")
Model.model_validate(obj)

# ❌ Wrong (v1 API)
model.dict()
Model.parse_obj(obj)
```

### 4.4 Dependency injection pattern

```python
# DB session
from hotelos_shared.db import get_db
db: AsyncSession = Depends(get_db)

# Current user (auth guard)
from hotelos_shared.auth import get_current_user
user: User = Depends(get_current_user)

# Broker (from request state, not Depends)
from app.dependencies import get_broker
broker = get_broker(request)
```

### 4.5 Logging — always structured

```python
from hotelos_shared.logging import get_logger
logger = get_logger("service.module")

# ✅ Correct — keyword args only
logger.info("event_name", key=value, other=thing)

# ❌ Wrong — no f-strings, no positional args
logger.info(f"User {username} logged in")
```

### 4.6 FastAPI router pattern

```python
router = APIRouter(prefix="/api/{service_name}", tags=["Tag Name"])

@router.post(
    "/resource",
    response_model=ResponseSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Human-readable summary",
    responses={409: {"description": "Conflict"}, 422: {...}},
)
async def handler(
    payload: RequestSchema,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ResponseSchema:
```

### 4.7 Ruff lint rules (line-length 100, py312)

- `B008` is suppressed for FastAPI `Depends()`, `Query()`, `Path()`, `Body()`, `Header()`, `Cookie()`, `Form()`, `File()`, `Security()` — these are safe as defaults
- `select = ["E", "F", "I", "UP", "B"]`

### 4.8 Build system: hatchling

Every service has its own `pyproject.toml`. Install with:
```bash
pip install -e .  # from backend/<service>/
```

The shared package (`hotelos_shared`) must be installed first:
```bash
pip install -e backend/shared/
```

### 4.9 Alembic migrations

Migrations live in `backend/shared/alembic/`. The shared package owns the schema — only one set of migrations for all services. Run:
```bash
make migrate  # runs alembic upgrade head
```

### 4.10 Room assignment — key invariant

`backend/reception/app/algorithms/room_assignment.py` uses `SELECT ... FOR UPDATE` to lock candidate rows. This is intentional — two simultaneous check-ins must never grab the same room. Do not remove the lock.

### 4.11 Billing — use Decimal, not float

`backend/reception/app/algorithms/billing.py` — all monetary values are `Decimal`. Tax rate is 12% (`Decimal("0.12")`). Never use `float` for money.

---

## 5. Frontend — Critical Implementation Rules

### 5.1 TypeScript strict mode

`tsconfig.json` has:
```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true
}
```
Every variable and parameter must be used. No implicit `any`.

### 5.2 Import alias

```typescript
// ✅ Always use @/ alias
import { apiClient } from "@/lib/api-client";
import type { Room } from "@/types/domain";

// ❌ Never relative from src/
import { apiClient } from "../../lib/api-client";
```

### 5.3 API layer — plain async functions, not hooks

Files in `frontend/src/api/` export plain async functions using `apiClient` directly. React Query hooks that call these functions live in `frontend/src/hooks/` or inline in components.

```typescript
// src/api/rooms.ts — plain function
export async function getRooms(): Promise<Room[]> {
  const { data } = await apiClient.get<Room[]>("/reception/rooms");
  return data;
}

// In component or hook — wrap with useQuery
const { data } = useQuery({ queryKey: ["rooms"], queryFn: getRooms });
```

### 5.4 API client (axios)

- Single instance: `src/lib/api-client.ts`
- `baseURL` defaults to `/api` (proxied by Nginx)
- Request interceptor attaches `Authorization: Bearer {token}` from `useAuthStore`
- Response interceptor: 401 → call `logout()` and redirect to `/login`
- Never create a second axios instance — always import `apiClient`

### 5.5 Auth store (Zustand + persist)

```typescript
import { useAuthStore } from "@/stores/auth-store";

// ✅ Access state
const { user, token } = useAuthStore();

// ✅ Actions
useAuthStore.getState().login(user, token, refreshToken);
useAuthStore.getState().logout();
useAuthStore.getState().setToken(newToken);
```

`wsStatus` is NOT persisted — it's transient (memory only).

### 5.6 Domain types

All types mirror the backend models exactly. They live in `src/types/domain.ts`. When adding a new backend field, update this file too. All enums are string unions (not TypeScript enums).

### 5.7 Component file naming

- Components: `PascalCase.tsx` (e.g. `RoomCard.tsx`, `CheckInForm.tsx`)
- Hooks: `use-kebab-case.ts` (e.g. `use-websocket.ts`, `use-rooms.ts`)
- API files: `kebab-case.ts` (e.g. `api/rooms.ts`, `api/orders.ts`)
- Stores: `kebab-case-store.ts` (e.g. `auth-store.ts`)

### 5.8 Forms: react-hook-form + zod

```typescript
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const schema = z.object({ ... });
type FormData = z.infer<typeof schema>;

const form = useForm<FormData>({ resolver: zodResolver(schema) });
```

### 5.9 React Query v5 syntax

```typescript
// ✅ v5 API
const { data } = useQuery({ queryKey: ["rooms"], queryFn: getRooms });
const mutation = useMutation({ mutationFn: createRoom });

// ❌ v3/v4 API (removed in v5)
useQuery(["rooms"], getRooms);
```

### 5.10 i18n (staff frontend)

- Multi-language: English, Russian, Uzbek
- Uses `react-i18next` with `i18next`
- Language detector: `i18next-browser-languagedetector`
- Guest tablet uses inline SVG flags (not emoji) for language switcher

---

## 6. Event Bus — Domain Events

### 6.1 Exchange

```
Exchange: hotelos.events (topic, durable)
Queue naming: {service_name}.{event_name}
```

### 6.2 Canonical event names (from `hotelos_shared.events.EventName`)

| EventName value | Published by |
|---|---|
| `guest.checked_in` | reception |
| `guest.checked_out` | reception |
| `room.status_changed` | reception |
| `room.cleaning_started` | housekeeping |
| `room.cleaned` | housekeeping |
| `order.received` | room_service |
| `order.status_changed` | room_service |
| `order.delivered` | room_service |
| `maintenance.requested` | maintenance |
| `maintenance.assigned` | maintenance |
| `maintenance.resolved` | maintenance |
| `service.requested` | reception |

### 6.3 Publishing pattern

```python
from hotelos_shared.broker import BrokerClient
from hotelos_shared.events import EventName, GuestCheckedIn

await broker.publish(EventName.GUEST_CHECKED_IN, GuestCheckedIn(
    guest_id=guest.id,
    room_id=room.id,
    stay_id=stay.id,
    room_number=room.number,
))
```

### 6.4 ws_gateway fan-out

- Subscribes to ALL events
- Does NOT write to DB
- Uses Redis as connection registry (horizontal scaling possible)
- Every event received → pushed to all connected WebSocket clients

---

## 7. Testing Rules

### 7.1 Backend — pytest with asyncio

```toml
# pyproject.toml per service
[tool.pytest.ini_options]
asyncio_mode = "auto"  # no @pytest.mark.asyncio needed
testpaths = ["app/tests"]
```

### 7.2 FakeBroker — never mock the real broker in unit tests

```python
# conftest.py — use FakeBroker, not Mock
class FakeBroker:
    def __init__(self): self.published: list[BaseEvent] = []
    async def publish(self, event_name, payload) -> BaseEvent: ...
    async def connect(self, *args, **kwargs) -> None: ...
    async def close(self) -> None: ...
    async def subscribe(self, event_name, handler) -> None: ...
```

### 7.3 DB teardown — TRUNCATE with RESTART IDENTITY CASCADE

```python
_TRUNCATE = text(
    "TRUNCATE invoices, order_items, orders, cleaning_logs, "
    "maintenance_requests, stays, guests, rooms, audit_logs "
    "RESTART IDENTITY CASCADE"
)
# Applied before every test via conftest fixture
```

### 7.4 Test DB

Tests run against `*_test` database (never the production DB). The `to_test_url()` helper in `hotelos_shared.db` converts the URL. Use `NullPool` so connections bind to the test's event loop.

### 7.5 E2E tests

`backend/e2e/test_scenarios.py` — runs against the LIVE Docker stack. Must `docker compose up -d --wait` first. Tests use real HTTP calls (httpx) against `http://localhost`.

### 7.6 Frontend tests

Vitest, environment: `node`, test files match `src/**/*.{test,spec}.{ts,tsx}`.

---

## 8. Code Conventions

### 8.1 No direct inter-service HTTP calls

Services communicate ONLY via RabbitMQ events. No `httpx.get("http://housekeeping:8002/...")` from another service.

### 8.2 Each service owns its tables

Housekeeping doesn't query rooms table directly — it gets room info from events. This is critical for separation of concerns.

### 8.3 `hotelos_shared` is the single source of truth

- DB models: `hotelos_shared.models`
- Enums: `hotelos_shared.enums`
- Events: `hotelos_shared.events`
- Config: `hotelos_shared.config` (Pydantic Settings)

Do not duplicate these in individual services.

### 8.4 Metrics — use existing histograms

```python
from hotelos_shared.metrics import ACTIVE_STAYS, CHECK_IN_TOTAL, time_algorithm

with time_algorithm("room_assignment"):
    room = await assign_room(...)

CHECK_IN_TOTAL.labels(result="success").inc()
```

### 8.5 Health endpoint — every service

```python
@app.get("/health", tags=["ops"])
async def health() -> dict:
    from hotelos_shared.health import health_status
    return await health_status(settings.SERVICE_NAME)
```

### 8.6 Rate limiting (auth service only)

`slowapi` with `@limiter.limit(settings.LOGIN_RATE_LIMIT)` decorator. 5 req/min per IP for login endpoint.

---

## 9. Running the Stack

```bash
# Full stack (first run builds images, ~3 min)
docker compose up -d

# With seed data
make seed

# URLs
# Staff dashboard: http://localhost
# Guest tablet:    http://localhost:5174
# API docs:        http://localhost/api-docs
# RabbitMQ:        http://localhost:15672 (hotelos/hotelos)
# Grafana:         http://localhost:3001   (admin/admin)
# Prometheus:      http://localhost:9090
# MinIO:           http://localhost:9001

# Dev credentials
admin / admin123
manager / pass123
receptionist / pass123
cleaner / pass123
kitchen / pass123
technician / pass123
```

---

## 10. CI/CD (GitLab CI)

Pipeline stages: `lint` → `test` → `build` → `e2e` → `deploy`

- Lint: ruff + black (backend), tsc (frontend)
- Test: per-service pytest with coverage
- Build: Docker images pushed to GitLab registry
- E2E: boots full stack, runs `backend/e2e/test_scenarios.py`
- Deploy: pulls images to target environment
