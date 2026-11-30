+++
id = "01M8MK6869BDQ6JKF2BYV61E05"
title = "Harden the API: error shape, security headers, body limit, login limiter"
type = "task"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:25:46Z"
updated = "2026-11-29T21:26:01Z"
scope = ["src/hullbreach_server/app/**", "src/hullbreach_server/auth/**", "tests/unit/test_hardening.py"]

[[acceptance]]
text = "given the hardened API, when invalid, oversized or abusive requests arrive, then the unified 422 shape, security headers, 413 and per-client login limit apply"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
