"""Plain-message errors, small validators and boundary helpers that had no direct test."""

from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command

from hullbreach_ops.settings import OpsSettings
from hullbreach_server.api.errors import error_content
from hullbreach_server.app.config import ConfigError
from hullbreach_server.auth.schemas import (
    check_password_strength,
    check_username_allowed,
)
from hullbreach_server.auth.sessions import AuthEnvError
from hullbreach_server.db.engine import DatabaseError
from hullbreach_server.db.migrate import MigrationError, build_alembic_config
from hullbreach_server.logging.events import LineError
from hullbreach_server.logging.payload import PayloadError
from hullbreach_server.services.currency import CurrencyError


# frob:tests src/hullbreach_server/app/config.py::ConfigError.__str__
# frob:tests src/hullbreach_server/auth/sessions.py::AuthEnvError.__str__
# frob:tests src/hullbreach_server/db/engine.py::DatabaseError.__str__
# frob:tests src/hullbreach_server/db/migrate.py::MigrationError.__str__
# frob:tests src/hullbreach_server/logging/events.py::LineError.__str__
# frob:tests src/hullbreach_server/logging/payload.py::PayloadError.__str__
@pytest.mark.parametrize(
    "error_type",
    [ConfigError, AuthEnvError, DatabaseError, MigrationError, LineError, PayloadError],
)
def test_message_errors_render_as_their_message(error_type) -> None:
    """Given a log-safe message error, str() is exactly its message and nothing else."""
    assert str(error_type(message="bad value for PORT")) == "bad value for PORT"


# frob:tests src/hullbreach_server/services/currency.py::CurrencyError.__str__
def test_currency_error_renders_its_detail() -> None:
    """Given a refused grant, str() is the human detail, not the machine kind."""
    error = CurrencyError(kind="unknown_user", detail="no such user")

    assert str(error) == "no such user"


# frob:tests src/hullbreach_server/api/errors.py::error_content
def test_error_content_defaults_the_field_to_body() -> None:
    """Given no field, the unified body names `body` in both places."""
    content = error_content("nope")

    assert content == {
        "detail": "nope",
        "field": "body",
        "errors": [{"field": "body", "detail": "nope"}],
    }


# frob:tests src/hullbreach_server/api/errors.py::error_content
def test_error_content_names_the_given_field() -> None:
    """Given a field, the unified body attributes the error to it."""
    content = error_content("too short", "password")

    assert content["field"] == "password"
    assert content["errors"] == [{"field": "password", "detail": "too short"}]


# frob:tests src/hullbreach_server/auth/schemas.py::check_username_allowed
def test_reserved_deleted_prefix_is_refused_case_insensitively() -> None:
    """Given a name starting with the anonymised prefix, any casing is refused."""
    with pytest.raises(ValueError, match="deleted-"):
        check_username_allowed("Deleted-abc123")
    assert check_username_allowed("pilot") == "pilot"


# frob:tests src/hullbreach_server/auth/schemas.py::check_password_strength
def test_weak_passwords_are_refused_and_strong_ones_pass_through() -> None:
    """Given digits-only or username-equal passwords, they are refused; others pass."""
    with pytest.raises(ValueError, match="digits"):
        check_password_strength("12345678", "pilot")
    with pytest.raises(ValueError, match="username"):
        check_password_strength("Pilot", "pilot")
    assert check_password_strength("correct horse 9", "pilot") == "correct horse 9"
    assert check_password_strength("pilot", None) == "pilot"


# frob:tests src/hullbreach_ops/settings.py::OpsSettings.default_compose_project
def test_default_compose_project_follows_the_folder_name(tmp_path: Path) -> None:
    """Given a checkout folder, docker compose's own default is its cleaned name."""
    root = tmp_path / "My Platform.v2"
    root.mkdir()
    settings = OpsSettings(root=root, compose_project="custom")

    assert settings.default_compose_project == "myplatformv2"
    assert settings.compose_project == "custom"


# frob:tests src/hullbreach_server/db/migrations/env.py::run_migrations_offline
def test_offline_migrations_are_refused() -> None:
    """Given alembic's offline (--sql) mode, env.py refuses instead of emitting SQL."""
    config = build_alembic_config("postgresql://user:pw@localhost:5432/db")

    with pytest.raises(NotImplementedError, match="Offline migrations"):
        command.upgrade(config, "head", sql=True)
