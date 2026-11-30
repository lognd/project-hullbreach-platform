"""The ops package's logging layer: where operator-command log records are routed."""

from __future__ import annotations

import logging
from pathlib import Path

LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s: %(message)s"

_log = logging.getLogger(__name__)


# frob:ticket 01M8MKQNAC1V8K4CW9V3KRK8PF
# frob:tests tests/unit/test_ops_logging_config.py::test_log_to_file_replaces_terminal_handlers
def log_to_file(logs_dir: Path) -> None:
    """Send log records to ops.log instead of the terminal the operator reads."""
    logs_dir.mkdir(parents=True, exist_ok=True)
    handler = logging.FileHandler(logs_dir / "ops.log", encoding="utf-8")
    handler.setFormatter(logging.Formatter(LOG_FORMAT))
    handler.setLevel(logging.DEBUG)
    root = logging.getLogger()
    for old in list(root.handlers):
        root.removeHandler(old)
    root.addHandler(handler)
    _log.debug("ops log routed to %s", logs_dir / "ops.log")
