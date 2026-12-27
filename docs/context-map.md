# Context map

The contexts, what each one owns, and who may depend on whom. `./check` reads the table of layers and proves it.

## Contexts

| Context | Type | Owns |
|---|---|---|
| Contract | Core | Operations, shapes, failures, and what each failure means |
| HTTP | Supporting | Bindings and checking them, statuses, problem details, content types |
| Agent | Supporting | Tools, MCP requests and results |
| Publishing | Supporting | OpenAPI, Effect client, `fetch` client |
| Access | Supporting, later | Who is calling and what they may do |
| Explorer | Supporting, later | Browsing and trying operations, from the OpenAPI document only |

- **Contract is upstream of everything** and never learns about HTTP or MCP.
- **HTTP and Agent are siblings** and never call each other. Agent can't even see the bindings: whether an operation is a tool is part of the contract. Server joins them into one and holds no rules of its own.
- **Blood's `http` and `mcp` packages stay out of Contract**, so a breaking Blood release can't reach it.
- **OpenAPI is the published language** for anyone outside the repo, including our own explorer.

## Layers

Until the contexts are packages of their own, files stand in for them. Paths are inside `packages/akimbo`.

| Layer | Files | May use | Blood packages |
|---|---|---|---|
| Contract | `schema.blood` `problem.blood` `operation.blood` `derive.blood` | nothing | none |
| Bindings | `table.blood` | Contract | `http` |
| HTTP | `serve.blood` | Bindings | `http` |
| Agent | `agent.blood` `plain_call.blood` | Contract | `http` `mcp` `jsonrpc` |
| Publishing | `effect.blood` | HTTP | `http` |
| Server | `server.blood` | HTTP, Agent | `http` `mcp` `jsonrpc` |
| Accounts domain | `accounts/account.blood` `accounts/email.blood` `accounts/find_account.blood` `accounts/register_account.blood` | nothing | none |
| Accounts storage | `accounts/storage.blood` | Accounts domain | none |
| Examples | `accounts/wire.blood` `accounts/main.blood` `accounts/bench.blood` `accounts/storage_tests.blood` `demo/main.blood` `orders/main.blood` `tests/rooms.blood` `tests/failures.blood` | Server, Publishing, Accounts storage | `http` `mcp` `jsonrpc` |

"May use" carries on down: HTTP may use Bindings, so it may use Contract too.

**How it's proved:** each layer is copied to an empty folder with only the layers and packages it may use, and Blood checks it there. A layer with no packages also gets `caps: []`, so it can't provide itself files, network or a clock. A new file must be put in a layer before `./check` passes.

**Bindings is a layer, not a context.** It's the part of HTTP that Publishing needs to write a client.
