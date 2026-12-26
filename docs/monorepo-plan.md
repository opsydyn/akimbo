# Akimbo monorepo plan

Updated 26 December 2026. The repo exists with the prototype in one package. See also `roadmap.md` and `performance.md`.

## North Star

*Domain Modeling Made Functional* by Scott Wlaschin. Every design choice in this repo is checked against it:

1. **Types are the design.** A domain expert should be able to read them.
2. **Make illegal states unrepresentable.** Use unions and checked values, not flags and comments.
3. **Workflows are pipelines.** A command goes in, events come out, and each stage has its own type.
4. **Parse at the edge, then trust.** Unchecked data becomes a checked type once.
5. **Pure core, effects at the edges.** Dependencies are visible in the signature.
6. **Expected errors are values** in the domain language.
7. **JSON shapes are not domain types.**

### Structure around the model

*Functional Design and Architecture* by Alexander Granin guides the machinery around the domain:

1. **Capabilities come in levels.** A workflow asks for a business capability such as `CheckEmail`. The layer behind it asks for the database. The workflow never sees the lower level.
2. **Each level has its own errors.** A database error never appears in a workflow's `fails`. Its layer turns it into a business failure, or lets it become a plain 500 with no details.
3. **What and how stay apart.** A service says what is needed, and a layer says how. Real, in-memory, recording and replaying layers are interchangeable.
4. **Scenario first.** Write the code we wish we could write, then build the framework to support it.

We don't need his free monads, ReaderT or final tagless: Blood's services, layers and `needs` cover most of what they are for. Where the two books differ, files are organised by workflow (Wlaschin), and layering only decides what may depend on what (Granin).

### What must not change

The North Star guides how we model. It must not make Akimbo heavier to use. The original promise stays:

- An API is functions and types: parse, run, render.
- One union describes the operations, and one `match` runs them.
- A small app fits in one file, with no events, capabilities or mapping unless its author wants them.
- `run` may return any type. Returning events is our habit in `accounts`, not a rule of the framework.

If a change makes the smallest app longer, it needs a very good reason.

### Code style

- Opening bracket on the same line, as in Rust, TypeScript and Blood's own code. Never on a line of its own.
- When a signature is too long, break the parameters and keep `needs` and `fails` on the closing line.

Packages follow bounded contexts, not technical layers, and names come from the shared language below.

## Shared language

| Term | Meaning |
|---|---|
| Contract | Everything an API promises: its operations, shapes and failures |
| Operation | One thing a caller can ask for. Either a query or a command |
| Query | An operation that changes nothing |
| Command | An operation that changes something |
| Workflow | The function that carries out a command: checked stages in, events out |
| Event | Something that happened, in the past tense, such as AccountRegistered |
| Capability | One thing a workflow needs from outside, such as checking whether an email is taken |
| Actor | Proof that a caller passed the access check, and who they are |
| Recording | The answers a workflow got from its capabilities, kept so it can be rerun without them |
| Failure | An expected way a workflow can go wrong, in the domain's own words |
| Problem | What a caller is told about a failure: its kind (Invalid, NotFound or Conflict), a title, and fields safe to share |
| Binding | How an operation is reached over HTTP: method, path and status |
| Tool | An operation deliberately offered to agents |
| Publication | Something generated from a contract: OpenAPI, a client, docs |

"Endpoint" and "route table" from the first prototype are retired. "Endpoint" mixed two ideas: the operation and its HTTP binding.

## Bounded contexts

| Context | Type | Owns | Depends on |
|---|---|---|---|
| Contract | Core | Operations, shapes, failures, checking them against the operation union | Nothing |
| HTTP | Supporting | Bindings and checking them, statuses, problem details, content types | Contract, Blood `http` |
| Agent | Supporting | Tools, MCP requests and results | Contract, Blood `http` and `mcp` |
| Publishing | Supporting | OpenAPI, Effect client, `fetch` client | Contract, HTTP bindings |
| Access | Supporting, later | Who is calling and what they may do | Contract |
| Explorer | Supporting, later | Browsing and trying operations | The OpenAPI document only |

Relationships:

- Contract is upstream of everything and never learns about HTTP or MCP.
- HTTP and Agent are siblings and never call each other. A small composition package, `akimbo`, joins them into one server and is the only dependency an app needs. It holds no rules of its own.
- Blood's `http` and `mcp` packages sit behind an anti-corruption layer, so a breaking Blood release touches one package.
- OpenAPI is the published language for anyone outside the repo, including our own explorer.

## Layout

Today:

```
akimbo/
  CLAUDE.md
  setup                  installs Blood and the test clients
  check                  everything that must pass before a commit
  docs/                  this plan, the roadmap, performance notes
  packages/
    akimbo/              the whole prototype, with its three examples
      accounts/          the full pattern: domain and wire kept apart
      demo/              the smallest app
      orders/            an MCP example that changes something
  clients/
    effect/              generated client, type-checked and run
  conformance/
    http/                recorded HTTP requests and answers
    mcp/                 recorded MCP requests, and the official client
```

