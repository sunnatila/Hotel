# Multi-stage build for the HotelOS Housekeeping service.
# Build context is ./backend so the local `shared` package is available.

# ---- Builder -------------------------------------------------------------
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build
COPY shared ./shared
COPY housekeeping ./housekeeping

RUN pip install --prefix=/install ./shared ./housekeeping

# ---- Runtime -------------------------------------------------------------
FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

COPY --from=builder /install /usr/local

WORKDIR /srv
EXPOSE 8002

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8002"]
