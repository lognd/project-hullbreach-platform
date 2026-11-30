from __future__ import annotations

import logging


# frob:tests tests/unit/test_logging.py::test_below_level_filter_passes_records_below_threshold
# frob:doc docs/index.md#public-api
class BelowLevelFilter(logging.Filter):
    """Pass only records with levelno strictly below the configured threshold."""

    def __init__(self, below: str = "WARNING") -> None:
        """Build the filter from a stdlib level name (case-insensitive).

        Raises ValueError for an unknown name so a typo in config.toml fails
        at dictConfig time instead of silently mis-routing records.
        """
        super().__init__()
        # T-3277: logging.getLevelNamesMapping() is a real dict lookup, not
        # a runtime-resolved attribute indirection (OPAQUE001's
        # python:runtime:getattr-dynamic-name pattern) -- `getattr(logging,
        # below.upper(), ...)` reads as a dynamic capability probe even
        # though `below` is always one of the fixed stdlib level names.
        levels = logging.getLevelNamesMapping()
        if below.upper() not in levels:
            raise ValueError(
                f"unknown log level name {below!r}; expected one of {sorted(levels)}"
            )
        self._below = levels[below.upper()]

    def filter(self, record: logging.LogRecord) -> bool:
        """Return True when the record is strictly below the threshold."""
        # frob:doc docs/index.md#public-api
        return record.levelno < self._below
