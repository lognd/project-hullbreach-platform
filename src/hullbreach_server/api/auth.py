"""Auth routes: register (T-0016), login (T-0020), logout and session
(T-0023), per docs/design/sprint-1.md section 5 ("Endpoints").
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from hullbreach_server.auth import (
    AuthContext,
    ConflictResponse,
    ErrorDetail,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    SessionInfo,
    UserProfile,
    clear_failed_logins,
    clear_session_cookie,
    current_time,
    get_current_user,
    hash_password,
    issue_session,
    require_game_server,
    reserve_login_attempt,
    revoke_all_sessions,
    revoke_session,
    set_session_cookie,
    verify_against_dummy_hash,
    verify_password,
)
from hullbreach_server.db import get_db
from hullbreach_server.db.models.user import User
from hullbreach_server.logging import get_logger, log_event, sanitize_for_log
from hullbreach_server.services.currency import balance
from hullbreach_server.services.matches import current_rating

_log = get_logger(__name__)

router = APIRouter()


def _duplicate_field(db: Session, username: str, email: str) -> str | None:
    """Return "username" or "email" if either is already taken, else None.

    Matches case-insensitively. A pre-query so the specific offending field
    can be named in the 409; the database's unique indexes remain the
    authority, and `register` also maps a lost insert race onto the same 409.
    """
    existing = db.execute(
        select(User.username, User.email).where(
            (func.lower(User.username) == username.lower())
            | (func.lower(User.email) == email.lower())
        )
    ).first()
    if existing is None:
        return None
    existing_username, _existing_email = existing
    if existing_username.lower() == username.lower():
        return "username"
    return "email"


def _conflict(field: str) -> JSONResponse:
    """Build register's 409 response naming the already-taken `field`."""
    return JSONResponse(
        status_code=409,
        content={"detail": f"{field} already taken", "field": field},
    )


# frob:tests tests/unit/test_auth_register.py::test_register_valid_request_returns_201_with_player_defaults
# frob:tests tests/unit/test_auth_register.py::test_register_duplicate_username_returns_409_with_field
# frob:tests tests/unit/test_auth_register.py::test_register_duplicate_email_returns_409_with_field
# frob:doc docs/index.md#auth-api
@router.post(
    "/register",
    response_model=UserProfile,
    status_code=201,
    responses={409: {"model": ConflictResponse, "description": "Field already taken"}},
)
def register(
    payload: RegisterRequest, db: Session = Depends(get_db)
) -> UserProfile | JSONResponse:
    """Create a new Player account, or 409 naming the field already taken."""
    field = _duplicate_field(db, payload.username, payload.email)
    if field is not None:
        _log.warning("register: duplicate %s", field)
        return _conflict(field)

    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Lost a race with a concurrent registration: the unique index fired
        # after our pre-check passed. Same 409 as the sequential case.
        db.rollback()
        field = _duplicate_field(db, payload.username, payload.email)
        if field is None:
            raise
        _log.warning("register: duplicate %s (lost insert race)", field)
        return _conflict(field)
    db.refresh(user)
    # frob:ticket 01M5V5TXXWPT81BGF67BNZNJJN
    log_event(_log, "user registered: %r (id %s)", user.username, user.id)
    return UserProfile.from_user(
        user, current_rating(db, user.id), balance(db, user.id)
    )


