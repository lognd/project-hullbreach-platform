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


# frob:tests src/hullbreach_server/app/app.py::validation_handler kind="unit"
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


# frob:tests src/hullbreach_server/app/hardening.py::BodySizeLimitMiddleware.__call__ kind="unit"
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


# frob:tests src/hullbreach_server/app/hardening.py::SecurityHeadersMiddleware.__call__ kind="unit"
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
        assert response.headers["x-frame-options"] == "DENY"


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


# frob:tests src/hullbreach_server/app/app.py::docs_alias kind="unit"
def test_docs_and_openapi_are_reachable_at_conventional_paths(client) -> None:
    """Given /docs and /openapi.json, both lead to the real documents."""
    assert client.get("/docs").status_code == 200
    schema = client.get("/openapi.json")
    assert schema.status_code == 200
    assert schema.json()["info"]["description"]


# frob:tests src/hullbreach_server/app/openapi.py::build_openapi kind="unit"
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


def _assert_unified(body: dict) -> None:
    """Assert `body` is the `{detail, field, errors}` shape with a string detail."""
    assert isinstance(body["detail"], str)
    assert isinstance(body["field"], str)
    assert body["errors"][0] == {"field": body["field"], "detail": body["detail"]}


# frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
def test_bad_uuid_in_url_is_a_unified_404(client, pilots) -> None:
    """Given a malformed id in the URL, the answer is a 404 in the unified shape."""
    headers, _, _ = pilots
    for url in ("/api/v1/designs/abc", "/api/v1/me/matches/abc"):
        response = client.get(url, headers=headers)

        assert response.status_code == 404
        _assert_unified(response.json())
        assert "UUID" not in response.text


# frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
def test_purchase_and_design_errors_share_the_unified_shape(client, pilots) -> None:
    """Given a bad purchase id, an empty design name and a missing item, all agree."""
    headers, _, _ = pilots
    bad_id = client.post(
        "/api/v1/store/purchase", json={"item_id": "nope"}, headers=headers
    )
    empty_name = client.post(
        "/api/v1/designs", json={"name": "", "design": {}}, headers=headers
    )
    missing = client.post(
        "/api/v1/store/purchase",
        json={"item_id": "00000000-0000-0000-0000-000000000000"},
        headers=headers,
    )

    assert (bad_id.status_code, empty_name.status_code, missing.status_code) == (
        422,
        422,
        404,
    )
    for response in (bad_id, empty_name, missing):
        _assert_unified(response.json())
    assert bad_id.json()["detail"] == "item_id is not a valid id"
    assert empty_name.json()["detail"] == "name must not be empty"


# frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
def test_form_encoded_body_gets_a_human_message(client) -> None:
    """Given a form-encoded login body, the message is human, not a pydantic array."""
    response = client.post(_LOGIN, data={"username": "a", "password": "b"})

    assert response.status_code == 422
    _assert_unified(response.json())


# frob:ticket 01M2H5T11YNBSP9Y9VBR29F5P0
def test_public_routes_are_not_documented_as_authenticated(client) -> None:
    """Given the schema, leaderboard and catalog list no auth requirement."""
    paths = client.get("/api/openapi.json").json()["paths"]

    for path in ("/api/v1/leaderboard", "/api/v1/catalog"):
        operation = paths[path]["get"]
        assert "security" not in operation
        assert all(
            p["name"] != "authorization" for p in operation.get("parameters", [])
        )
    assert "security" in paths["/api/v1/me"]["get"]
    assert "game servers only" in paths["/api/v1/auth/session"]["get"]["summary"]
