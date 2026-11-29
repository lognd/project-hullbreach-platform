+++
id = "01M8MMC7GKXMEAX1BJP54E16KW"
title = "Add per-client request rate limits to register, logout, session check and readiness"
type = "task"
category = "todo"
priority = "medium"
points = 5
parent = "01M8MMC6YX83H49T09PGD9HKP3"
reporter = "lognd"
created = "2026-11-29T21:46:30Z"
updated = "2026-11-29T21:46:30Z"
labels = ["good-first"]
scope = ["src/hullbreach_server/app/hardening.py", "tests/unit/test_hardening.py", "docs/index.md", "design/hullbreach.grmb"]

[[acceptance]]
text = "given more than the configured requests per minute from one client, when it calls register, logout, session check or ready, then it receives 429 with Retry-After"
bound = false

[[acceptance]]
text = "given the limits are implemented, when the design model is checked, then each flow declares its rate and the FLOW003 exceptions are removed"
bound = false
+++

Today only login has a limiter. Add a per-client limiter in hardening middleware, declare rates on the flows in design/hullbreach.grmb and delete the accept FLOW003 clauses.

## Start here

- Files to read first: src/hullbreach_server/app/hardening.py and src/hullbreach_server/auth/sessions.py (the login limiter)
- Test command: uv run --locked pytest tests/unit/test_hardening.py -q
- Who to ask: the platform team (open a PR comment on the polish branch)
