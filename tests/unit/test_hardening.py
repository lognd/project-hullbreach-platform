"""Unit tests for request hardening: 422 shape, size limit, headers, docs."""

from __future__ import annotations

from collections.abc import Iterator

from fastapi.testclient import TestClient

from hullbreach_server.app import AppConfig, create_app
from hullbreach_server.db.models.user import User  # noqa: F401

_LOGIN = "/api/v1/auth/login"
_SECRET = "Sup3r-secret-password-value"


def _small_client(limit: int) -> TestClient:
    return TestClient(
        create_app(AppConfig(database_url="sqlite://", max_body_bytes=limit))
    )


def test_validation_error_has_unified_shape_and_never_echoes_input(client) -> None:
    """Given a wrong-typed login field, 422 carries detail/field/errors and no input."""
    response = client.post(_LOGIN, json={"username": 5, "password": _SECRET * 50})

    assert response.status_code == 422
    body = response.json()
    assert isinstance(body["detail"], str)
    assert body["field"] == "username"
    assert body["errors"][0]["field"] == "username"
    assert _SECRET not in response.text
    assert "input" not in response.text


def test_malformed_json_names_the_body(client) -> None:
    """Given broken JSON, the message says so and the field is `body`."""
    response = client.post(
        _LOGIN, content="{bad", headers={"Content-Type": "application/json"}
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "request body is not valid JSON"
    assert response.json()["field"] == "body"


def test_query_param_error_names_the_param(client) -> None:
    """Given limit=abc, the field is `limit`, with the unified shape."""
    response = client.get("/api/v1/leaderboard", params={"limit": "abc"})

    assert response.status_code == 422
    assert response.json()["field"] == "limit"
    assert isinstance(response.json()["detail"], str)


def test_oversized_body_is_413_with_unified_shape() -> None:
    """Given a Content-Length over the cap, the request is refused with 413."""
    with _small_client(200) as small:
        response = small.post(_LOGIN, json={"username": "a", "password": "x" * 500})

    assert response.status_code == 413
    assert response.json()["field"] == "body"
    assert "200" in response.json()["detail"]


def test_streamed_oversized_body_is_413() -> None:
    """Given a chunked body that grows past the cap, it is refused with 413."""

    def _chunks() -> Iterator[bytes]:
        for _ in range(10):
            yield b'{"username": "' + b"a" * 100

    with _small_client(200) as small:
        response = small.post(
            _LOGIN, content=_chunks(), headers={"Content-Type": "application/json"}
        )

    assert response.status_code == 413


def test_body_under_the_cap_is_unaffected(client) -> None:
    """Given a normal body, the limit does not interfere."""
    response = client.post(_LOGIN, json={"username": "nobody", "password": "x"})

    assert response.status_code == 401


def test_security_headers_on_every_response(client) -> None:
    """Given any response, nosniff, referrer and CSP headers are present."""
    for response in (
        client.get("/api/v1/health"),
        client.get("/api/v1/nope"),
        client.get("/api/v1/me"),
    ):
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["referrer-policy"] == "no-referrer"
        assert "frame-ancestors 'none'" in response.headers["content-security-policy"]


def test_auth_and_me_responses_are_no_store(client) -> None:
    """Given a token-bearing or private route, the response is not cacheable."""
    assert (
        client.post(_LOGIN, json={"username": "x", "password": "y"}).headers[
            "cache-control"
        ]
        == "no-store"
    )
    assert client.get("/api/v1/me").headers["cache-control"] == "no-store"
    assert "cache-control" not in client.get("/api/v1/health").headers


def test_unauthenticated_401_offers_bearer_challenge(client) -> None:
    """Given no credentials, the 401 names the Bearer scheme (RFC 7235)."""
    assert client.get("/api/v1/me").headers["www-authenticate"] == "Bearer"


def test_docs_and_openapi_are_reachable_at_conventional_paths(client) -> None:
    """Given /docs and /openapi.json, both lead to the real documents."""
    assert client.get("/docs").status_code == 200
    schema = client.get("/openapi.json")
    assert schema.status_code == 200
    assert schema.json()["info"]["description"]


def test_openapi_documents_the_real_422_and_named_success(client) -> None:
    """Given the schema, 422 is the unified shape and 200 is not 'Successful Response'."""
    schema = client.get("/api/openapi.json").json()
    login = schema["paths"]["/api/v1/auth/login"]["post"]["responses"]

    assert login["422"]["content"]["application/json"]["schema"]["$ref"].endswith(
        "ValidationFailure"
    )
    assert "HTTPValidationError" not in schema["components"]["schemas"]
    assert login["200"]["description"] == "OK"
    admin = schema["paths"]["/api/v1/admin/players/{user_id}/suspend"]["post"][
        "responses"
    ]
    assert "401" in admin and "403" in admin


def test_health_answers_head(client) -> None:
    """Given a monitor using HEAD, /health is 200 not 405."""
    assert client.head("/api/v1/health").status_code == 200
