# Multi-stage build for the HotelOS WebSocket gateway.
# Build context is ./backend so the local `shared` package is available.

# ---- Builder -------------------------------------------------------------
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build
COPY shared ./shared
COPY ws_gateway ./ws_gateway

RUN pip install --prefix=/install ./shared ./ws_gateway

# ---- Runtime -------------------------------------------------------------
FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

COPY --from=builder /install /usr/local

WORKDIR /srv
EXPOSE 8005

# --ws-ping-interval / --ws-ping-timeout give the protocol-level heartbeat:
# a ping frame every 30s, connection closed if no pong within 10s.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8005", \
     "--ws-ping-interval", "30", "--ws-ping-timeout", "10"]
