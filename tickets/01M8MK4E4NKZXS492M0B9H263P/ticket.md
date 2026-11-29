+++
id = "01M8MK4E4NKZXS492M0B9H263P"
title = "Fix browser UX audit findings across settings, store, titles and navigation"
type = "bug"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:24:46Z"
updated = "2026-11-29T21:25:45Z"
scope = ["web/src/**", "web/tests/unit/UxFixes.test.tsx"]

[[acceptance]]
text = "given the audited pages, when the UX fixes are applied, then settings save feedback, form rules, store credits, page titles, skip link and mobile nav behave as the audit expects"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
