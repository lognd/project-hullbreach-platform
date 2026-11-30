"""The doctor.sh helper functions behave as documented (run in a real bash)."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

_ROOT = Path(__file__).resolve().parents[2]
_SCRIPT = _ROOT / "doctor.sh"
_LOG = _ROOT / "scripts" / "log.sh"

pytestmark = pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")


def _helpers() -> str:
    """Return the output helpers (scripts/log.sh) plus `have` from doctor.sh."""
    text = _SCRIPT.read_text(encoding="utf-8")
    start = text.index("have() {")
    end = text.index('kind="linux"')
    return _LOG.read_text(encoding="utf-8") + text[start:end]


def _run(snippet: str, stdin: str = "") -> subprocess.CompletedProcess[str]:
    """Run `snippet` in bash after defining the doctor.sh helpers."""
    return subprocess.run(
        ["bash", "-c", _helpers() + snippet],
        input=stdin,
        capture_output=True,
        text=True,
        check=False,
    )


# frob:tests scripts/log.sh::say
def test_say_prints_its_arguments_on_one_line() -> None:
    """Given several words, say prints them space-joined with one newline."""
    result = _run('say hello "big world"')

    assert result.stdout == "hello big world\n"


# frob:tests doctor.sh::have
def test_have_reports_whether_a_command_exists() -> None:
    """Given a real and a missing command, have succeeds only for the real one."""
    assert _run("have bash").returncode == 0
    assert _run("have no-such-command-for-hullbreach").returncode == 1


# frob:tests scripts/log.sh::ask_yes
def test_ask_yes_declines_without_a_keyboard() -> None:
    """Given stdin that is not a terminal, ask_yes explains and returns 1 unasked."""
    result = _run('ask_yes "Install?"', stdin="y\n")

    assert result.returncode == 1
    assert "not asking" in result.stdout
