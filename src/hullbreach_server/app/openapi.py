"""OpenAPI document polish: the real 422 shape and meaningful 2xx descriptions."""

from __future__ import annotations

from functools import partial
from typing import Any

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from hullbreach_server.logging import get_logger

_log = get_logger(__name__)

API_DESCRIPTION = (
    "REST API for the Hullbreach platform: accounts, matches, ratings, "
    "the item catalog and store. Interactive docs are at `/docs` "
    "(also `/api/docs`) and the schema at `/openapi.json` "
    "(also `/api/openapi.json`).\n\n"
    "Every error body has `detail` (a string), and validation failures "
    "(422) also carry `field` and an `errors` list of `{field, detail}`; "
    "submitted values are never echoed back. Request bodies over the "
    "configured limit are refused with 413. Authenticated routes take "
    "`Authorization: Bearer <token>` (or the session cookie plus the "
    "`X-Hullbreach-Web` header on writes); game servers present "
    "`X-Server-Key`, issued out of band by the operator."
)

_SUCCESS_TEXT = {"200": "OK", "201": "Created", "202": "Accepted", "204": "No Content"}

_FIELD_ERROR = {
    "type": "object",
    "required": ["field", "detail"],
    "properties": {
        "field": {"type": "string", "title": "Field"},
        "detail": {"type": "string", "title": "Detail"},
    },
    "title": "FieldError",
}
_VALIDATION_FAILURE = {
    "type": "object",
    "required": ["detail", "field", "errors"],
    "properties": {
        "detail": {"type": "string", "title": "Detail"},
        "field": {"type": "string", "title": "Field"},
        "errors": {
            "type": "array",
            "items": {"$ref": "#/components/schemas/FieldError"},
            "title": "Errors",
        },
    },
    "title": "ValidationFailure",
}


def _polish(schema: dict[str, Any]) -> dict[str, Any]:
    """Swap FastAPI's array-shaped 422 for the real one and name 2xx responses."""
    components = schema.setdefault("components", {}).setdefault("schemas", {})
    components.pop("HTTPValidationError", None)
    components.pop("ValidationError", None)
    components["FieldError"] = _FIELD_ERROR
    components["ValidationFailure"] = _VALIDATION_FAILURE
    for item in schema.get("paths", {}).values():
        for operation in item.values():
            if not isinstance(operation, dict):
                continue
            for code, response in operation.get("responses", {}).items():
                if code == "422":
                    response["description"] = (
                        response.get("description") or "Validation failed"
                    )
                    if response["description"] == "Validation Error":
                        response["description"] = "Validation failed"
                    if "content" in response:
                        response["content"] = {
                            "application/json": {
                                "schema": {
                                    "$ref": "#/components/schemas/ValidationFailure"
                                }
                            }
                        }
                elif response.get("description") == "Successful Response":
                    response["description"] = _SUCCESS_TEXT.get(code, "OK")
    return schema


def build_openapi(app: FastAPI) -> dict[str, Any]:
    """The polished OpenAPI schema for `app`, built once and cached on the app."""
    if app.openapi_schema is None:
        raw = get_openapi(
            title=app.title,
            version=app.version,
            description=API_DESCRIPTION,
            routes=app.routes,
        )
        app.openapi_schema = _polish(raw)
        _log.debug("openapi schema built")
    return app.openapi_schema


def install_openapi(app: FastAPI) -> None:
    """Make `app.openapi()` build the polished, cached schema with a description."""
    app.openapi = partial(build_openapi, app)  # ty: ignore[invalid-assignment]
