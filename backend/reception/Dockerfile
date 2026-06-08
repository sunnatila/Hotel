# Multi-stage build for the HotelOS Reception service.
# Build context is ./backend so the local `shared` package is available.

# ---- Builder -------------------------------------------------------------
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build
COPY shared ./shared
COPY reception ./reception

# Install the local shared package and the reception service into an
# isolated prefix; pip resolves the `hotelos-shared` dependency locally.
RUN pip install --prefix=/install ./shared ./reception

# ---- Runtime -------------------------------------------------------------
FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

# Copy only the installed packages and entry points from the builder.
COPY --from=builder /install /usr/local

WORKDIR /srv
EXPOSE 8001

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
