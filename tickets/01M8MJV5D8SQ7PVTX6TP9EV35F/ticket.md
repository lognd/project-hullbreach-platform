+++
id = "01M8MJV5D8SQ7PVTX6TP9EV35F"
title = "Starter credit and first-win call to action for new players"
type = "task"
category = "todo"
priority = "medium"
points = 2
parent = "01M8MKK2V8Z61TK2WSBS9NQB0M"
reporter = "lognd"
created = "2026-11-29T21:19:42Z"
updated = "2026-11-29T23:23:19Z"
labels = ["good-first"]
scope = ["src/hullbreach_server/services/currency.py", "web/src/pages/Store.tsx", "tests/unit/test_currency_grant.py"]

[[acceptance]]
text = "given a newly registered account, when it opens the store, then it sees either a one-time starter credit or an explicit earn-by-playing call to action next to the disabled buy buttons"
bound = false
+++

UX round 2, tester A finding 1: a fresh account cannot try buy or equip because every item is out of reach. Decide between a starter grant and a clearer CTA, then implement and document it.

## Start here

- Files to read first: web/src/pages/Store.tsx and src/hullbreach_server/services/currency.py
- Test command: uv run --locked pytest tests/unit -q; npm test (in web/)
- Who to ask: the platform team (open a PR comment on the polish branch)
