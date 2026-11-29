"""Pydantic request/response models for the auth API (T-0016), per
docs/design/sprint-1.md section 5 ("Endpoints"). `role` is never an
input field and never appears in a response schema returned to a caller
whose own role it is not.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, ValidationInfo, field_validator

from hullbreach_server.db.models.user import Role, User

# Bounds on every unauthenticated field (INV-002): they match the users
# columns (String(32) / String(254)) and cap what reaches the Argon2 hasher.
USERNAME_MAX_LENGTH = 32
EMAIL_MAX_LENGTH = 254
PASSWORD_MAX_LENGTH = 128
_USERNAME_PATTERN = r"^[A-Za-z0-9_.-]+$"

# Reserved: account deletion renames users to `deleted-<hex>`, so a player
# who registered such a name could be collided with (or squatted on).
RESERVED_USERNAME_PREFIX = "deleted-"


def check_username_allowed(value: str) -> str:
    """Refuse the reserved anonymised-account prefix; return `value` otherwise."""
    if value.lower().startswith(RESERVED_USERNAME_PREFIX):
        raise ValueError(f"username must not start with {RESERVED_USERNAME_PREFIX!r}")
    return value


def check_password_strength(value: str, username: str | None) -> str:
    """Refuse digits-only passwords and one equal to `username`; else return it."""
    if value.isdigit():
        raise ValueError("password must not be only digits")
    if username is not None and value.lower() == username.lower():
        raise ValueError("password must not match the username")
    return value


# frob:doc docs/index.md#auth-api
# frob:tests tests/unit/test_auth_register.py::test_register_password_too_short_returns_422
# frob:tests tests/unit/test_auth_register.py::test_register_malformed_email_returns_422
# frob:tests tests/unit/test_auth_register.py::test_register_role_field_is_never_accepted_as_input
class RegisterRequest(BaseModel):
    """POST /api/v1/auth/register's request body; `role` is deliberately not a field."""

    # frob:invariant INV-002
    username: str = Field(
        min_length=3, max_length=USERNAME_MAX_LENGTH, pattern=_USERNAME_PATTERN
    )
    email: EmailStr = Field(max_length=EMAIL_MAX_LENGTH)
    # frob:invariant INV-002
    password: str = Field(min_length=8, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("email")
    @classmethod
    def _lowercase_email(cls, value: str) -> str:
        """Store emails lower-cased so uniqueness is case-insensitive."""
        return value.lower()

    # frob:ticket 01M5XX28K491XN5RNGABW0Q5RP
    @field_validator("password")
    @classmethod
    def _reject_weak_password(cls, value: str, info: ValidationInfo) -> str:
        """Refuse digits-only passwords and a password equal to the username."""
        return check_password_strength(value, info.data.get("username"))

    @field_validator("username")
    @classmethod
    def _reserved_username(cls, value: str) -> str:
        """Refuse the reserved `deleted-` prefix."""
        return check_username_allowed(value)


# frob:doc docs/index.md#player-api
# frob:tests tests/unit/test_me_edit.py::test_patch_me_rejects_role_as_input
# frob:tests tests/unit/test_me_edit.py::test_patch_me_short_password_returns_422
class UpdateMeRequest(BaseModel):
    """PATCH /api/v1/me's body: only the fields to change, bounded (INV-002).

    `role` is not a field and unknown keys are refused, so a player can
    never grant themselves a role. A new `email` or `password` must carry
    `current_password`; the route enforces that, not the schema.
    """

    model_config = {"extra": "forbid"}

    # frob:invariant INV-002
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=USERNAME_MAX_LENGTH,
        pattern=_USERNAME_PATTERN,
    )
    email: EmailStr | None = Field(default=None, max_length=EMAIL_MAX_LENGTH)
    # frob:invariant INV-002
    password: str | None = Field(
        default=None, min_length=8, max_length=PASSWORD_MAX_LENGTH
    )
    # frob:invariant INV-002
    current_password: str | None = Field(default=None, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("username")
    @classmethod
    def _reserved_username(cls, value: str | None) -> str | None:
        """Refuse the reserved `deleted-` prefix."""
        return None if value is None else check_username_allowed(value)

    @field_validator("password")
    @classmethod
    def _reject_weak_password(
        cls, value: str | None, info: ValidationInfo
    ) -> str | None:
        """Apply the registration password rules to a changed password."""
        if value is None:
            return None
        return check_password_strength(value, info.data.get("username"))

    @field_validator("email")
    @classmethod
    def _lowercase_email(cls, value: str | None) -> str | None:
        """Store emails lower-cased so uniqueness is case-insensitive."""
        return None if value is None else value.lower()


# frob:ticket 01M2H5T11594WX75ZK5S9FQ3HQ
# frob:doc docs/index.md#player-api
# frob:tests tests/unit/test_me_delete.py::test_delete_me_without_password_returns_422
class DeleteMeRequest(BaseModel):
    """DELETE /api/v1/me's body: the account password, as confirmation."""

    model_config = {"extra": "forbid"}

    # frob:invariant INV-002
    current_password: str = Field(max_length=PASSWORD_MAX_LENGTH)


# frob:doc docs/index.md#auth-api
# frob:tests tests/unit/test_auth_register.py::test_register_valid_request_returns_201_with_player_defaults
# frob:tests tests/unit/test_auth_register.py::test_register_response_never_exposes_password_hash
class UserProfile(BaseModel):
    """The profile shape every auth endpoint that returns a user echoes.

    `currency` is the caller-supplied ledger balance
    (`services.currency.balance`); `rating` is the current ELO
    (`services.matches.current_rating`).
    """

    id: uuid.UUID
    username: str
    email: str
    role: Role
    currency: int
    rating: int
    created_at: datetime

    # frob:tests tests/unit/test_auth_register.py::test_register_valid_request_returns_201_with_player_defaults
    @classmethod
    def from_user(cls, user: User, rating: int, currency: int) -> UserProfile:
        """Build a UserProfile from a `User` row, current `rating` and `currency`."""
        return cls(
            id=user.id,
            username=user.username,
            email=user.email,
            role=user.role,
            currency=currency,
            rating=rating,
            created_at=user.created_at,
        )


# frob:doc docs/index.md#auth-api
# frob:tests tests/unit/test_auth_login.py::test_login_password_min_length_still_enforced_by_schema
class LoginRequest(BaseModel):
    """POST /api/v1/auth/login's request body; bounded (INV-002), no password min_length."""  # noqa: E501

    # frob:invariant INV-002
    username: str = Field(min_length=1, max_length=USERNAME_MAX_LENGTH)
    # frob:invariant INV-002
    password: str = Field(max_length=PASSWORD_MAX_LENGTH)


# frob:doc docs/index.md#auth-api
# frob:tests tests/unit/test_auth_login.py::test_login_valid_credentials_returns_200_with_token_and_user
class LoginResponse(BaseModel):
    """POST /api/v1/auth/login's 200 response body."""

    token: str
    user: UserProfile


# frob:doc docs/index.md#auth-api
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_returns_player_id_and_role_for_valid_token
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_omits_username_and_email
class SessionInfo(BaseModel):
    """GET /api/v1/auth/session's 200 response body; deliberately minimal.

    No username/email -- the game server's only need is "who is this and
    what can they do".
    """

    user_id: uuid.UUID
    role: Role


# frob:doc docs/index.md#auth-api
class ErrorDetail(BaseModel):
    """Body of a plain auth failure (401, 403, 429): a single `detail` message."""

    detail: str


# frob:doc docs/index.md#auth-api
class ConflictResponse(BaseModel):
    """Body of register's 409: which field is already taken, and a message."""

    detail: str
    field: str
