+++
id = "01M8MK6RGKDB5JPD2FWF08TXGC"
title = "Fix void-match crash, voided match detail, username squatting, weak passwords and ignored config"
type = "bug"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:26:02Z"
updated = "2026-11-29T21:26:27Z"
scope = ["src/hullbreach_server/**", "tests/unit/**"]

[[acceptance]]
text = "given the fixed server, when a match is voided, a deleted username is reused, a weak password is set or HULLBREACH_CONFIG is missing, then each case is handled correctly"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
