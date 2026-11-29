"""The ops logging layer writes records to ops.log and drops terminal handlers."""

from __future__ import annotations

import logging
from pathlib import Path

from hullbreach_ops.logging_config import log_to_file


# frob:tests src/hullbreach_ops/logging_config.py::log_to_file
def test_log_to_file_replaces_terminal_handlers(tmp_path: Path) -> None:
    """Given a stream handler on the root logger, only the ops.log file handler remains."""
    root = logging.getLogger()
    saved = list(root.handlers)
    saved_level = root.level
    root.addHandler(logging.StreamHandler())
    root.setLevel(logging.DEBUG)
    try:
        log_to_file(tmp_path / "logs")
        logging.getLogger("hullbreach_ops.test").info("hello ops log")
        handlers = list(root.handlers)
        for handler in handlers:
            handler.flush()
    finally:
        for handler in list(root.handlers):
            root.removeHandler(handler)
            handler.close()
        for handler in saved:
            root.addHandler(handler)
        root.setLevel(saved_level)

    assert [type(h) for h in handlers] == [logging.FileHandler]
    assert "hello ops log" in (tmp_path / "logs" / "ops.log").read_text(
        encoding="utf-8"
    )


def test_log_format_names_time_level_and_logger() -> None:
    """The shared format carries timestamp, level, logger name and message."""
    from hullbreach_ops.logging_config import LOG_FORMAT

    assert LOG_FORMAT == "%(asctime)s %(levelname)s %(name)s: %(message)s"
