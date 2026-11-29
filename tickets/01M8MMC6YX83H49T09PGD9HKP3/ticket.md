+++
id = "01M8MMC6YX83H49T09PGD9HKP3"
title = "Operators can keep the public API from being flooded"
type = "story"
category = "todo"
priority = "medium"
points = 5
parent = "01M8MJTCTNNRZC41TPK6QETXCF"
reporter = "lognd"
created = "2026-11-29T21:46:30Z"
updated = "2026-11-29T23:08:41Z"
persona = "a hullbreach match player"
capability = "rely on per-client request limits on every foreign-facing endpoint"
outcome_text = "one client cannot starve the platform"

[[acceptance]]
text = "given a client exceeding the per-client limit, when it keeps calling an endpoint, then it receives 429 with Retry-After"
bound = false
+++

Design-model findings FLOW003 list the foreign-facing flows with no declared rate.
