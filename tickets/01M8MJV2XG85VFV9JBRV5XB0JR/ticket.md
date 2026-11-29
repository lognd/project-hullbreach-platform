+++
id = "01M8MJV2XG85VFV9JBRV5XB0JR"
title = "Log in automatically after registration"
type = "task"
category = "done"
outcome = "wont-fix"
priority = "medium"
points = 2
parent = "01M8MKK265YSVD89RYV9D36VC0"
reporter = "lognd"
created = "2026-11-29T21:19:40Z"
updated = "2026-11-29T21:35:07Z"
labels = ["good-first"]
scope = ["web/src/pages/Register.tsx", "web/tests/unit/Register.test.tsx"]

[[acceptance]]
text = "given valid registration details, when the account is created, then the user is logged in and lands on their profile without retyping credentials"
bound = false

[[acceptance]]
text = "given the login call fails after a successful register, when the form resolves, then the user sees the existing Log in prompt with the username prefilled"
bound = false
+++

UX round 2, tester A finding 6: registration ends on a dead-end screen asking the new player to log in again.

## Start here

- Files to read first: web/src/pages/Register.tsx and web/src/session
- Test command: npm test (in web/)
- Who to ask: the platform team (open a PR comment on the polish branch)
