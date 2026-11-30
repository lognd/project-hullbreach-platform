+++
id = "01M8MJV1MQXRJN648M85NB3SWV"
title = "Strip control and bidi characters from design names"
type = "task"
category = "todo"
priority = "medium"
points = 2
parent = "01M8MKK45T0VAJS0PQNX633SM3"
reporter = "lognd"
created = "2026-11-29T21:19:38Z"
updated = "2026-11-29T23:17:21Z"
labels = ["good-first"]
scope = ["src/hullbreach_server/api/designs.py", "tests/unit/test_designs.py"]

[[acceptance]]
text = "given a design name containing U+202E or other control characters, when it is saved, then the API rejects it with the unified 422 shape naming the name field"
bound = false

[[acceptance]]
text = "given an ordinary name with spaces and punctuation, when it is saved, then it is accepted unchanged"
bound = false
+++

UX round 2, tester C L7: an RTL override in a design name can visually spoof names in lists. Output is escaped already; this removes the spoofing vector at the boundary.

## Start here

- Files to read first: src/hullbreach_server/api/designs.py
- Test command: uv run --locked pytest tests/unit -q
- Who to ask: the platform team (open a PR comment on the polish branch)
