+++
id = "01M8MJV4M7PK0MYXTQCJJZ5V3N"
title = "Paginate the store catalog"
type = "task"
category = "todo"
priority = "medium"
points = 3
parent = "01M8MJTCTNNRZC41TPK6QETXCF"
reporter = "lognd"
created = "2026-11-29T21:19:42Z"
updated = "2026-11-29T21:19:42Z"
scope = ["web/src/pages/Store.tsx", "web/tests/unit/Store.test.tsx", "src/hullbreach_server/api/catalog.py"]

[[acceptance]]
text = "given the 124-item catalog, when the store opens, then at most one page of items renders with next and previous controls"
bound = false

[[acceptance]]
text = "given a search or category filter, when it changes, then paging resets to the first page"
bound = false
+++

UX round 2, tester C L6: all items render on one 29,000px page on phones.
