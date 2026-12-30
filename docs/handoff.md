# Where things stand

For whoever picks this up next, a person or an agent. Written on 29 December 2026. When something here stops being true, change it or take it out.

Read `CLAUDE.md` first for the rules, then `monorepo-plan.md` for the design and `roadmap.md` for what's next.

## State

- `main` passes `./check`, here on Linux and in CI on GitHub (Ubuntu 24.04, about three minutes).
- Everything on the roadmap marked "prototype" works and is tested. Nothing is fit for production.
- Nothing has been released. `conformance/promises/` holds a first version to compare with, not a promise to anyone.

## Who has what

| Work | Who |
|---|---|
| Measuring several servers on more cores | Another agent, since 29 December 2026 |
| Code review | The same |
| Making it easy to try things by hand | The same |
| Everything under "Next" in `roadmap.md` | Nobody yet |

More than one of us pushes here. Fetch before you start and again before you push, and work on a branch if it takes more than a sitting. Tick your row off here when it's done.

## Try it by hand

Run `./setup` once. Each app uses port 8096, so run one at a time.

**accounts**, several servers that share one file:

```sh
blood build accounts.main -o build/accounts && ACCOUNTS_FILE=/tmp/try.jsonl ./build/accounts
curl -d '{"name":"Ada","email":"ada@x.io"}' -H 'Content-Type: application/json' http://127.0.0.1:8096/accounts
curl http://127.0.0.1:8096/accounts/1
```

- The same email again gives a 409. `{"name":" ","email":"nope"}` gives a 400 that names both mistakes.
- Kill it with `kill -9` and start it again: Ada is still there.
- Start a second one on the same file: it refuses and says why.

**rooms**, every awkward case, with our explorer:

```sh
blood build rooms.main -o build/rooms && ./build/rooms
```

- Open `http://localhost:8096/docs` and pick "Close a room". The tokens `staff`, `guest` and `unlucky` give a 200, a 403 and a 500.
- Raise both guns: HTTP and agents should agree.
- `DOCS=scalar ./build/rooms` shows Scalar instead.

**orders**, only its own customer may cancel. Same steps with `orders.main`. The tokens are `ada` and `bob`.

**Without a server:** `PRINT_OPENAPI=1`, `PRINT_CLIENT=1`, `PRINT_FETCH=1` and `PRINT_ACCESS=1` print what an app publishes and stop. `rooms` and `accounts` have all four.

## Never tried

These are gaps in what we know, not known faults:

- **A Mac.** Nothing here has run on one. See below.
- **More than two cores.** We only had two, and the load generator needs one.
- **Safari and Firefox.** The explorer is tested in Chromium only.
- **A screen reader.** We looked at what the browser would tell one, not at how it sounds.
- **A token from a real sign-in service.** Ours runs on the same machine, over plain `http`. Fetching keys over `https` has been tried, with Google's and GitHub's.
- **A real client such as Claude.** Agents are tested with the official TypeScript client.
- **QUERY through a proxy,** or on Azure Functions.
- **An API with hundreds of operations.** The largest has eight.

## On a Mac

- **Several servers may not share the work.** `serve_together` gives each server its own listener on one port. Linux spreads callers over them. macOS lets them share the port but doesn't spread: [BIND saw one worker get everything](https://gitlab.isc.org/isc-projects/bind9/-/issues/2137). So numbers from a Mac will probably show no gain, which says nothing about Linux. Measure on Linux, or in a Linux container with several cores.
- If that's confirmed, the fix is probably one listener that every server takes callers from. Blood's `http.serve_on` borrows its listener, so it may be a small change. Not tried.
- Saving should be slower. Blood asks a Mac's disk to really write, which takes longer than Linux's `fsync` on many machines.
- `performance.md` pins programs to a core with `taskset`, which is Linux only.

## For a code review

Where a mistake would hurt most, and what already guards it:

| Where | Why it matters | Guard |
|---|---|---|
| `access.blood`, `jwt.blood`, `ring.blood`, `keyring.blood` | Lets the wrong person in | Unit tests, the official MCP client, `conformance/access/` |
| `server.blood`: `turned_away`, `is_our_own_page` | Lets a strange web page act for you | Unit tests and a real browser |
| `plain_call.blood` | A second reading of MCP, which must never accept more than Blood's | Falls back to Blood's `mcp` when unsure |
| `examples/accounts/storage` | Loses or doubles an account | Power cuts at every step, a race, `kill -9` |
| `mask.blood`, `recording.blood` | Leaves a person in a test file | `conformance/recordings.py` |
| `change.blood` | Calls a breaking change safe | Old clients meet new answers |
| `explorer/page.js` | People paste tokens there | A real browser, and a strict content policy |

Newest, so least looked at: `together.blood`, the two locks in `storage.blood`, `explorer.blood`, `explorer/page.js` and `fetch.blood`.

Worth asking: what happens to the servers that share a program when one handler stops it with an overflow? They all go. That's known, see "Known limits" in `monorepo-plan.md`.

An earlier independent review, on 27 December 2026, found serious faults that our own tests had missed. They're fixed. Expect this one to find some too.

## Settled, unless you have a new reason

- Functions and types, with no annotations on handlers. Rust-style brackets.
- *Domain Modeling Made Functional* decides how we model.
- Tools are listed apart from bindings, and nothing reaches agents by default.
- Failures callers must handle are breaking changes when added.
- Servers share storage as threads in one program, not as separate programs.
- Our explorer is ordinary HTML. Blood UI draws on a canvas, so its text can't be selected or searched.
- Commits made by Claude say so.

## Known to be stale or missing

- `performance.md` was measured on several machines and days. Compare within a table, not between them.
- There's no guide for someone new to Akimbo, only the README and the examples.
- No `CONTRIBUTING.md`, issue templates or releases.
