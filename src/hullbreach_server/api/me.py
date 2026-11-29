"""The signed-in player's own resources under /api/v1/me: the profile
aggregate (T-0031), its edit (T-0034) and the match history (T-0059), per
docs/index.md#player-api.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from hullbreach_server.api.errors import error_content
from hullbreach_server.auth import (
    AuthContext,
    ConflictResponse,
    DeleteMeRequest,
    ErrorDetail,
    UpdateMeRequest,
    UserProfile,
    clear_session_cookie,
    get_current_user,
)
from hullbreach_server.db import get_db
from hullbreach_server.logging import get_logger
from hullbreach_server.services.account_deletion import delete_account
from hullbreach_server.services.catalog import OwnedItem, list_inventory
from hullbreach_server.services.currency import balance
from hullbreach_server.services.equip import SkinRef, equip, unequip
from hullbreach_server.services.matches import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    MatchDetail,
    MatchPage,
    current_rating,
    match_detail,
    match_page,
)
from hullbreach_server.services.profile import MeResponse, build_me, update_profile

_log = get_logger(__name__)

router = APIRouter()


# frob:tests tests/unit/test_me.py::test_get_me_returns_all_five_sections
# frob:tests tests/unit/test_me.py::test_get_me_without_token_returns_401
# frob:doc docs/index.md#player-api
@router.get(
    "",
    response_model=MeResponse,
    responses={401: {"model": ErrorDetail, "description": "Token invalid"}},
)
def get_me(
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_current_user)
) -> MeResponse:
    """Return the caller's profile, balance, rating, inventory and last five matches."""
    me = build_me(db, ctx.user)
    _log.info("served profile for user %s", ctx.user.id)
    return me


# HTTP status for each way a profile edit can be refused.
_UPDATE_ERROR_STATUS = {"forbidden": 403, "conflict": 409, "invalid": 422}


# frob:tests tests/unit/test_me_edit.py::test_patch_me_username_changes_without_current_password
# frob:tests tests/unit/test_me_edit.py::test_patch_me_email_with_wrong_current_password_returns_403
# frob:tests tests/unit/test_me_edit.py::test_patch_me_duplicate_username_returns_409
# frob:tests tests/unit/test_me_edit.py::test_password_change_revokes_every_other_session
# frob:doc docs/index.md#player-api
@router.patch(
    "",
    response_model=UserProfile,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        403: {"model": ConflictResponse, "description": "Current password wrong"},
        422: {
            "model": ConflictResponse,
            "description": "Invalid body, or current_password missing for an "
            "email or password change",
        },
        409: {"model": ConflictResponse, "description": "Field already taken"},
    },
)
def patch_me(
    payload: UpdateMeRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> UserProfile | JSONResponse:
    """Change the caller's username, email or password; 403/409 name the field."""
    result = update_profile(db, ctx.user, ctx.session, payload)
    if result.is_err:
        error = result.danger_err
        return JSONResponse(
            status_code=_UPDATE_ERROR_STATUS[error.kind],
            content={"detail": error.detail, "field": error.field},
        )
    user = result.danger_ok
    return UserProfile.from_user(
        user, current_rating(db, user.id), balance(db, user.id)
    )


# frob:ticket 01M2H5T11594WX75ZK5S9FQ3HQ
# frob:tests tests/unit/test_me_delete.py::test_delete_me_anonymizes_and_keeps_match_history
# frob:tests tests/unit/test_me_delete.py::test_delete_me_with_wrong_password_returns_403_and_changes_nothing
# frob:tests tests/unit/test_me_delete.py::test_delete_me_with_cookie_needs_csrf_and_clears_cookie
# frob:doc docs/index.md#player-api
@router.delete(
    "",
    status_code=204,
    response_class=Response,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        403: {"model": ConflictResponse, "description": "Current password wrong"},
    },
)
def delete_me(
    payload: DeleteMeRequest,
    request: Request,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> Response:
    """Delete the caller's account (password required): anonymize it, drop sessions, clear the cookie."""  # noqa: E501
    result = delete_account(db, ctx.user, payload.current_password)
    if result.is_err:
        error = result.danger_err
        return JSONResponse(
            status_code=403, content={"detail": error.detail, "field": error.field}
        )
    out = Response(status_code=204)
    clear_session_cookie(
        out,
        request.app.state.cfg.cors_origins,
        request.app.state.cfg.session_cookie_secure,
    )
    return out


# frob:tests tests/unit/test_me_matches.py::test_get_me_matches_pages_with_cursor
# frob:tests tests/unit/test_me_matches.py::test_get_me_matches_empty_history
# frob:tests tests/unit/test_me_matches.py::test_get_me_matches_bad_cursor_returns_422
# frob:doc docs/index.md#player-api
@router.get(
    "/matches",
    response_model=MatchPage,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        422: {"model": ConflictResponse, "description": "Cursor invalid"},
    },
)
def get_my_matches(
    cursor: str | None = None,
    limit: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> MatchPage | JSONResponse:
    """Return one page of the caller's matches, newest first, from `cursor`."""
    result = match_page(db, ctx.user, cursor, limit)
    if result.is_err:
        return JSONResponse(
            status_code=422, content={"detail": "invalid cursor", "field": "cursor"}
        )
    page = result.danger_ok
    _log.info("served %d history matches for user %s", len(page.items), ctx.user.id)
    return page


# frob:ticket 01M5XX2BAE2XG6RGMKF1DZ28QJ
# frob:tests tests/unit/test_me_match_detail.py::test_match_detail_shows_both_players_and_the_elo_delta
# frob:tests tests/unit/test_me_match_detail.py::test_match_detail_is_visible_to_the_other_participant
# frob:tests tests/unit/test_me_match_detail.py::test_match_detail_unknown_id_is_404
# frob:tests tests/unit/test_me_match_detail.py::test_match_detail_hides_matches_the_caller_did_not_play
# frob:tests tests/unit/test_me_match_detail.py::test_match_detail_requires_auth
# frob:doc docs/index.md#player-api
@router.get(
    "/matches/{match_id}",
    response_model=MatchDetail,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        404: {"model": ErrorDetail, "description": "No such match for the caller"},
    },
)
def get_my_match(
    match_id: uuid.UUID,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> MatchDetail | JSONResponse:
    """Return one of the caller's matches in full; 404 if unknown or not theirs."""
    result = match_detail(db, ctx.user, match_id)
    if result.is_err:
        return JSONResponse(
            status_code=404, content=error_content("match not found", "match_id")
        )
    _log.info("served match %s for user %s", match_id, ctx.user.id)
    return result.danger_ok


# frob:ticket 01M2H5T121VAJY5NDGSEH8PTH7
# frob:tests tests/unit/test_catalog.py::test_me_inventory_lists_owned_items
# frob:tests tests/unit/test_catalog.py::test_me_inventory_requires_auth
# frob:doc docs/index.md#catalog
@router.get(
    "/inventory",
    response_model=list[OwnedItem],
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        503: {"model": ErrorDetail, "description": "Database unavailable"},
    },
)
def get_my_inventory(
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_current_user)
) -> list[OwnedItem] | JSONResponse:
    """Return every item the caller owns, oldest acquisition first."""
    result = list_inventory(db, ctx.user.id)
    if result.is_err:
        return JSONResponse(
            status_code=503, content={"detail": "inventory unavailable"}
        )
    owned = result.danger_ok
    _log.info("served %d inventory item(s) for user %s", len(owned), ctx.user.id)
    return owned


