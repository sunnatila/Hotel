"""Pytest fixtures and fakes for the WebSocket gateway tests."""

from __future__ import annotations


class FakeWebSocket:
    """Minimal in-memory stand-in for a Starlette WebSocket.

    Records everything sent to it so tests can assert on delivery.
    """

    def __init__(self) -> None:
        self.sent: list[dict] = []
        self.closed: bool = False
        self.close_code: int | None = None

    async def accept(self) -> None:
        return None

    async def send_json(self, data: dict) -> None:
        self.sent.append(data)

    async def close(self, code: int = 1000) -> None:
        self.closed = True
        self.close_code = code