Where it's going:

```
  docs/
    language.md          the shared language
    context-map.md       the contexts and who depends on whom
    decisions/           one short note per decision
  packages/
    contract/            core domain, no host access
    http/                for people
    agent/               for agents
    publishing/          OpenAPI and clients
    akimbo/              joins http and agent into one server
  examples/
    accounts/
      email.blood              a checked value
      account.blood            the account's types and rules
      register_account.blood   one workflow: its stages, events, failures and capabilities
      find_account.blood       one query
      wire.blood               JSON shapes, and mapping to and from the domain
      storage.blood            capabilities backed by real storage
      main.blood               wires it together
```

Added when needed: `packages/access`, `clients/fetch`, `explorer`.

## How Blood enforces it

- **Dependency direction:** each context is its own package, and it can only use packages listed in its `deps`. Contract lists none.
- **A pure core:** Contract and the example's domain set `caps: []`, so they can't be given file, network or clock access.
- **Valid by construction:** domain values are one-field structs with private fields, built only through a checking function at the type's home. Tested in v0.0.23: building an `Email` directly from another namespace is a compile error.
- **Stages can't be skipped:** passing an `Unvalidated` form where `Validated` is expected is a compile error.
- **Purity is checked:** a function that uses a capability must say so in `needs`. F# can't check this.
- **Capabilities, not repositories:** each workflow asks for the few things it uses, as small services. There is no general `Users` service with find, add, update and delete.
- **Aggregates are immutable in style:** functions take one state and return the next, along with events.
- **Access can't be skipped or faked.** Tested in v0.0.23. `access.check` is the only way to get an `Actor`, and only an `Actor` unlocks `Authorized`:

