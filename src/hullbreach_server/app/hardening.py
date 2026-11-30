"""Request-size limit and security-header middleware (pure ASGI)."""

from __future__ import annotations

import json

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from hullbreach_server.logging import get_logger

_log = get_logger(__name__)

_DOC_PREFIXES = ("/api/docs", "/docs", "/redoc")
_NO_STORE_PREFIXES = ("/api/v1/auth", "/api/v1/me")
_API_CSP = "default-src 'none'; frame-ancestors 'none'"


def _too_large_body(limit: int) -> bytes:
    """The unified-shape 413 JSON body naming the cap."""
    detail = f"request body is larger than the {limit} byte limit"
    payload = {
        "detail": detail,
        "field": "body",
        "errors": [{"field": "body", "detail": detail}],
    }
    return json.dumps(payload).encode()


# frob:tests tests/unit/test_hardening.py::test_oversized_body_is_413_with_unified_shape
class BodySizeLimitMiddleware:
    """Reject request bodies over `max_bytes` with 413, by header or by byte count."""

    def __init__(self, app: ASGIApp, *, max_bytes: int) -> None:
        self._app = app
        self._max = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        declared = 0
        for name, value in scope["headers"]:
            if name == b"content-length":
                try:
                    declared = int(value)
                except ValueError:
                    declared = 0
        if declared > self._max:
            _log.warning(
                "request refused: %s %s declares %d bytes (limit %d)",
                scope["method"],
                scope["path"],
                declared,
                self._max,
            )
            await self._reject(send)
            return

        seen = 0
        exceeded = False
        started = False

        async def _receive() -> Message:
            nonlocal seen, exceeded
            message = await receive()
            if message["type"] == "http.request":
                seen += len(message.get("body", b""))
                if seen > self._max:
                    exceeded = True
                    return {"type": "http.disconnect"}
            return message

        async def _send(message: Message) -> None:
            nonlocal started
            if exceeded:
                return  # whatever the app answered to the cut-off body; 413 follows
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self._app(scope, _receive, _send)
        except Exception:
            if not exceeded:
                raise
        if exceeded and not started:
            _log.warning(
                "request refused: %s %s streamed over %d bytes",
                scope["method"],
                scope["path"],
                self._max,
            )
            await self._reject(send)

    async def _reject(self, send: Send) -> None:
        """Send the 413 response."""
        body = _too_large_body(self._max)
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode()),
                    (b"connection", b"close"),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


# frob:tests tests/unit/test_hardening.py::test_security_headers_on_every_response
class SecurityHeadersMiddleware:
    """Add nosniff, frame denial, Referrer-Policy, a locked-down CSP and no-store on auth routes."""  # noqa: E501

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        path = scope["path"]

        async def _send(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                headers["X-Frame-Options"] = "DENY"
                if not path.startswith(_DOC_PREFIXES):
                    headers["Content-Security-Policy"] = _API_CSP
                if path.startswith(_NO_STORE_PREFIXES):
                    headers["Cache-Control"] = "no-store"
            await send(message)

        await self._app(scope, receive, _send)