# HTTP status for each way an equip can be refused.
_EQUIP_ERROR_STATUS = {"unknown_item": 404, "not_owned": 403}


# frob:ticket 01M2H5T117A35Q8AA9THRZTTYB
# frob:doc docs/index.md#equipped-skin
class EquipRequest(BaseModel):
    """PUT /me/equipped's body: the owned item to equip."""

    item_id: uuid.UUID


# frob:ticket 01M2H5T117A35Q8AA9THRZTTYB
# frob:tests tests/unit/test_active_skin.py::test_equip_owned_skin_shows_on_me
# frob:tests tests/unit/test_active_skin.py::test_equip_unowned_skin_is_403
# frob:tests tests/unit/test_active_skin.py::test_equip_unknown_skin_is_404
# frob:tests tests/unit/test_active_skin.py::test_equip_requires_auth
# frob:doc docs/index.md#equipped-skin
@router.put(
    "/equipped",
    response_model=SkinRef,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        403: {"model": ErrorDetail, "description": "Item not owned"},
        404: {"model": ErrorDetail, "description": "Unknown item"},
    },
)
def put_equipped(
    payload: EquipRequest,
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> SkinRef | JSONResponse:
    """Equip an owned item for the caller; 403 if unowned, 404 if unknown."""
    result = equip(db, ctx.user.id, payload.item_id)
    if result.is_err:
        error = result.danger_err
        return JSONResponse(
            status_code=_EQUIP_ERROR_STATUS[error.kind],
            content=error_content(error.detail, "item_id"),
        )
    return result.danger_ok


# frob:ticket 01M5XYWVF56BWJXQ43EBP9FP8F
# frob:tests tests/unit/test_active_skin.py::test_unequip_clears_the_skin
# frob:tests tests/unit/test_active_skin.py::test_unequip_with_nothing_equipped_is_204
# frob:tests tests/unit/test_active_skin.py::test_unequip_requires_auth
# frob:doc docs/index.md#equipped-skin
@router.delete(
    "/equipped",
    status_code=204,
    response_class=Response,
    responses={
        401: {"model": ErrorDetail, "description": "Token invalid"},
        503: {"model": ErrorDetail, "description": "Store unavailable, retry"},
    },
)
def delete_equipped(
    db: Session = Depends(get_db),
    ctx: AuthContext = Depends(get_current_user),
) -> Response:
    """Unequip the caller's skin; 204 whether or not one was equipped."""
    result = unequip(db, ctx.user.id)
    if result.is_err:
        return JSONResponse(
            status_code=503, content={"detail": result.danger_err.detail}
        )
    return Response(status_code=204)