```rust
fn close_account(id: AccountId) -> Closed needs { access.Authorized } { ... }

let who = access.check(token)?
provide { access.Granted(who) } { close_account(id) }
```

  Calling `close_account` without the check, forging an `Actor` and writing a fake layer are all compile errors. The idea of an `Authorized` capability comes from [Rain](https://github.com/abradburne/rain).
- **Workflows can be recorded and replayed.** Tested in v0.0.23: one layer wraps the real capability and writes down each answer, another replays them with no database, and the workflow doesn't change.

Where Blood differs from F#: `needs` replaces passing dependencies as function parameters, method chaining or `let` steps replace `|>`, and ownership means some explicit `.clone()` calls.

## Domain rules

- Domain types don't derive JSON. The operation union is the wire format, kept in `wire.blood`, and it is parsed into domain types at the edge.
- Checking a request collects every mistake, not just the first. A checked value's reasons for refusing are a union in the domain, such as `EmailRejected`, and `wire.blood` puts them into words.
- A domain failure becomes a problem in `wire.blood`, through a `match`. A new failure won't compile until someone decides what callers are told.
- One file per workflow. Everything it needs to be understood sits together.
- Commands return events. Turning events into a response or a saved record happens at the edge.
- Operations use the business's words: `register_account`, not `add_user`.
- Failures are part of the domain. Status codes are not. HTTP maps each kind of problem to a status: Conflict to 409, NotFound to 404, Invalid to 400.
- Queries bind to GET or QUERY and are read-only for agents. Commands bind to POST, PUT, PATCH or DELETE.

## Akimbo's own core, modelled the same way

Proven in the prototype:

- **Each operation says once whether it is a query or a command, what it answers and how it fails.** The compiler checks this where the operation is bound and where it is run:

```rust
/// Look up one account by id.
@derive(akimbo.Query)
struct FindAccount { id: AccountId }

impl akimbo.Answers<Account, FindFailed> for FindAccount {}

fn run(route: Route) -> akimbo.Reply needs { LoadAccount, CheckEmail } {
    match route {
        .FindAccount(q) => akimbo.answer(q, try find(q))
        .RegisterAccount(c) => akimbo.answer(c, try register(c))
    }
}
```

- **Operations and bindings are separate.** `operation()` gives the operation, and the method says how it is reached:

```rust
const API: akimbo.Table = api()

fn api() -> akimbo.Table {
    akimbo.table<Route>([
        FindAccount.operation().get("/accounts/{id}").as_tool(),
        SearchAccounts.operation().query("/accounts/search"),
        RegisterAccount.operation().post("/accounts"),
    ])
}
```

  The table is built at compile time and handed to `akimbo.Server(API)`. See `performance.md`.

  Queries only have `get` and `query`. Commands only have `post`, `put`, `patch` and `delete`. These come from the traits `Reads` and `Writes`, so they can live in the HTTP package.
- **Names come from types.** `FindAccount` becomes `find_account`, held in an `OperationName` whose field is private. Nobody writes the string.
- **What a failure means is a `match`, not a list of strings.** `akimbo.Problems` writes `FindProblem.Case`, the cases without their data. The app gives each one a kind and a title at the edge, and leaving one out is a compile error:

```rust
impl akimbo.Failure for FindProblem.Case {
    fn problem(case: Self) -> akimbo.Problem { match case { .NoSuchAccount => .NotFound("No such account") } }
}
```

- **The domain and the wire are apart in `accounts`.** The domain has its own namespace with sealed `Email` and `Name` types, no JSON and no mention of Akimbo. `wire.blood` holds the JSON shapes, the problems and the mapping. The small `demo` app skips this and uses one set of types.
- **The route union reads calls itself.** `@derive(akimbo.Routes)` gives `Route.parse(call)`, so the app layer is one one-line function. Arguments are read as the named operation's own type, so a caller can't name a different one.
- **One derive word per type:** `Value`, `Query`, `Command`, `Problems` or `Routes`. The first four are Blood derive bundles that include JSON and its schema. Derives write only what a person would otherwise retype, never behaviour.

What the compiler refuses, each tested in v0.0.23: the wrong answer type, a query on a command's method and the reverse, a failure with no meaning given, a route case that doesn't match the operation it holds, an operation with no doc comment, and a made-up `OperationName`.

`akimbo.table` checks more, and in a `const` a mistake stops the build. Blood doesn't print the reason, so `akimbo.mistakes(akimbo.draft(...))` lists them as typed values: an operation with no binding or missing from the union, a malformed path, a path field the operation doesn't have, a problem field that reuses an RFC 9457 name, and a tool whose answer isn't a JSON object.

Still to build:

- **Checking in two steps, because no single context sees everything.** Contract checks operations against the union and gives a `CheckedContract`. HTTP checks bindings against that, such as a path naming a field that doesn't exist, and gives a `Site`. Only a `Site` can be served.
- Tool exposure as a union, `Private` or `Tool { description }`, so a tool without a description can't exist.

Known limits:

- The compiler allows one operation to declare two different answers. The check step must catch it.
- `x_name` and four other helpers in `derive.blood` must be public, because a derive can't call a private function. They could be used to forge a name on purpose.
- `FindAccount.get(...)`, without `operation()`, isn't possible: Blood refuses an `impl` for every type at once.
- Two apps in one package can't both have a failure called `FindFailed`, because the generated names clash.
- The cost is one input struct, one `Answers` line and usually one failure union with its problems per operation. This is the first thing to judge against "the smallest app stays small".

## The package split

| File in `packages/akimbo` | Goes to |
|---|---|
| `table.blood` | Split: operations to `contract`, bindings and statuses to `http` |
| `derive.blood`, `schema.blood` | `contract` |
| `problem.blood` | `contract`. `Status` is already in `serve.blood`, for `http` |
| `serve.blood` | `http`, except mounting `/mcp`, which goes to `akimbo` |
| `agent.blood`, `plain_call.blood` | `agent` |
| `effect.blood` | `publishing` |
| `accounts/` | `examples/accounts`, with the domain as its own package so `caps: []` applies |
| `demo/`, `orders/` | `examples/small`, `examples/orders` |

## Tooling

- Blood is pinned to v0.0.24, the first release with `std.JsonSchema`, by `toolchain` in `package.blood`. `package.lock` pins Blood's `http`, `mcp` and `jsonrpc` packages to match.
- `package.blood` grants what `http`'s own dependencies may use: a clock for `schedule`, files for `tls`, and files and network for `tls.io`. Review any new grant.
- Build releases with `--lto thin`.
- npm for the two test clients. Move to pnpm workspaces when there is a third TypeScript package. No moon yet.
- One version for all packages until 1.0.

`./check` runs everything, and CI runs `./check`:

1. `blood check` and `blood test`, including the allocation budgets
2. Every example builds
3. The committed Effect client matches a fresh one, and type-checks
4. The recorded HTTP and MCP requests get the same answers
5. The Effect client and the official MCP client work against a live server

Later: a weekly run against the latest Blood, allowed to fail.

## Order of work

1. ~~Repo with the prototype and its checks~~
2. Push it to a private GitHub repo and see CI pass
3. Write `language.md` and `context-map.md`
4. Finish the `accounts` scenario. Its events aren't saved anywhere yet
5. Independent design review by a fresh agent, at max effort, with that code to judge
6. Split into packages with no behaviour change
7. Then the rest of roadmap milestone 1

## Decided

- Query or command is said on the operation's type. The HTTP method, including QUERY, belongs to the binding.
- HTTP and Agent are separate contexts.
- Contract holds a problem's type, kind and title. HTTP turns the kind into a status, and MCP leaves the status out.
- Access works by proof: a check returns an `Actor`, and only that unlocks `Authorized`.

The review may still challenge everything here except the first.

## Decisions needed

- Licence, and whether the name is free on GitHub.

## Watch for

- **Too many packages too soon.** Four contexts and one composition package is enough. Add Access and Explorer when work on them starts.
- **Borrowed code.** We found no licence file in Rain's repository on 25 December 2026, so take ideas from it, not code.
- **Mapping code.** Keeping JSON out of the domain means writing conversions. It's worth it in `accounts` as a teaching example, but Akimbo shouldn't force it on small apps.
