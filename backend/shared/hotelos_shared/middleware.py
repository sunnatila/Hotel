"""Starlette/FastAPI middleware: request IDs, exception handling and CORS."""

from __future__ import annotations

import time
import traceback
import uuid

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response

from .logging import get_logger

logger = get_logger("http")

REQUEST_ID_HEADER = "X-Request-Id"


class RequestIdMiddleware(BaseHTTPMiddleware):
    """Assign a request id to every request and echo it in the response header.

    Reuses an inbound ``X-Request-Id`` header when present, otherwise generates
    a UUID. The id is bound to the structlog context for the request's lifetime.
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        request_id = request.headers.get(REQUEST_ID_HEADER) or str(uuid.uuid4())
        request.state.request_id = request_id
        with structlog.contextvars.bound_contextvars(request_id=request_id):
            response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = request_id
        return response


class ExceptionMiddleware(BaseHTTPMiddleware):
    """Catch uncaught exceptions, log the full traceback and return a clean 500.

    The traceback is only logged server-side; the client receives a sanitized
    body containing the request id for correlation.
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        try:
            return await call_next(request)
        except Exception:  # noqa: BLE001 - deliberately catch everything
            request_id = getattr(request.state, "request_id", None)
            logger.error(
                "unhandled_exception",
                request_id=request_id,
                path=request.url.path,
                method=request.method,
                traceback=traceback.format_exc(),
            )
            return JSONResponse(
                status_code=500,
                content={"error": "Internal server error", "request_id": request_id},
            )


class AccessLogMiddleware(BaseHTTPMiddleware):
    """Log every HTTP request as a structured (JSON-able) log line."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "http_request",
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=duration_ms,
            client=request.client.host if request.client else None,
        )
        return response


def setup_cors(app: FastAPI, origins: list[str] | None = None) -> None:
    """Attach CORS middleware, defaulting to a permissive policy when unset."""
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


def setup_middleware(app: FastAPI, cors_origins: list[str] | None = None) -> None:
    """Wire up all shared middleware on a FastAPI app in the correct order.

    Outermost-to-innermost: CORS, exception handling, request id, access log.
    """
    app.add_middleware(AccessLogMiddleware)
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(ExceptionMiddleware)
    setup_cors(app, cors_origins)
