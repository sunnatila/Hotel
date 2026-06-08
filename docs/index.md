# HotelOS

A modular, container-native hotel-operations platform built around six FastAPI
microservices, a staff-facing React frontend, and an in-room guest tablet UI.

## Quick start

```bash
git clone https://gitlab.com/<group>/hotelos.git
cd hotelos
cp .env.example .env
docker compose up -d
```

The stack comes up on:

| Service       | URL                          |
|---------------|------------------------------|
| Staff UI      | http://localhost             |
| Guest tablet  | http://localhost:5174        |
| Prometheus    | http://localhost:9090        |
| Grafana       | http://localhost:3001        |

## Next steps

- [Architecture](architecture.md) — system diagram, service boundaries, event flow
- [Development](development.md) — local dev loop, migrations, tests
- [Operations](operations.md) — deploy, observability, runbooks
