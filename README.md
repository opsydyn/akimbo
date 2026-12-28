# Akimbo

An HTTP framework for [Blood](https://github.com/anomalyco/blood). Describe an operation once and it serves people over HTTP and agents over MCP, with typed errors and a generated Effect client.

**A prototype. Not for production:** there is no access control yet.

```rust
/// Look up one account by id.
@derive(akimbo.Query)
struct FindAccount { id: AccountId }

impl akimbo.Answers<Account, FindFailed> for FindAccount {}

const API: akimbo.Table = akimbo.table<Route>(akimbo.App { name: "accounts", version: "1.0.0" }, [
    FindAccount.operation().get("/accounts/{id}"),
    RegisterAccount.operation().post("/accounts"),
], [FindAccount.operation().tool()])
```

The first list is for people over HTTP, the second for agents over MCP. An operation can be in either, or both.

## Try it

You need Clang 16 or newer, Node 22.18 or newer, and Python 3.

```sh
./setup
./check
./build/accounts                          # port 8096
curl -H 'Content-Type: application/json' -d '{"name":"Ada","email":"ada@x.io"}' http://127.0.0.1:8096/accounts
curl http://127.0.0.1:8096/accounts/1
```

Accounts are kept in `accounts.jsonl`, or wherever `ACCOUNTS_FILE` says. Agents connect to `http://127.0.0.1:8096/mcp`.

## Look around

- `examples/small`: the smallest app, in one file
- `examples/accounts`: the full pattern, with the domain, storage and the app as three packages
- `examples/orders`: an order only its own customer can cancel, over HTTP or MCP
- `packages/akimbo`: the framework
- `docs/language.md` and `docs/context-map.md`: the words we use, and what may depend on what
- `docs/monorepo-plan.md`, `docs/roadmap.md`, `docs/performance.md`

No licence has been chosen yet.
