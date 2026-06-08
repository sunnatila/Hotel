"""Tests for RequestIdMiddleware."""

import uuid

from fastapi import FastAPI
from fastapi.testclient import TestClient

from hotelos_shared.middleware import REQUEST_ID_HEADER, RequestIdMiddleware


def _build_app() -> FastAPI:
    app = FastAPI()
    app.add_middleware(RequestIdMiddleware)

    @app.get("/ping")
    async def ping():
        return {"pong": True}

    return app


def test_request_id_is_generated():
    client = TestClient(_build_app())
    response = client.get("/ping")

    assert response.status_code == 200
    request_id = response.headers.get(REQUEST_ID_HEADER)
    assert request_id is not None
    # A generated request id must be a valid UUID.
    uuid.UUID(request_id)


def test_incoming_request_id_is_preserved():
    client = TestClient(_build_app())
    supplied = "fixed-request-id-001"
    response = client.get("/ping", headers={REQUEST_ID_HEADER: supplied})

    assert response.status_code == 200
    assert response.headers.get(REQUEST_ID_HEADER) == supplied
