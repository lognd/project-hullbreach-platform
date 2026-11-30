"""The one error-body shape every API route answers with."""

from __future__ import annotations

from typing import Any


# frob:doc docs/index.md#error-shape
def error_content(detail: str, field: str | None = None) -> dict[str, Any]:
    """Build the `{detail, field, errors}` body; `field` is "body" when unattributed."""
    name = field or "body"
    return {
        "detail": detail,
        "field": name,
        "errors": [{"field": name, "detail": detail}],
    }
