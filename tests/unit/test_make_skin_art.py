"""Unit tests for the skin-art generator's command-line entry point."""

from __future__ import annotations

import importlib.util
import logging
from pathlib import Path

import pytest

pytest.importorskip("PIL")

_SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "make_skin_art.py"


def _load():
    """Import scripts/make_skin_art.py by path (scripts/ is not a package)."""
    spec = importlib.util.spec_from_file_location("make_skin_art", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# frob:tests scripts/make_skin_art.py::main kind="unit"
def test_main_rejects_wrong_argument_count_and_a_missing_source_sprite(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    """main returns 2 for bad usage and 1 when player_ship.png is absent."""
    module = _load()
    with caplog.at_level(logging.ERROR, logger="make_skin_art"):
        assert module.main(["make_skin_art.py"]) == 2
        assert module.main(["make_skin_art.py", str(tmp_path)]) == 1
    assert "usage" in caplog.text
    assert "missing source sprite" in caplog.text
