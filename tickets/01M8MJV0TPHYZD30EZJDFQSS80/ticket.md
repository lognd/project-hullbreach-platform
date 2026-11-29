+++
id = "01M8MJV0TPHYZD30EZJDFQSS80"
title = "Add active_skin to the game-server session response"
type = "task"
category = "todo"
priority = "medium"
points = 2
parent = "01M8MKK45T0VAJS0PQNX633SM3"
reporter = "lognd"
created = "2026-11-29T21:19:38Z"
updated = "2026-11-29T21:32:59Z"
labels = ["good-first"]
scope = ["src/hullbreach_server/auth/schemas.py", "src/hullbreach_server/api/auth.py", "tests/unit/test_auth_game.py", "docs/index.md"]

[[acceptance]]
text = "given a player with an equipped skin, when a game server calls GET /api/v1/auth/session, then the response carries that skin id"
bound = false

[[acceptance]]
text = "given a player with no equipped skin, when the session is validated, then active_skin is null"
bound = false
+++

The TODO marker in api/auth.py session(): the game client needs the equipped skin to render the ship. The equip endpoints already exist (S12); this only exposes the id on SessionInfo.

## Start here

- Files to read first: src/hullbreach_server/api/auth.py and auth/schemas.py
- Test command: uv run --locked pytest tests/unit -q
- Who to ask: the platform team (open a PR comment on the polish branch)
