+++
id = "01M8MKND19B6QS6D3A54K14S8K"
title = "Expired sessions and pending submit states in the web client"
type = "task"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:34:02Z"
updated = "2026-11-29T21:34:22Z"
scope = ["web/src/session/**", "web/src/components/useSubmitting.ts", "web/src/pages/Register.tsx", "web/tests/unit/Register.test.tsx"]

[[acceptance]]
text = "given an expired session, when a request returns 401, then the player is sent to login with a message"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
