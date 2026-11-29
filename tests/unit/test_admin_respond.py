"""The admin routes' shared Result-to-response mapping."""

from __future__ import annotations

import json

from fastapi.responses import JSONResponse
from typani import Err, Ok

from hullbreach_server.api.admin._common import respond
from hullbreach_server.services.admin import AdminError


# frob:tests src/hullbreach_server/api/admin/_common.py::respond
def test_respond_passes_success_through_and_maps_errors_to_status() -> None:
    """Given Ok the value returns; given each AdminError kind its HTTP status returns."""
    assert respond(Ok("fine")) == "fine"

    statuses = {}
    for kind, status in (("not_found", 404), ("conflict", 409), ("invalid", 422)):
        response = respond(Err(AdminError(kind=kind, detail="why")))
        assert isinstance(response, JSONResponse)
        assert json.loads(response.body) == {"detail": "why"}
        statuses[kind] = response.status_code

    assert statuses == {"not_found": 404, "conflict": 409, "invalid": 422}
