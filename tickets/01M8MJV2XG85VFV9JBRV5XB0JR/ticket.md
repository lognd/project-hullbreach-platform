+++
id = "01M8MJV2XG85VFV9JBRV5XB0JR"
title = "Log in automatically after registration"
type = "task"
category = "todo"
priority = "medium"
points = 2
parent = "01M8MJTCTNNRZC41TPK6QETXCF"
reporter = "lognd"
created = "2026-11-29T21:19:40Z"
updated = "2026-11-29T21:19:40Z"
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

- Files to read first: <TODO: list the files>
- Test command: <TODO: the command that runs the tests>
- Who to ask: <TODO: a handle or channel>
