# Where things stand

For whoever picks this up next, a person or an agent. Updated on 1 January 2027. When something here stops being true, change it or take it out.

Read `CLAUDE.md` first for the rules, then `monorepo-plan.md` for the design and `roadmap.md` for what's next.

## State

- `main` passes `./check` in CI on GitHub (Ubuntu 24.04, about six minutes). On a Mac it passes too, but five of its scripts need npm packages and haven't run there: the official MCP client, its sign-in, the OpenAPI validator, and two of the pages in a browser. One test runs only in CI, in a job of its own: `conformance/real_token.py` needs a token that GitHub gives to nobody else.
- Every morning, a run called "Newest Blood" does two things with Blood's latest release. "A newer Blood" in `monorepo-plan.md` says what to do about either.
  - `newest-blood` tries `main` with it. If that's red, the release breaks something here, and `main` itself is fine.
  - `newcomer` follows the README's steps and the guide, with our last release. If that's red, nobody new gets in.
- Everything on the roadmap marked "prototype" works and is tested. Nothing is fit for production.
- `v0.1.2` is the latest release, for Blood 0.0.30. `CHANGELOG.md` says what's in it, and "A release" in `monorepo-plan.md` how to make the next. `conformance/promises/` holds what the example apps promised their callers in it.

## Who has what

| Work | Who |
|---|---|
| Everything under "Next" in `roadmap.md` | Nobody yet |

Add a row when you start, and take it out when it's done. More than one of us pushes here. Fetch before you start and again before you push, and work on a branch if it takes more than a sitting.

## For the next release

What changes for somebody who has an app goes here first, and into `CHANGELOG.md` with the release.

- **An app with `akimbo.SignedBy` or `akimbo.Jwt` names its cryptography.** To keep what it has, add `akimbo.Unaudited` to what `main` provides. Or choose AWS-LC: see "Choose your cryptography" in the README. Until then Blood says that the layer "needs `crypto.Crypto`, which nothing provides here". A test that calls `akimbo.claims_in` needs the same. Callers won't notice. Then the README can stop saying that this is new on `main`.
- **Every `main` says `needs { std.Log }`,** as in `pub fn main() needs { std.Log } fails { ... }`. So does a function of your own that serves a `Door`. A test that provides `akimbo.Server` or `akimbo.Guarded` also provides `std.Log.Null`. Until then Blood says that the layer "needs `std.Log`, which nothing provides here". Whoever reads what's printed will see that each line starts with `akimbo: ` now. Callers won't notice. To keep what went wrong, see "When something breaks" in the README. That can then stop saying that this is new on `main`, and step 1 of the guide that it comes with the next release.
- **If your app already has a log, what breaks goes there** from now on, and no longer to standard error.
- **Only if you call them yourself:** `Described.complain` takes the place of `complaint`, `Described.explain` says why when it can't, a `Keyring` also says whether it `has_keys`, and `Folder` needs `std.Log`.

## Try it by hand

