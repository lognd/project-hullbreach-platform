+++
id = "01M8MJV3QHT75PN76VDK8NNBGV"
title = "Redirect signed-in visitors away from login and register"
type = "task"
category = "todo"
priority = "medium"
points = 1
parent = "01M8MKK265YSVD89RYV9D36VC0"
reporter = "lognd"
created = "2026-11-29T21:19:41Z"
updated = "2026-11-29T21:33:03Z"
labels = ["good-first"]
scope = ["web/src/pages/Login.tsx", "web/src/pages/Register.tsx", "web/tests/unit/Login.test.tsx"]

[[acceptance]]
text = "given a signed-in user, when they open /login or /register, then they are sent to their profile"
bound = false
+++

UX round 2, tester C L9: both forms render for a signed-in user.

## Start here

- Files to read first: web/src/pages/Login.tsx and Register.tsx
- Test command: npm test (in web/)
- Who to ask: the platform team (open a PR comment on the polish branch)
