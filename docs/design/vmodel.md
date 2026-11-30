# Sprint-1 V-model (`design/vmodel.grmb`)

Status: current

The V-model ties each requirement to the tests that verify it. It lives in
`design/vmodel.grmb`, a fragment (`part of hullbreach_sprint1;`) pulled into
the root model with `use "vmodel.grmb";` from `design/hullbreach.grmb`.
Every `ref` points at a real doc anchor and every `runnable` at a real
test, so `grimble check` fails (SYS011) when a test is renamed or removed.

## Shape

Five pairs of levels, left (requirement side) to right (test side):

| Level (requirement side) | Paired test level                 | What lives here                                   |
| ------------------------ | --------------------------------- | ------------------------------------------------- |
| `requirements`           | `customer_test`                   | one artifact per product area and per invariant   |
| `requirement_spec`       | `customer_test_plan`              | API contracts (public, auth, admin, player)       |
| `system_spec`            | `system_integration_test_plan`    | account flow, rating pipeline, build-and-serve    |
| `system_design`          | `subsystem_integration_test_plan` | database, web frontend, ops package               |
| `component_design`       | `component_unit_test`             | Elo, sessions and passwords, matchmaking, logging |

Each artifact is `req_<name>`; its verifying test is `t_<name>` with
`verifies req_<name>;`. Lower-level artifacts carry `satisfies` links up
to the requirement they serve.

## Coverage

Requirements (all verified at `customer_test`): auth and session, account
settings, account deletion, store and currency, catalog, matches with Elo,
leaderboard and matchmaking, game-server keys, admin, ship designs,
operability (doctor, demo, smoke), and INV-001 through INV-007, each tied
to its `invariants/INV-00N.md`. Runnables are pytest ids
(`tests/unit/test_x.py::test_name`), system tests under `tests/system/`,
and vitest ids (`web/tests/unit/X.test.tsx::[describe > it]`).

## Ownership and edges added with it

The model now owns every tracked file (SYS001), so ownership is explicit
rather than blanket: new nodes `hullbreach_server_services`,
`hullbreach_server_rating`, `hullbreach_ops` (INV-007: only `__main__`
imports it), `ops_scripts`, `web_public`, `ci_pipeline`, `project_docs`,
`invariant_ledger`, `design_model` and `project_config`. Every flow binds
a `producer` or `consumer` (SYS004/SYS009), and the Python import edges
that crossed nodes without a flow are declared as `attr local` flows
(SYS013). Capability grants (`may ... because=`) cover the filesystem,
process and network use of the ops package, scripts and the test suite.

## Known tool friction

grimble 0.532.0 reports MDL012 on every `kind test` vmodel and asks for
`verified_by SEL;` on the `verifies` target, but its parser reads
`verified_by` inside a `vmodel` as an `evidence` clause and rejects it
(MDL000). The `kind test` spelling is the only one that binds a runnable
today, so each test vmodel carries
`accept MDL012 because="...";`, a clause-form exception naming this reason.
Remove the clauses and switch the spelling when the parser accepts
`verified_by` on an artifact vmodel.

## Maintaining it

- Add a requirement: add `req_X` (with a doc `ref`) and `t_X` (with real
  `runnable`s and `verifies req_X;`) to `design/vmodel.grmb`.
- Rename a test: update the `runnable`; `grimble check` flags the stale id.
- Verify: `grimble check --text` and `frob check --text`.
