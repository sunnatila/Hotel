# Operations

## Observability

- **Prometheus** — `http://<host>:9090` — scrapes every service's `/metrics`
  endpoint plus self.
- **Grafana** — `http://<host>:3001` — provisioned dashboards:
  - HotelOS Overview
  - Kitchen & Orders
  - Maintenance & Housekeeping
- **Alerts** — defined in `infra/prometheus/rules/hotelos.alerts.yml`
  (6 rules: ServiceDown, HighErrorRate, SlowResponse, CriticalMaintenanceOpen,
  NoWebSocketConnections, OrderBacklog).

## Deploy

CI deploys are gated as manual jobs:

- **Staging** — triggered from any commit on `main`. Pushes the repo via
  `rsync` and runs `docker compose up -d` on `$STAGING_HOST`.
- **Production** — triggered from any git tag (`v*`). Same flow against
  `$PROD_HOST`.

Required CI variables: `STAGING_HOST`, `STAGING_USER`, `SSH_PRIVATE_KEY`,
`PROD_HOST`, `PROD_USER`, `SSH_PRIVATE_KEY_PROD`, `POSTGRES_PASSWORD`,
`JWT_SECRET`. All credentials should be marked **masked** and **protected**.

## Rollback

```bash
ssh deploy@<host>
cd /opt/hotelos
docker compose pull <service>:<previous-sha>
docker compose up -d <service>
```
