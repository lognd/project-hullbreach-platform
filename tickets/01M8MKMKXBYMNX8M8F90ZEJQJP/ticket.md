+++
id = "01M8MKMKXBYMNX8M8F90ZEJQJP"
title = "Design editor usability: fixed grid, discard confirm, save reason, legend"
type = "task"
category = "done"
outcome = "done"
priority = "medium"
points = 3
reporter = "lognd"
created = "2026-11-29T21:33:36Z"
updated = "2026-11-29T21:33:56Z"
scope = ["web/src/components/ship/**", "web/src/pages/DesignEditor.tsx", "web/tests/unit/DesignComponents.test.tsx"]

[[acceptance]]
text = "given the design editor, when a player edits, then the grid stays fixed and Save explains why it is disabled"
bound = true
+++

Shipped on the polish branch; ticket filed after the fact so its changelog fragment names a ledger ticket.
