# Akimbo

An HTTP framework for the Blood language. One description of an API serves people over HTTP and agents over MCP. A prototype: not for production.

Read `docs/monorepo-plan.md` before designing anything and `docs/roadmap.md` before picking work.

## Commands

```sh
./setup            # once: installs the pinned Blood and the test clients
./check            # before every commit: about 30 seconds
./check --update   # accept new recorded answers and a new client, then read the diff
cd packages/akimbo && blood lint
```

`blood guide list` shows Blood's own docs. Trust them and the compiler over memory: Blood is young and changes quickly.

## Rules

- **The North Star is *Domain Modeling Made Functional*.** Types are the design, illegal states can't be built, and expected errors are values.
- **Domain code knows nothing of the edge.** No JSON, HTTP, MCP or `akimbo` in a domain namespace. `wire.blood` does the mapping.
- **Prefer newtypes and unions to strings and flags.** Seal the field with `priv` and give the type one checking function.
- **A `match` should list every case.** Avoid `_`, so a new case fails to compile.
- **Functional style.** Functions and types, not annotations on handlers. A derive may write what a person would otherwise retype, never behaviour.
- **Small apps stay small.** If `demo/main.blood` gets longer, say why.
- **MCP is as important as HTTP.** Nothing is offered to agents without `.as_tool()`.
- **Every HTTP error is an RFC 9457 problem.** Never put internals in one.
- **Opening bracket on the same line.** Use the words in the plan's shared language.

## When something changes

- **An answer in `conformance/`:** a diff there is a change callers will see. Explain it in the commit.
- **An allocation budget:** raise it only with a reason. To find the cause: `blood profile akimbo.accounts.main --alloc --lines`.
- **A grant in `package.blood`:** it widens what a dependency may touch. Ask first.
- **A decision:** update `docs/monorepo-plan.md` in the same commit.

## Traps

- A path or table mistake stops the build without saying why. Print `akimbo.mistakes(akimbo.draft<Route>([...]))`.
- `packages/akimbo/derive.blood` has public `x_` helpers because a derive can't call private functions. Nothing else may use them.
- Two apps in one package can't share a failure name.
- `plain_call.blood` only handles the common MCP call. When unsure it must return `.None`, so Blood's `mcp` answers.
