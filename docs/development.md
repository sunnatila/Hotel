# Development

## Backend

```bash
cd backend/<service>
pip install -e .
alembic upgrade head
uvicorn app.main:app --reload --port 800x
```

## Frontend

```bash
cd frontend          # or frontend-guest
npm ci
npm run dev
```

## Tests

```bash
pytest backend/<service>      # unit
docker compose up -d
pytest backend/e2e            # end-to-end scenarios
```

## Pre-commit

```bash
pip install pre-commit
pre-commit install
pre-commit run --all-files
```