With Blood installed, and [our version of it in use](../README.md#try-the-examples), this is enough. It's the smallest app:

```sh
blood pkg fetch
blood run small.main
```

And in another terminal:

```sh
curl http://127.0.0.1:8096/accounts/1
```

`store`, `rooms`, `orders` and `accounts` start the same way. Each uses port 8096, so run one at a time. `./setup` is for `./check`: it also installs npm packages and a browser.

**accounts**, which keeps its accounts in a file, and has 32 workers so that a save holds nobody up:

```sh
blood build accounts.main -o build/accounts && ACCOUNTS_FILE=/tmp/try.jsonl ./build/accounts
curl -d '{"name":"Ada","email":"ada@x.io"}' -H 'Content-Type: application/json' http://127.0.0.1:8096/accounts
curl http://127.0.0.1:8096/accounts/1
```

- The same email again gives a 409. `{"name":" ","email":"nope"}` gives a 400 that names both mistakes.
- Kill it with `kill -9` and start it again: Ada is still there.
- Start a second one on the same file: it refuses and says why.
- Use `ACCOUNTS_DB=/tmp/try.db` instead of `ACCOUNTS_FILE`, and all of it is in an SQLite database. `sqlite3 /tmp/try.db 'SELECT * FROM accounts'` shows it, also while the server runs.

**rooms**, every awkward case, with our explorer:

```sh
blood build rooms.main -o build/rooms && ./build/rooms
```

- Open `http://localhost:8096/docs` and pick "Close a room". The tokens `staff`, `guest` and `unlucky` give a 200, a 403 and a 500.
- Shoot the door instead of pressing Send. Cancel booking 404 to find a wall behind it, and stop the server to see the torches go out.
- Raise both guns: HTTP and agents should agree.
- `DOCS=scalar ./build/rooms` shows Scalar instead.

**orders**, only its own customer may cancel. Same steps with `orders.main`. The tokens are `ada` and `bob`.

**Without a server:** `PRINT_OPENAPI=1`, `PRINT_EFFECT=1`, `PRINT_FETCH=1` and `PRINT_ACCESS=1` print what an app publishes and stop. `rooms` and `accounts` have all four.

## From another project

"Start an app of your own" in the README has the steps. `./check` follows them with the framework as it is in your checkout: see `conformance/another_project.py`.

- **`blood pkg add` alone doesn't do it.** Akimbo needs permissions that only your own project can give, so people paste a whole `package.blood`.
- **A fetched package may do less than ours do here.** Blood refuses `dbg` in one, and any layer that touches the host. That goes for its tests too, unless their file is called `*_tests.blood`. Until 31 December 2026 this stopped `blood check` in everybody else's project, and every test that replays a recording. We only noticed when we tried.
- **The README's steps name our last release,** not `main`. Leave them alone until the next one.
- **They also say which Blood to use.** From 0.0.29 on, it refuses a project that's pinned to an older one. So on the evening of 31 December 2026 our steps stopped working for everybody who had just installed Blood. Nothing of ours noticed, because every check ran with the pinned one. `python3 conformance/another_project.py --published`, and then `guide.py` with the same option, now follow them with the Blood that's installed and the release from GitHub.
- **To see what somebody else sees,** run the script and look in `build/another_project/store`.
- **The guide goes on from there.** `conformance/guide.py` builds its video store in that same project, one step after another, and stops where the guide promises something that isn't so. It needs the other script to have run first. To see the store by itself, run `blood run store.main`.

## Never tried

These are gaps in what we know, not known faults:

- **A database on another machine.** Ours is SQLite, which is a file. Blood has a package for Postgres, `pg`, that we haven't tried.
- **Workers under load on Linux, or on a machine with few cores.** `./check` uses them on Linux, but every number we have comes from a Mac with 12 cores.
- **Several servers on more than two cores, on Linux.** We only had two there, and the load generator needs one.
- **Safari itself, and a screen reader.** The explorer is tested in Chromium. On 31 December 2026 it also passed in Firefox and in WebKit, Safari's engine. We looked at what a browser would tell a screen reader, not at how it sounds.
- **The explorer's own sounds.** We measured how loud they are. Nobody has listened to them.
- **A sign-in service where people sign in.** The only real one whose tokens we've checked is GitHub's, which vouches for CI runs: `conformance/real_token.py`, since 31 December 2026. Its tokens are signed with RS256 and carry no scopes. So nobody has tried a real token with a scope, or one signed with ES256 or EdDSA.
- **Claude calling a tool, or signing in.** Claude Code 2.1.329 connects to `rooms` and lists its tools, tried on 30 December 2026. The rest is only tested with the official TypeScript client.
- **AWS-LC on Windows,** or on Linux with an Arm processor. We've tried it on a Mac with Apple's chip, and CI tries it on Linux with an Intel or AMD one.
- **A log that writes to a file, or sends to a service.** Of Blood's own, we've only tried `log.Stderr`.
- **QUERY through a proxy,** or on Azure Functions.

## On a Mac

- **One of several servers gets every caller.** `serve_together` gives each server its own listener on one port. Linux spreads callers over them, macOS doesn't: measured on 29 December 2026 with `accounts`, which had 12 servers on 12 cores then. [BIND saw the same](https://gitlab.isc.org/isc-projects/bind9/-/issues/2137). So numbers from a Mac say nothing about several servers on Linux.
- **That hurt when something was slow.** While four people kept signing up, half of all reads took over 22 ms. Workers have no such trouble, so `accounts` has one server with 32 of them now.
- **One listener for all of them fixes it.** In a scratch copy the same reads took 0.16 ms. A `Door` then lends its server the listener, which `serve_together` opens with `http.listen_on` and closes at the end. We didn't measure that on Linux, so keep its separate listeners unless you do. It only matters to an app with more quick requests than one core can take.
- Saving should be slower. Blood asks a Mac's disk to really write, which takes longer than Linux's `fsync` on many machines.
- `performance.md` pins programs to a core with `taskset`, which is Linux only.

## For a code review

Where a mistake would hurt most, and what already guards it:

| Where | Why it matters | Guard |
|---|---|---|
| `access.blood`, `jwt.blood`, `ring.blood`, `keyring.blood`, `unaudited.blood` | Lets the wrong person in | Unit tests, the official MCP client and a real token in CI with both kinds of cryptography, `conformance/access/` |
| `server.blood`: `turned_away`, `is_our_own_page` | Lets a strange web page act for you | Unit tests and a real browser |
| `derive.blood`, `operation.blood` | Says whether an operation changes anything. Browsers and agents go by it | `conformance/lies/`, and the table |
| `plain_call.blood` | A second reading of MCP, which must never accept more than Blood's | Falls back to Blood's `mcp` when unsure |
| `unreadable.blood` | Reads whatever a stranger sends once more, and quotes parts of it back | Every part of a good order swapped for every kind of wrong one, two at a time as well, and orders damaged at random |
| `workers.blood` | Every answer comes from another thread, and a full house is turned away | Tests over real connections, the recorded requests, a race |
| `examples/accounts/storage` | Loses or doubles an account | Power cuts at every step, a race, `kill -9` |
| `examples/accounts/database` | The same, or tells somebody no who has an account | The same, and every step of a save fails in turn |
| `mask.blood`, `recording.blood` | Leaves a person in a test file | `conformance/recordings.py` |
| `change.blood` | Calls a breaking change safe | Old clients meet new answers |
| `explorer/page.js` | People paste tokens there | A real browser, and a strict content policy |

Worth asking: what happens to everyone else when one operation stops the program with an overflow? They all go, workers and servers alike. That's known, see "Known limits" in `monorepo-plan.md`.

There have been two independent reviews. The first, on 27 December 2026, found serious faults that our own tests had missed. The second, on 29 and 30 December 2026, found a header that stopped the server, and smaller faults for agents, on the docs page, in recordings and in what the build lets through: see opsydyn/akimbo#1 and #3 to #16. All of that is fixed. Expect the next one to find some too.

What the second one left, all small:

- A malformed optional field in `_meta`, such as `progressToken`, is a 200 with -32602, as in Blood's server. The official one sends a 400, and the specification doesn't say.
- The list of changes doesn't mention a tool without an address that turned from a query into a command. By our own rule that breaks nobody, because agents read `readOnlyHint` again each time.
- `serve.blood` and `agent.blood` each look for a second header themselves, and `together.blood` and `keyring.blood` each say why a server can't start. No layer that both may use has `http`, and adding one is a design change.
- CI pins its actions by tag, and only runs on Ubuntu.

## Settled, unless you have a new reason

- Functions and types, with no annotations on handlers. Rust-style brackets.
- *Domain Modeling Made Functional* decides how we model.
- Tools are listed apart from bindings, and nothing reaches agents by default.
- Failures callers must handle are breaking changes when added.
- Servers share storage as threads in one program, not as separate programs.
- Our explorer is ordinary HTML. Blood UI draws on a canvas, so its text can't be selected or searched.
- Commits made by Claude say so.

## Known to be stale or missing

- `actions/checkout@v4` and `actions/setup-node@v4` were made for Node 20. GitHub runs them on Node 24 instead, and warns about it in every run. Both have a v7.
- `performance.md` was measured on several machines and days. Compare within a table, not between them.
- No `CONTRIBUTING.md` or issue templates.
