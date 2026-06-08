"""Test that connections without a valid JWT are rejected with code 1008."""

import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient

from app.main import app


def test_invalid_token_rejected():
    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect("/ws?token=not-a-valid-jwt") as ws:
            ws.receive_json()
    assert exc_info.value.code == 1008


def test_missing_token_rejected():
    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect("/ws") as ws:
            ws.receive_json()
    assert exc_info.value.code == 1008
