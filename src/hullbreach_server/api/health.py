from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.engine import Connection
from sqlalchemy.orm import Session

from hullbreach_server import __version__
from hullbreach_server.db import check_connectivity, get_db

router = APIRouter()


# frob:tests tests/unit/test_api.py::test_health_reports_ok_and_version
# frob:doc docs/index.md#public-api
class HealthResponse(BaseModel):
    """Body of a `/api/v1/health` response: liveness status and server version."""

    status: str
    version: str


# frob:tests tests/unit/test_api.py::test_ready_returns_200_when_database_reachable
# frob:tests tests/unit/test_api.py::test_ready_returns_503_when_database_unreachable
# frob:doc docs/index.md#public-api
class ReadyResponse(BaseModel):
    """Body of a healthy `/api/v1/ready` response."""

    status: str
    database: str


# frob:tests tests/unit/test_api.py::test_ready_returns_503_when_database_unreachable
# frob:doc docs/index.md#public-api
class NotReadyResponse(BaseModel):
    """Body of the 503 `/api/v1/ready` response when the database is unreachable."""

    status: str
    database: str


# frob:tests tests/unit/test_api.py::test_health_reports_ok_and_version
# frob:doc docs/index.md#public-api
@router.head("/health", include_in_schema=False)  # one operation id per route
@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Liveness probe",
)
def health() -> HealthResponse:
    """Liveness probe. Answers without touching the database."""
    return HealthResponse(status="ok", version=__version__)


# frob:tests tests/unit/test_api.py::test_ready_returns_200_when_database_reachable
# frob:tests tests/unit/test_api.py::test_ready_returns_503_when_database_unreachable
# frob:doc docs/index.md#public-api
@router.get(
    "/ready",
    response_model=ReadyResponse,
    responses={503: {"model": NotReadyResponse, "description": "Database unreachable"}},
)
def ready(db: Session = Depends(get_db)) -> ReadyResponse | JSONResponse:
    """Readiness probe. Reports 200 when the database is reachable, else 503.

    `check_connectivity` (hullbreach_server.db) logs the outcome itself; this
    route adds no separate log line to avoid a second api->logging import
    edge the grimble model does not yet declare (design/hullbreach.grmb is
    under another ticket's lease -- see T-0012's Done report).
    """
    bind = db.get_bind()
    engine = bind.engine if isinstance(bind, Connection) else bind
    result = check_connectivity(engine)
    if result.is_err:
        return JSONResponse(
            status_code=503,
            content=NotReadyResponse(
                status="not_ready", database="unreachable"
            ).model_dump(),
        )
    return ReadyResponse(status="ready", database="ok")
