# Akimbo

An HTTP framework for the Blood language. One description of an API serves people over HTTP and agents over MCP. A prototype: not for production.

Read `docs/monorepo-plan.md`, `docs/language.md` and `docs/context-map.md` before designing anything, and `docs/roadmap.md` and `docs/handoff.md` before picking work: somebody else may already have it.

## Commands

```sh
./setup            # once: installs the pinned Blood and the test clients
./check            # before every commit: over a minute the first time, then much less
./check --update   # accept new recorded answers and a new client, then read the diff
./check --release  # only when asked: from now on, compare with this version
blood lint
```

`blood guide list` shows Blood's own docs. Trust them and the compiler over memory: Blood is young and changes quickly.

## Rules

- **The North Star is *Domain Modeling Made Functional*.** Types are the design, illegal states can't be built, and expected errors are values.
- **Domain code knows nothing of the edge.** No JSON, HTTP, MCP, `akimbo` or host access in `examples/accounts/domain`. `wire.blood` does the mapping.
- **Prefer newtypes and unions to strings and flags.** Seal the field with `priv` and give the type one checking function.
- **Seal what proves trust, and nothing else.** If having a value means that something was checked, only the place that checks it may make one. Use `@sealed` where others read it, such as `By` or `Account`. Its public fields can still be written, so use a `priv` field where nobody else may change it either, such as `AccountRegistered`.
- **A `match` should list every case.** Avoid `_`, so a new case fails to compile.
- **Functional style.** Functions and types, not annotations on handlers. A derive may write what a person would otherwise retype, never behaviour.
- **Small apps stay small.** If `examples/small/main.blood` gets longer, say why.
- **MCP is as important as HTTP.** Nothing is offered to agents unless the table's second list has it: `FindAccount.operation().tool()`.
- **Every HTTP error we send is an RFC 9457 problem.** Never put internals in one.
- **Say who may ask.** `By<Customer, CancelOrder>` in the union, and a `Customer` in the workflow's signature. An operation without `By` is open to everyone.
- **Never print or log a token.** To see why one is refused, call `akimbo.claims_in` in a test.
- **What goes wrong on our side goes through `x_tell`.** `std.Log` alone may lose it, because Blood's default log keeps nothing. Printed, no app could search it. Say what failed, never what a caller sent.
- **Never guess what a body is.** Read it only when `MediaType.of` says JSON.
- **What callers fill is a `std.BTreeMap` or a `std.BTreeSet`.** Somebody can pick names that a hash map chokes on, and then the whole server waits.
- **Every part has a name.** A pair becomes a struct before it's sent, answered or recorded.
- **Opening bracket on the same line.** As in Rust and TypeScript.
- **One word for each idea.** Use the words in `docs/language.md`.

## When something changes

- **A new public type in the framework:** give it a term in `docs/language.md`. If none fits, ask before inventing one.
- **The explorer's look or code:** edit `explorer/`, never `explorer_files.blood`. `./check --update` packs it. If the page looks different, take the guide's pictures anew: `python3 conformance/guide.py --pictures`.
- **The guide for newcomers:** `./check` follows `docs/guide.md` to the letter, and `examples/store` is what it leads to. Never edit that example: change the guide, then run `./check --update`. If every app has to change and the example no longer compiles, `./check` stops before it gets there. Then mend the example in a scratch copy, run `./check --update` there, and copy back what it wrote. What people paste has no comment behind it, because a Mac's Terminal passes that on to the command.
- **A new file:** put it in a layer in `docs/context-map.md`.
- **"Uses something it may not, or a name another package keeps private":** move the code to the layer it belongs to. Widening what a layer may use is a design change: ask first.
- **A line in `conformance/access/`:** it changes who can ask for what. Never accept it without asking first.
- **Something new that no app may say:** put it in `conformance/lies/`, under a `// Refused:` with the words Blood refuses it in. `./check` tries them all.
- **"BREAKS" from `./check`:** a caller of the last release would stop working. Undo it, or give the app a new major version if that's what was asked for. Never edit `conformance/promises/` by hand to make it pass.
- **`conformance/openapi/`:** what other people's tools read.
- **An answer in `conformance/`:** a diff there is a change callers will see. Explain it in the commit.
- **An allocation budget:** raise it only with a reason. To find the cause: `blood profile accounts.main --alloc --lines`.
- **A grant in `workspace.blood`, or `caps` in a `package.blood`:** it widens what a dependency may touch. Ask first.
- **A release:** follow "A release" in `docs/monorepo-plan.md`. Ask before publishing one, and never move a tag.
- **A newer Blood:** `./setup --newest` moves your checkout to it. The README's steps stay with the last release. Only the next release changes them. Those under "Try the examples" are for `main`, so they move along.
- **A decision:** update `docs/monorepo-plan.md` in the same commit.

## Traps

- A newer Blood refuses a workspace that's pinned to an older one. `./setup` and `./check` take care of it. To run `blood` yourself, first `export BLOOD_TOOLCHAIN=` the version in `workspace.blood`.
- After the server stops, its port stays open for about 10 ms. Wait for it to close before starting another, as `conformance/crash.py` does. A request that fails doesn't show that: only a refused connection does.
- `blood check` accepts code that crosses layers inside `packages/akimbo`. Only `./check`, or `python3 tools/design.py`, catches it.
- Blood's own `crypto.Unaudited` only knows EdDSA. With nothing else provided, an RS256 or ES256 token gets a 500. Use `akimbo.Unaudited`, in tests too.
- A path or table mistake stops the build without saying why. In a test, `dbg(akimbo.mistakes(akimbo.draft<Route>(app, [...])))` shows the reason.
- Overflow, a failed `assert` or a bad index in a workflow stops the whole server. Give incoming numbers a range with `where`.
- So does cutting text in the middle of a letter: `s[0..8]` stops the server if a two-byte letter sits across byte 8. Cut text from outside with `s.get_view(0, 8)`, which gives `.None` instead.
- `blood test` can say `failed=0` when tests never ran. Look for `refused=0` too.
- Blood is stricter with Akimbo in anyone else's project than here. In `packages/akimbo`, never use `dbg`, and put a test that needs threads or the host in a `*_tests.blood` file. Only `./check`, or `python3 conformance/another_project.py`, notices.
- A layer around `http.App` never sees what workers answer. Put one around `akimbo.Worker` too.
- Blood won't build a package with a symbolic link in its folder, however deep, unless the link or a folder above it is hidden. Never put a `node_modules` in one: pnpm's is full of links.
- Only the `main` a package names as its entry may touch the host. A new app needs a package of its own.
- A `priv` function called with a dot can only be used in its own file.
- The framework's `x_` helpers are `priv`, so apps can't call them, but a derive can. If the helper is in another file, name it in `uses:` without `akimbo.`. Five are public because another layer calls them, `x_describe`, `x_place`, `x_pointer`, `x_tell` and `x_try`: apps must not use those.
- Two apps in one package can share a failure name only if `impl akimbo.Failure for` spells it out in full.
- `plain_call.blood` only handles the common MCP call. When unsure it must return `.None`, so Blood's `mcp` answers.
