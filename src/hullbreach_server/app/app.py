import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from hullbreach_server import __version__
from hullbreach_server.api import api_router
from hullbreach_server.app.access_log import AccessLogMiddleware
from hullbreach_server.app.config import AppConfig
from hullbreach_server.app.hardening import (
    BodySizeLimitMiddleware,
    SecurityHeadersMiddleware,
)
from hullbreach_server.app.openapi import install_openapi
from hullbreach_server.auth import validate_auth_env
from hullbreach_server.auth.register_errors import (
    field_errors,
    is_path_only,
    log_failures,
)
from hullbreach_server.db import dispose_engine, init_engine
from hullbreach_server.db.engine import check_connectivity
from hullbreach_server.logging import get_logger

_log = get_logger(__name__)

# frob:ticket 01M5VVGXXRMT0RDH1KNAFF5F5S
# The only methods and headers the API and its web client use (INV-004).
_CORS_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
_CORS_HEADERS = ["Authorization", "Content-Type", "X-Hullbreach-Web"]


def docs_alias(request: Request) -> RedirectResponse:
    """Send the conventional docs paths to where this API serves them."""
    target = "/api/docs" if request.url.path == "/docs" else "/api/openapi.json"
    return RedirectResponse(target)


# frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
async def validation_handler(request: Request, exc: Exception) -> JSONResponse:
    """Uniform per-field 422 (404 for a bad URL id); never echoes input."""
    assert isinstance(exc, RequestValidationError)
    items = field_errors(exc.errors())
    log_failures(items)
    # A malformed id in the URL names nothing that exists: 404, not 422.
    status = 404 if is_path_only(exc.errors()) else 422
    return JSONResponse(
        status_code=status,
        content={
            "detail": items[0].detail,
            "field": items[0].field,
            "errors": [item.model_dump() for item in items],
        },
    )


# frob:tests tests/unit/test_app.py::test_create_app_returns_fastapi_with_config_attached
# frob:doc docs/index.md#public-api
def create_app(cfg: AppConfig) -> FastAPI:
    """Build the ASGI application. Pure: no sockets, no database connection.

    While serving, its lifespan initialises the process-wide engine from
    `cfg.database_url` (the same one `App` health-checks) and disposes it on
    shutdown.
    """

    @asynccontextmanager
    async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
        init_engine(cfg.database_url)
        try:
            yield
        finally:
            dispose_engine()

    app = FastAPI(
        lifespan=_lifespan,
        title="Project Hullbreach Platform API",
        version=__version__,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )
    # Innermost, so the access log still records its 413s.
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=cfg.max_body_bytes)
    # Inside CORS, which must be added last: CORS answers preflights, unlogged.
    app.add_middleware(
        AccessLogMiddleware, log_payloads=cfg.log_payloads
    )  # frob:ticket 01M5XX20F95MPV6YY454BQSNSF
    app.add_middleware(SecurityHeadersMiddleware)
    # Added last so it is outermost and decorates every response.
    # frob:invariant INV-004
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        # Safe with credentials: AppConfig rejects "*" and non-http(s) origins.
        allow_credentials=True,
        allow_methods=_CORS_METHODS,
        allow_headers=_CORS_HEADERS,
    )
    app.state.cfg = cfg
    install_openapi(app)

    app.add_api_route("/docs", docs_alias, methods=["GET"], include_in_schema=False)
    app.add_api_route(
        "/openapi.json", docs_alias, methods=["GET"], include_in_schema=False
    )
    app.add_exception_handler(RequestValidationError, validation_handler)

    app.include_router(api_router, prefix="/api/v1")
    return app


# frob:tests tests/unit/test_app.py::test_app_is_constructible_without_binding_a_socket
# frob:tests tests/unit/test_app.py::test_app_call_exits_nonzero_naming_host_when_database_unreachable
# frob:doc docs/index.md#public-api
class App:
    """Runs the ASGI app under uvicorn. `create_app` is the testable core."""

    def __init__(self, cfg: AppConfig) -> None:
        self._cfg = cfg

    def __call__(self) -> None:
        """Fail fast if the database is unreachable, then serve under uvicorn.

        Initialises the process-wide engine from the configured
        `database_url` and runs `check_connectivity` on that same engine
        before ever calling `uvicorn.run`, per docs/design/sprint-1.md
        section 3 ("Fail-fast startup") and decision D2: an unreachable
        database exits non-zero, logging the `DatabaseError`
        (host/port/database only, never the raw URL) at ERROR, instead of
        serving requests against a database it cannot reach. Invalid auth
        environment variables also exit non-zero here.
        """
        import uvicorn

        env_check = validate_auth_env()
        if env_check.is_err:
            _log.error(str(env_check.danger_err))
            sys.exit(1)

        engine = init_engine(self._cfg.database_url)
        result = check_connectivity(engine)
        if result.is_err:
            _log.error(str(result.danger_err))
            dispose_engine()
            sys.exit(1)

        _log.info("serving on http://%s:%d", self._cfg.host, self._cfg.port)
        uvicorn.run(
            create_app(self._cfg),
            host=self._cfg.host,
            port=self._cfg.port,
            access_log=False,  # AccessLogMiddleware writes the structured line
        )
