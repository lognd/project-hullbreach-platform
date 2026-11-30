+++
id = "01M8MJVBWS9RY7PX1GGJ5C2XXA"
title = "Lock out per client and username instead of per username alone"
type = "bug"
category = "todo"
priority = "high"
points = 3
parent = "01M8MJTCTNNRZC41TPK6QETXCF"
reporter = "lognd"
created = "2026-11-29T21:19:49Z"
updated = "2026-11-29T21:19:49Z"
scope = ["src/hullbreach_server/auth/sessions.py", "src/hullbreach_server/app/hardening.py", "tests/unit/test_hardening.py", "tests/unit/test_auth_login.py"]

[[acceptance]]
text = "given five failed logins for a username from one client, when a second client logs in with the correct password, then that login succeeds"
bound = false

[[acceptance]]
text = "given five failed logins from one client for one username, when that client retries, then it receives 429 with Retry-After"
bound = false
+++

UX round 2, tester C L1: the lockout is keyed by username only, so anyone can lock out a known player (for example a leaderboard name) indefinitely. Key by client plus username.
