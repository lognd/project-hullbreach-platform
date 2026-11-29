+++
id = "01M8MJVCMH6RRYCMZAT3PR6346"
title = "Stable block grid and larger touch targets in the design editor"
type = "task"
category = "done"
outcome = "wont-fix"
priority = "medium"
points = 5
parent = "01M8MKK3GEPJ9TEHG0QJCJ16QB"
reporter = "lognd"
created = "2026-11-29T21:19:50Z"
updated = "2026-11-29T21:35:08Z"
scope = ["web/src/components/ship/**", "web/src/pages/DesignEditor.tsx", "web/tests/unit/DesignComponents.test.tsx"]

[[acceptance]]
text = "given a block placed at the grid edge, when the grid grows, then existing cells keep their on-screen size and position"
bound = false

[[acceptance]]
text = "given a 390px wide phone viewport, when the editor opens, then cells are at least 24px and the keyboard hint is hidden on touch"
bound = false
+++

UX round 2, tester B M1 and phone notes: the SVG viewBox grows mid-drag so cells rescale under the pointer, and phone cells are about 17px.

## Start here

- Files to read first: web/src/components/ship
- Test command: npm test (in web/)
- Who to ask: the platform team (open a PR comment on the polish branch)
