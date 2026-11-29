"""Turn pydantic validation errors (any route) into friendly per-field messages.

The raw `input` of an error is never read or logged: for the password
field it is the password itself.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from pydantic import BaseModel

from hullbreach_server.logging import get_logger

_log = get_logger(__name__)

# frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
_USERNAME_RULE = "username may only contain letters, digits, '_', '.' and '-'"


class FieldError(BaseModel):
    """One rejected register field and the reason, safe to show and to log."""

    field: str
    detail: str


_LOC_ROOTS = frozenset({"body", "query", "path", "header", "cookie"})
_JSON_INVALID = "request body is not valid JSON"


def _field_name(loc: Sequence[Any]) -> str:
    """The field a pydantic `loc` points at ("body" when it is the whole body)."""
    parts = [str(p) for p in loc]
    if parts and parts[0] in _LOC_ROOTS:
        parts = parts[1:]
    return ".".join(parts) if parts else "body"


def _message(field: str, error: dict[str, Any]) -> str:
    """Friendly one-line reason for a single pydantic error, naming the rule."""
    kind = error.get("type", "")
    ctx = error.get("ctx") or {}
    if kind == "json_invalid":
        return _JSON_INVALID
    if kind in ("model_attributes_type", "dict_type") and field == "body":
        return "request body must be a JSON object"
    if kind == "extra_forbidden":
        return f"{field} is not an accepted field"
    if kind in ("uuid_parsing", "uuid_type"):
        return f"{field} is not a valid id"
    if kind in ("int_parsing", "int_type", "int_from_float"):
        return f"{field} must be a whole number"
    if kind in ("string_type", "bool_type", "bool_parsing"):
        return f"{field} has the wrong type"
    if kind == "greater_than_equal":
        return f"{field} must be at least {ctx.get('ge')}"
    if kind == "greater_than":
        return f"{field} must be greater than {ctx.get('gt')}"
    if kind == "less_than_equal":
        return f"{field} must be at most {ctx.get('le')}"
    if kind == "less_than":
        return f"{field} must be less than {ctx.get('lt')}"
    if kind in ("literal_error", "enum"):
        return f"{field} is not an accepted value"
    if kind == "missing":
        return f"{field} is required"
    if kind == "string_too_short" and ctx.get("min_length") == 1:
        return f"{field} must not be empty"
    if kind == "string_too_short":
        return f"{field} must be at least {ctx.get('min_length')} characters"
    if kind == "string_too_long":
        return f"{field} must be at most {ctx.get('max_length')} characters"
    if kind == "string_pattern_mismatch" and field == "username":
        return _USERNAME_RULE
    if kind == "value_error" and field == "email":
        return "enter a valid email address"
    if kind == "value_error" and "error" in ctx:
        return str(ctx["error"])
    return f"{field} is invalid"


# frob:tests tests/unit/test_register_errors.py::test_short_password_states_the_rule_and_names_the_field
def field_errors(errors: Sequence[dict[str, Any]]) -> list[FieldError]:
    """Map pydantic `errors()` to one `FieldError` per field, in order of appearance."""
    seen: dict[str, FieldError] = {}
    for error in errors:
        field = (
            "body"
            if error.get("type") == "json_invalid"
            else _field_name(error.get("loc", ()))
        )
        if field not in seen:
            seen[field] = FieldError(field=field, detail=_message(field, error))
    return list(seen.values())


# frob:tests tests/unit/test_hardening.py::test_bad_uuid_in_url_is_a_unified_404
def is_path_only(errors: Sequence[dict[str, Any]]) -> bool:
    """True when every error is in a URL path parameter (a malformed id)."""
    return bool(errors) and all(
        (error.get("loc") or ("",))[0] == "path" for error in errors
    )


# frob:tests tests/unit/test_register_errors.py::test_weak_password_failure_log_does_not_echo_the_password
def log_failures(errors: Sequence[FieldError]) -> None:
    """Log each rejected request field with its reason; never any submitted value."""
    for item in errors:
        _log.warning("register: rejected field=%s reason=%s", item.field, item.detail)
