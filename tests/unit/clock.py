"""A fixed instant and a frozen session clock, so no test reads the wall time."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

import hullbreach_server.auth.sessions as sessions_module

FIXED_NOW = datetime(2030, 6, 1, 12, 0, tzinfo=timezone.utc)


def freeze_session_clock(monkeypatch: pytest.MonkeyPatch) -> datetime:
    """Pin the session clock (issue, resolve, revoke, rate limit) to FIXED_NOW."""
    monkeypatch.setattr(sessions_module, "current_time", lambda: FIXED_NOW)
    return FIXED_NOW