# frob:tests tests/unit/test_auth_login.py::test_login_valid_credentials_returns_200_with_token_and_user
# frob:tests tests/unit/test_auth_login.py::test_login_wrong_password_returns_401
# frob:tests tests/unit/test_auth_login.py::test_login_unknown_username_returns_the_same_401_message_as_wrong_password
# frob:tests tests/unit/test_auth_login.py::test_sixth_failed_login_attempt_in_window_returns_429
# frob:tests tests/unit/test_auth_login.py::test_successful_login_clears_the_failed_attempt_counter
# frob:doc docs/index.md#auth-api
@router.post(
    "/login",
    response_model=LoginResponse,
    responses={
        401: {"model": ErrorDetail, "description": "Invalid username or password"},
        403: {"model": ErrorDetail, "description": "Account suspended (with reason)"},
        429: {"model": ErrorDetail, "description": "Too many failed attempts"},
    },
)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> LoginResponse | JSONResponse:
    """Issue a bearer token for valid credentials; 401 identically for an unknown
    user or a wrong password, 429 (with Retry-After) after too many recent
    attempts for the same username from the same client address."""
    now = current_time()
    client = request.client.host if request.client else ""
    # frob:invariant INV-003
    shown = sanitize_for_log(payload.username)
    reserved = reserve_login_attempt(payload.username, now, client)
    if reserved.is_err:
        retry_after = reserved.danger_err.retry_after_seconds
        _log.warning("login failed: %s (too many attempts, rate limited)", shown)
        return JSONResponse(
            status_code=429,
            content={"detail": "too many attempts, try again later"},
            headers={"Retry-After": str(retry_after)},
        )

    user = db.execute(
        select(User).where(func.lower(User.username) == payload.username.lower())
    ).scalar_one_or_none()
    # frob:invariant INV-001
    # Exactly one Argon2 verify on every path, so response time does not
    # reveal whether the username exists.
    if user is None:
        verified = verify_against_dummy_hash(payload.password)
    else:
        verified = verify_password(payload.password, user.password_hash)
    if user is None or not verified:
        reason = "unknown user" if user is None else "wrong password"
        _log.warning("login failed: %s (%s)", shown, reason)
        return JSONResponse(
            status_code=401,
            content={"detail": "invalid username or password"},
        )

    clear_failed_logins(payload.username, client)
    # frob:ticket 01M2H5T12DHERRG7PFSX31A3MK
    if user.suspended_at is not None:
        _log.warning("login refused: %s is suspended", shown)
        return JSONResponse(
            status_code=403,
            content={
                "detail": "account suspended",
                "reason": user.suspended_reason or "",
            },
        )
    session_row, token = issue_session(db, user)
    log_event(
        _log,
        "login ok: %r (id %s), session %s issued",
        user.username,
        user.id,
        session_row.id,
    )
    # frob:ticket 01M4GS9A33TBP96SJ646TZCHZ0
    cfg = request.app.state.cfg
    set_session_cookie(
        response,
        token,
        session_row.expires_at,
        cfg.cors_origins,
        cfg.session_cookie_secure,
    )
    return LoginResponse(
        token=token,
        user=UserProfile.from_user(
            user, current_rating(db, user.id), balance(db, user.id)
        ),
    )


# frob:tests tests/unit/test_auth_logout.py::test_logout_returns_204
# frob:tests tests/unit/test_auth_logout.py::test_logout_revokes_token_so_it_is_rejected_afterward
# frob:tests tests/unit/test_auth_logout.py::test_logout_without_all_only_revokes_the_presented_session
# frob:tests tests/unit/test_auth_logout.py::test_logout_with_all_true_revokes_every_session
# frob:tests tests/unit/test_auth_logout.py::test_logout_with_already_invalid_token_returns_401
# frob:doc docs/index.md#auth-api
@router.post(
    "/logout",
    status_code=204,
    responses={401: {"model": ErrorDetail, "description": "Token invalid"}},
)
def logout(
    request: Request,
    all_sessions: bool = Query(False, alias="all"),
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> Response:
    """Revoke the presented session (`all=false`, default) or every session
    for the caller (`all=true`); 401 if the token is already invalid."""
    if all_sessions:
        revoke_all_sessions(db, ctx.user)
        log_event(
            _log,
            "logout: %r (id %s), all sessions revoked",
            ctx.user.username,
            ctx.user.id,
        )
    else:
        revoke_session(db, ctx.session)
        log_event(
            _log,
            "logout: %r (id %s), session %s revoked",
            ctx.user.username,
            ctx.user.id,
            ctx.session.id,
        )
    # frob:ticket 01M4GS9A33TBP96SJ646TZCHZ0
    out = Response(status_code=204)
    clear_session_cookie(
        out,
        request.app.state.cfg.cors_origins,
        request.app.state.cfg.session_cookie_secure,
    )
    return out


# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_returns_player_id_and_role_for_valid_token
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_omits_username_and_email
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_rejects_missing_server_key_before_reading_the_token
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_rejects_wrong_server_key
# frob:tests tests/unit/test_auth_game.py::test_session_endpoint_refuses_when_no_server_keys_are_configured
# frob:ticket 01M502JHCDDQQ7WHRG748H1VAK
# frob:doc docs/index.md#auth-api
@router.get(
    "/session",
    response_model=SessionInfo,
    # The key is checked first, so a key failure never reveals token validity.
    dependencies=[Depends(require_game_server)],
    summary="Validate a player token (game servers only)",
    description=(
        "Server-to-server: requires a configured `X-Server-Key` header AND the "
        "player's token as `Authorization: Bearer`. Browsers never hold a "
        "server key; the website uses `GET /me` instead."
    ),
    responses={
        401: {"model": ErrorDetail, "description": "Server key or token invalid"},
        503: {"model": ErrorDetail, "description": "No server keys configured"},
    },
)
def session(ctx: AuthContext = Depends(get_current_user)) -> SessionInfo:
    """Validate a player's token for a game server holding a valid X-Server-Key.

    Deliberately minimal (no username/email) -- the caller's only need is
    "who is this and what can they do". The website checks its own session
    with GET /me instead, since a browser never holds a server key.
    """
    # frob:todo 01M8MJV0TPHYZD30EZJDFQSS80 add active_skin to SessionInfo so the game client can render the equipped skin
    return SessionInfo(user_id=ctx.user.id, role=ctx.user.role)
