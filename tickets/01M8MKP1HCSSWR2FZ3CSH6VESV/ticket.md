+++
id = "01M8MKP1HCSSWR2FZ3CSH6VESV"
title = "API error shape, security headers and public routes documented"
type = "task"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:34:23Z"
updated = "2026-11-29T21:34:32Z"
scope = ["src/hullbreach_server/app/**", "src/hullbreach_server/api/**", "tests/unit/test_error_messages.py"]

[[acceptance]]
text = "given any API error, when it is returned, then the body has detail, field and errors"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
