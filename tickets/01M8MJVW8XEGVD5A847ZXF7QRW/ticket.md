+++
id = "01M8MJVW8XEGVD5A847ZXF7QRW"
title = "Designs page and block-grid ship editor"
type = "task"
category = "done"
outcome = "done"
priority = "medium"
points = 5
reporter = "lognd"
created = "2026-11-29T21:20:06Z"
updated = "2026-11-29T21:20:31Z"
scope = ["web/src/pages/Designs.tsx", "web/src/pages/DesignEditor.tsx", "web/src/components/ship/**"]

[[acceptance]]
text = "given a signed-in player, when they open /designs, then they can create, edit, save and delete ship designs with live point and block budgets"
bound = true
+++

Shipped in the demo build; filed after the fact so its changelog fragment names a ledger ticket.
