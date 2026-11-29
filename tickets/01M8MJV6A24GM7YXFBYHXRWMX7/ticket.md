+++
id = "01M8MJV6A24GM7YXFBYHXRWMX7"
title = "Move focus on route change and close the mobile menu on Escape"
type = "task"
category = "todo"
priority = "medium"
points = 2
parent = "01M8MKK3GEPJ9TEHG0QJCJ16QB"
reporter = "lognd"
created = "2026-11-29T21:19:43Z"
updated = "2026-11-29T21:33:07Z"
scope = ["web/src/components/Header.tsx", "web/src/components/Page.tsx", "web/tests/unit/Header.test.tsx"]

[[acceptance]]
text = "given a route change, when the new page renders, then focus moves to its main heading"
bound = false

[[acceptance]]
text = "given the open mobile menu, when Escape is pressed, then it closes and focus returns to the Menu button"
bound = false
+++

UX round 2, tester C L3 and L4 (accessibility).

## Start here

- Files to read first: web/src/components and web/src/App.tsx
- Test command: npm test (in web/)
- Who to ask: the platform team (open a PR comment on the polish branch)
