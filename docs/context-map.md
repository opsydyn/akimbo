# Context map

The contexts, what each one owns, and who may depend on whom. `./check` reads the table of layers and proves it.

## Contexts

| Context | Type | Owns |
|---|---|---|
| Contract | Core | Operations, shapes, failures, and what each failure means |
| HTTP | Supporting | Bindings and checking them, statuses, problem details, content types |
| Agent | Supporting | Tools, MCP requests and results |
| Publishing | Supporting | OpenAPI, Effect client, `fetch` client |
| Access | Supporting | Who is calling and what they may do |
| Explorer | Supporting | Reading an API and trying it, in a browser |

- **Contract is upstream of everything** and never learns about HTTP or MCP.
- **HTTP and Agent are siblings** and never call each other. Agent can't even see the bindings: whether an operation is a tool is part of the contract. Server joins them into one and holds no rules of its own.
- **Blood's `http` and `mcp` packages stay out of Contract**, so a breaking Blood release can't reach it.
- **OpenAPI is the published language** for anyone outside the repo, Scalar included. Our own explorer reads the table instead, because OpenAPI has no word for what only agents can ask. Decided on 29 December 2026.

## Layers

Until the contexts are packages of their own, files stand in for them. Paths are inside `packages/akimbo`.

| Layer | Files | May use | Blood packages |
|---|---|---|---|
| Contract | `schema.blood` `problem.blood` `operation.blood` `access.blood` `derive.blood` `unreadable.blood` `probe.blood` `log.blood` | nothing | none |
| Recording | `mask.blood` `recording.blood` | Contract | none |
| Bindings | `table.blood` | Contract | `http` |
| Tokens | `jwt.blood` `ring.blood` | Contract | `jwt` `crypto` `tls` |
| Cryptography | `unaudited.blood` | Tokens | `jwt` `crypto` `tls` |
| Keyring | `keyring.blood` | Tokens | `http` `crypto` |
| HTTP | `serve.blood` `together.blood` `together_tests.blood` `workers.blood` `workers_tests.blood` | Bindings | `http` |
| Agent | `agent.blood` `plain_call.blood` | Contract | `http` `mcp` `jsonrpc` |
| Publishing | `effect.blood` `fetch.blood` `openapi.blood` `change.blood` | HTTP | `http` |
| Explorer | `explorer.blood` `explorer_files.blood` `reference.blood` | Publishing | `http` |
| Server | `server.blood` | HTTP, Agent | `http` `mcp` `jsonrpc` |

"May use" carries on down: HTTP may use Bindings, so it may use Contract too.

**How it's proved:** each layer is built as a package of its own, in a workspace that holds only the layers and packages it may use. So a layer can't use one it shouldn't, or a name another layer keeps private. A layer with no packages also gets `caps: []`, so it can't provide itself files, network or a clock. A new file must be put in a layer before `./check` passes.

**The `accounts` example is proved the same way:** its domain is checked alone, and each of its two storages with only the domain. `./check` also refuses JSON and `std.sys` in the domain, because both are part of Blood's standard library.

**Between packages, Blood checks `deps` itself** since v0.0.26. The framework's layers are files in one package, so they still need `./check`.

**Access has no layer of its own yet.** The union names who may ask, so its words are part of the contract. HTTP and Agent each turn a refusal into their own answer.

**Tokens never learns which cryptography an app trusts.** It asks Blood's `crypto.Crypto`, and the app says who answers. Cryptography holds the answer written in Blood, `akimbo.Unaudited`. It uses Tokens and `jwt` only in its tests, and no other layer uses it. Tokens uses `tls` for one thing only: to leave out an ES256 key that can't exist when it arrives, before it takes the place of a good one.

**What goes wrong on our side is told in Contract,** because every layer may have something to tell. `log.blood` knows nothing of HTTP or MCP, or which log an app has: only Blood's `std.Log`, and standard error.

**Bindings is a layer, not a context.** It's the part of HTTP that Publishing needs to write a client.
