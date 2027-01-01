# Akimbo monorepo plan

Updated 31 December 2026. The framework is one package, and each example has its own. See also `roadmap.md` and `performance.md`.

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

Packages follow bounded contexts, not technical layers, and names come from the [shared language](language.md).

## Shared language and contexts

- [`language.md`](language.md) holds the words: one for each idea, and the ones we've retired.
- [`context-map.md`](context-map.md) holds the contexts, the layers inside the framework's single package, and who may use whom.

`./check` reads both and fails if the code disagrees, so they're the place to make a change, not just to write one down.

## Layout

Today:

```
akimbo/
  CLAUDE.md
  CHANGELOG.md           what each release brings, and the Blood it's for
  setup                  installs Blood and the test clients
  check                  everything that must pass before a commit
  docs/                  the guide for newcomers and its pictures, this plan, the shared language, the context map, the roadmap, performance notes
  tools/                 the check that code keeps to the language and the map, and what packs the explorer
  brand/                 the logo and the guns, as drawn
  explorer/              our page at /docs: its style, its code, the hall and its small pictures
  workspace.blood        the packages, the Blood version and what dependencies may touch
  packages/
    akimbo/              the framework
  examples/
    small/               the smallest app, in one file
    orders/              who may ask: only its own customer can cancel an order
    store/               what the guide leads to, written from it by ./check --update
    accounts/            the full pattern, as four packages
      domain/            checked values, rules, one file per workflow
      storage/           capabilities backed by a file
      database/          the same capabilities, backed by SQLite
      app/               wire.blood maps JSON to the domain, main.blood joins it all
  clients/
    fetch/               generated client in plain TypeScript, type-checked and run
    effect/              the same for Effect
    changes.ts           new answers for clients generated earlier
  conformance/
    http/                recorded HTTP requests and answers
    mcp/                 recorded MCP requests, the official client, and changing sign-in keys
    small/               recorded requests to the smallest app, from a person and an agent
    openapi/             the OpenAPI documents, and a check that they are true
    access/              who can ask for what, one line an operation
    promises/            what callers of the last release rely on
    lies/                what no app may say, each with the words Blood refuses it in
    rooms/               an app of awkward cases, called by both clients
    browser/             a web page that uses rooms, and the pages at /docs, in a real browser
```

Where it's going:

```
  docs/
    decisions/           one short note per decision
  packages/
    contract/            core domain, no host access
    http/                for people
    agent/               for agents
    publishing/          OpenAPI and clients
    explorer/            the page at /docs
    akimbo/              joins http and agent into one server
```

Added when needed: `packages/access`.

## How Blood enforces it

- **Dependency direction:** `./check` builds each layer as a package, in a workspace that holds only what it may use. Between packages Blood checks `deps` itself since v0.0.26, but the layers are files in one package.
- **A pure core:** Contract and the `accounts` domain are checked with `caps: []` and no other package in sight.
- **Valid by construction:** domain values are one-field structs with private fields, built only through a checking function at the type's home. Building an `Email` anywhere else is a compile error.
- **Sealed where trust is established, and nowhere else.** Decided on 1 January 2027. If having a value means that something was checked, only the place that checks it can make one: a `By`, an `Account`, or what a derive says about an operation. The rest stays open, because a seal that proves nothing is only in the way.
- **`@sealed` or a `priv` field?** Anyone can read what's `@sealed`, and only its home can make one, but its public fields can still be written. So where nobody else may change a value either, it has a `priv` field. `AccountRegistered` does: with `@sealed` alone, a storage could put another account in an event that the rules had agreed to. Changing your own copy of an `Account` stays possible, and so does swapping the caller in a `By` that an app already holds. By then somebody has been let in, and the rest is the app's own business.
- **What's in a file is checked like what's in a form.** A storage gets its accounts back through `Account.registered_before`, which refuses whatever the domain wouldn't have written. In the log, such a line counts as damaged.
- **Stages can't be skipped:** passing an `Unvalidated` form where `Validated` is expected is a compile error.
- **Purity is checked:** a function that uses a capability must say so in `needs`. F# can't check this.
- **Capabilities, not repositories:** each workflow asks for the few things it uses, as small services. There is no general `Users` service with find, add, update and delete.
- **Decisions are pure:** `register(so_far, form)` takes what the rules need to know and gives an event or a refusal. Storage finds that out, runs the decision and saves the event, all as one step that nobody can slip into. A new rule that needs to know more won't compile until every storage can tell it.
- **A workflow can't tell where accounts are kept.** Decided on 31 December 2026. `accounts` has two storages, a file and an SQLite database, and only `main` names them. So `LoadAccount` and `SignUp` both belong to the domain, which says what it needs and how that may fail. The recorded requests, the race and the crash run against both, and must end the same.
- **Servers share storage, not programs.** `akimbo.serve_together` runs several servers as threads of one program. The capabilities they share are `shareable`, so Blood refuses a storage that threads can't share. Decided on 29 December 2026. Separate programs would each need their own copy of every account, and a look at the file on every read.
- **An operation that waits holds nobody else up, if the app asks for workers.** Decided on 31 December 2026. `akimbo.serve_with_workers(8096, 32)` runs operations on 32 threads, and the server's own thread talks to everyone and shows the pages. It's all operations or none. If only the slow ones went to workers, one forgotten mark would hold everybody up again, and agents send every call to the same address. The price is about 12 µs of CPU for each request, so an app with only quick operations is better off with `serve_alone`.
- **Every capability is a `shareable service`,** with workers or without. Decided on the same day. Blood insists on it, because workers may ask any of them at once. It costs an app one word for each. After that only `main` says how it's served.
- **When all workers are busy, up to 1,000 requests wait for one.** Anyone after that hears so at once: a 503 with `Retry-After`, as a problem over HTTP and as a JSON-RPC error for agents. Blood's own answer would be plain text. The number isn't a setting, because a longer queue would mostly hold callers who have given up.
- **Access can't be skipped or faked.** A workflow that needs a `Customer` says so in its signature, and a request only brings one inside a `By`, which only Akimbo can make:

```rust
fn cancel(who: Customer, c: CancelOrder) -> Order needs { LoadOrder } fails { CancelOrderFailed } { ... }

@derive(akimbo.Routes)
enum Route { FindOrder(FindOrder), CancelOrder(akimbo.By<Customer, CancelOrder>) }

.CancelOrder(c) => akimbo.answer(c, try cancel(c.who, c.asks))
```

  Calling `cancel` without a customer, making a `By` or a `Token` by hand, and naming a type that isn't a `Caller` are all compile errors. An app's own code can still build a `Customer` itself, as storage must. To rule that out elsewhere, put the type in the domain package and make it `@sealed`.
- **Workflows can be recorded and replayed.** `@derive(akimbo.Recordable)` writes both layers: one keeps each answer of the real capability with the people taken out, the other gives them again with no database, and the workflow doesn't change. See `roadmap.md`.

Where Blood differs from F#: `needs` replaces passing dependencies as function parameters, method chaining or `let` steps replace `|>`, and ownership means some explicit `.clone()` calls.

## Domain rules

- Domain types don't derive JSON. The operation union is the wire format, kept in `wire.blood`, and it is parsed into domain types at the edge.
- Checking a request collects every mistake, not just the first. A checked value's reasons for refusing are a union in the domain, such as `EmailRejected`, and `wire.blood` puts them into words.
- **JSON we can't read is told about in our own words,** with every mistake at once and a pointer to each. Blood's reader stops at the first mistake and says it in the names of its own types. So only after it has refused, `unreadable.blood` goes through the text again, beside the operation's schema. What the schema doesn't show, such as a `where`, is told one at a time.
- A domain failure becomes a problem in `wire.blood`, through a `match`. A new failure won't compile until someone decides what callers are told.
- One file per workflow. Everything it needs to be understood sits together.
- Commands return events. Turning events into a response or a saved record happens at the edge.
- Shared storage keeps six promises, on however many servers: a yes is on disk; one email has one account and ids never repeat; what you were told, every server can read; nobody sees what isn't saved yet; a save that fails changes nothing, and if we can't be sure of that, saving stops; one program per file, and a damaged file stops the start.
- The file has two locks. One is held to decide and save, the other only to read or add to what's already on disk, so reading never waits for the disk.
- The database keeps the first five promises too, and only a damaged one stops the start. Programs may share it, because SQLite makes them take turns. It has one connection to save with, and one to read with for each worker, so again reading never waits.
- **SQLite needs some help to keep them,** found by failing each step of a save in turn. A Mac only really writes with `fullfsync`. After a failed write, a connection is no use any more, so another takes its place. What the failed save left in the log must be written over, or a crash brings back an account whose owner was told no. And tidying the log mustn't be part of a save, or a yes turns into a no when only the tidying fails.
- An event is saved before the caller hears about it. If saving fails, the reply is `Reply.broken(why)`: a plain 500. Whoever runs the app hears the reason.
- Storage has its own shapes on disk, and reads old lines through the domain's own checks. It can't see the wire, HTTP or Akimbo.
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
const API: akimbo.Table = akimbo.table<Route>(akimbo.App { name: "accounts", version: "1.0.0" }, [
    FindAccount.operation().get("/accounts/{id}"),
    SearchAccounts.operation().query("/accounts/search"),
    RegisterAccount.operation().post("/accounts").created(),
], [FindAccount.operation().tool()])
```

  The table is built at compile time and handed to `akimbo.Server(API)`. See `performance.md`.

  Queries only have `get` and `query`. Commands only have `post`, `put`, `patch` and `delete`. These come from the traits `Reads` and `Writes`, so they can live in the HTTP package.
- **Being a tool is part of the contract, not the binding.** The table takes two lists: bindings for people, tools for agents. An operation may be in either or both, so one can be for agents alone. A `Tool` holds its operation just as a `Binding` does, and there is no flag to get out of step. The contract keeps the tools, and the agent side is only given the contract. Every operation needs a doc comment, so a tool always has a description.
- **A tool takes a JSON object, in every case.** Agents can send nothing else, and one tool that MCP refuses takes all the others down with it. So an enum without data can't be a tool, nor a union where one case is a bare word. The build stops at both. Put the word in a field, or give the union a tag.
- **A tool answers with any JSON, as text and as data.** MCP allows that since 2026-07-28. Before, only an object could be data, so an older client gets a list or a bare value as text, and isn't told its shape.
- **A broken MCP message gets the status and the code the specification names,** with the request's own `id` whenever we can read it, so a client knows which call it's about. We look for mistakes in the same order as the official server. A message that's sound but asks for a tool we don't have stays a 200, as it does there. An older client gets a 200 for a method we don't have too, because to it a 404 means that its session is over.
- **Each of MCP's own headers may come once,** in any message from any client. Of two, we'd go by the first and a gateway in front of us perhaps by the last, so it could let one tool through while we run another. Two versions are worse: with an older one first, we'd compare nothing at all. So it's a 400, even if both say the same. The specification doesn't mention this. Blood's own server does it for today's requests.
- **The contract comes from the union of operations**, never from HTTP. `akimbo.draft` gives a `Draft`, which can't be served. Only `akimbo.table`, which checks it, gives a `Table`.
- **Each field has one place.** A binding says whether a field comes from the path, the query string or the body, and the server and the generated client both read that. A body can't contradict the path.
- **An input without fields goes whole, in the body.** A union, a list, a map, a bare word, or anything that may be `null` has no parts to spread over a request. The check, both clients, OpenAPI and our page all ask the same question, `Shape.has_fields`. The build stops if such an input is bound to GET or DELETE, or if the path wants a field from it.
- **An id is a type of its own all the way to the browser.** `akimbo.Newtype` keeps the JSON plain and passes the name on, and both clients turn it into a brand. See `roadmap.md`.
- **An operation that can't fail** declares `akimbo.Never` and answers with `akimbo.always(q, value)`.
- **An app says who it is.** `akimbo.App { name, version }` comes first in the table, and agents are told both. The build stops if either is empty: Blood's `mcp` won't start without both, so agents couldn't even list the tools.
- **A `Reply` is sealed.** Only `answer`, `always` and `broken` can make one, so a workflow can't send JSON its contract doesn't promise.
- **An operation can't lie about what it does.** Decided on 1 January 2027. Browsers send a GET whenever they like, and agents may use a tool that only looks without asking anybody. So only the derives `Query` and `Command` can say which of the two an operation is, with a `Marked` that nobody else can make. For a binding that somebody has rewritten, the table compares the method with it once more. Until then, an app could mark a command by hand and serve it by GET.
- **A caller can't pick names that hold everybody up.** Decided on 1 January 2027. Blood's `std.Map` hashes without a secret, so somebody can send names that all land in one place. We tried: 100,000 of them, less than 1 MB, kept a server busy for 1.4 seconds, and everybody else waited. With a `std.BTreeMap`, which compares names instead, the same request takes 9 ms, and the JSON is the same. An honest map that big takes 18 ms instead of 3. So the build stops at a `std.Map` or `std.OrderedMap` in anything callers send, however deep. In an answer they're fine.
- **Every part has a name.** Decided on 1 January 2027. Since v0.0.29 Blood writes a pair, such as `(f64, f64)`, as a list where only the place says which is which. *Domain Modeling Made Functional* turns one into a record before it leaves, and so do we: the table refuses a pair in what an operation takes or gives back, and `Recordable` refuses one in what a capability hears or says. Allowing it later would break nobody.
- **What an answer looks like is a union, `Shape`,** worked out at build time. The client and the checks `match` on it, not on JSON Schema text.
- **We read JSON, and only when the request says it is JSON.** One rule for every method and for agents. A form or plain text from another website is refused before the app sees it.
- **Web pages are shut out unless you name their site.** `API.open_to(sites)` gives the same table, open to those. A command from any other page gets a 403 before the app sees it, so nothing happens behind anyone's back. A read still runs, because it changes nothing, but the browser keeps the answer from the page. There's no "any site".
- **Our own page is let in on `localhost` only.** A name anyone could point at us, such as `evil.com`, would look like "the same site" too. That trick can't be played with `localhost`.
- **What a known site may do isn't configured.** The router knows which methods an address takes, and a trusted page may send any header. Being known isn't being signed in.
- **`/docs` is ours unless the app says `.Scalar`.** Both come from one call, `API.documented(by)`. Ours is made from the table when the server starts, so it can't fall behind. Its style and code are ordinary files in `explorer/`, packed into Blood by `tools/explorer.py`, because Blood can't put a file in a program.
- **Nothing on our page needs the hall.** Whatever a shot does, a button does too, and whatever a door shows is also said in words. So with calm mode, a keyboard or a screen reader you miss nothing but the fun. Decided on 31 December 2026.
- **Our page has a look of its own.** What frames or marks something is drawn from the hall: doors, stone, light and blood. We don't use stock parts, such as a coloured bar down one side of a box. Calm mode has thin lines and nothing drawn. Decided on 31 December 2026.
- **An app's own pages sit beside `/docs`.** `API.showing(pages)` adds to what the table shows already, so the order doesn't matter. Two at one address stop the server from starting: neither quietly takes the other's place.
- **A server that can't start says why.** Decided on 30 December 2026. Blood only names a failure that leaves `main`, so a taken port used to end in `blood failure: std.sys.IoError` and nothing more. `serve_alone`, `serve` and `serve_with_workers` first say the reason on standard error. Then they pass the failure on unchanged, so an app can still act on it. `serve_together` leaves it to the app, as `DoorsClosed`.
- **What went wrong goes to the app's own log.** Decided on 1 January 2027. No caller hears why something broke, so whoever runs the app has to. We used to print it, and then nobody could search it or send it on. Now we tell Blood's `std.Log`, and the app provides one like everything else. An operation that broke is an error, and so are keys that can't be fetched when we have none. While the ones we have are good it's a warning, and so is a recording that wasn't kept.
- **What a caller sent is never in it.** A failure may hold an email address. So if an app answers with a failure that isn't the operation's own, we only name it.
- **The log blames whoever is to blame.** If nobody can tell who's asking, it's the sign-in that broke. We say so, instead of calling every operation broken that somebody asked for meanwhile.
- **Without a log it's still printed.** A `main` that says `needs { std.Log }` and provides none gets Blood's default, which keeps nothing. So `x_tell`, which all of this goes through, first asks the log whether it takes our errors, and prints if it doesn't. It can't ask whether the log kept them: Blood's only count what they dropped.
- **That costs every app a few words,** `needs { std.Log }` on its `main`, because Blood only uses a default that somebody asked for. Nothing we looked at came cheaper. A function on `Api` would bring new types, and never hear about the keys. Layers with a log beside those without would say everything twice.
- **Three things are still printed:** why a server can't start, which the app gets as a failure too, what was recorded, and why a recording can't be replayed. Those are for whoever sits at the terminal.
- **A failure brings its reason along.** In `accounts`, a storage that can't save says why in `NotSaved`, and the app passes that to `Reply.broken`. The storages used to print it themselves, where no log could hear it. Now the file's can't print at all.
- **Knowing who is asking takes two steps.** `SignIn` is a capability: a token goes in and `Claims` come out. `Caller` is a pure function: claims go in and the app's own type comes out. So the check can be a session table or a JWT, and the rules can be tested without either.
- **Where to sign in belongs to `SignIn`.** It gives a `Home`: where the API lives, and which service makes its tokens. The public pages and the check on every token read the same value, so they can't disagree. People and agents each get a page, because a client refuses one that names another address than the one it called.
- **A token must be made for us.** `akimbo.Jwt` checks the signature first, then who made it, whom it was made for and when it ends. A token for another API is refused, even from the same service. Only public-key signatures count (RS256, ES256 and EdDSA), and the key decides which kind, never the token.
- **Nobody waits for the sign-in service.** `akimbo.serve` fetches its keys in the background, starting from only its name, and `akimbo.SignedBy` checks tokens with whatever is there. When to ask is a pure function, `Ring.is_due`: every hour, or 30 seconds after the last time if a token names a key we lack. Made-up keys can't make us ask more often than that. Workers and several servers share one set of keys inside `akimbo.with_fresh_keys`, so the service is still asked once.
- **The app chooses its cryptography.** Decided on 30 December 2026 for TLS, and on 1 January 2027 for tokens. An app that trusts a sign-in service names both in `main`: Blood's own, or AWS-LC. Blood refuses to build one that doesn't, and Akimbo picks none, because a choice made for you is one you don't see. Apps that trust no service aren't asked.
- **Nobody needs C to try Akimbo.** Blood's own `crypto.Unaudited` leaves out RS256 and ES256, which most services sign with. Its `tls` has both, for certificates. So `akimbo.Unaudited` puts the two together. Once Blood's own knows all three, ours can go.
- **No C runs in our own workspace either.** AWS-LC needs `allow_ffi`, so `conformance/another_project.py` tries it in a project of its own, with the lines and names that the README gives. An app with AWS-LC still has to let `tls` read files: Blood's HTTP client finds the system's certificates with it, whichever TLS the app chooses.
- **A `SignIn` can be shared by threads.** Decided on 29 December 2026, so several servers can use one, and workers too. Blood refuses an app's own `SignIn` if it holds something threads can't share. Signatures are checked outside the lock on the keys: under it, four servers were slower than one. See `performance.md`.
- **When the service is down, we go on for a day.** After that its old keys count for nothing, because a key it withdrew could still open our doors. With no keys at all, open operations work and closed ones answer 500. We try again every 10 seconds.
- **Its settings are looked for wherever an agent would look,** in the order MCP gives. Those we find must name the same service. Otherwise nothing in them is used. The keys must come over `https`, and a redirect isn't followed.
- **The door comes first.** A caller nobody knows gets a 401 before anything else about the request is read. If the check itself is broken, that's a 500 and not a 401. So is a signature that the app's cryptography can't check: our log then says what to provide instead. Only with EdDSA does that look like a bad token, because there Blood's `crypto.Crypto` says yes or no and nothing else.
- **A kind of caller says which scopes it needs,** in `Caller.scopes`, and nowhere else. The check, the challenge, the sign-in pages, OpenAPI and the access list all read it from there. A `Scope` that a header couldn't carry stops the build.
- **Two ways to be refused, because only one can be mended.** If a scope is missing, the answer is a 403 with `insufficient_scope`, naming every scope the operation needs. For agents that's a real 403 too, because it's how MCP clients know to go back for more. If the scopes are there but `from_claims` says no, there's no such hint: another token wouldn't help.
- **Who may do what is a one-line test.** `akimbo.probe(operation, akimbo.signed_in("7"))` answers in the operation's own types. It goes through `Api` like every call, so the rules are the real ones. It leaves out the token, the address, the status and whether agents are offered it, so keep one test that goes the whole way.
- **Whether it's *your* order is a domain rule,** so it's an ordinary failure such as `NotYours`, with the kind `Forbidden`.
- **Tokens travel in the `Authorization` header only.** Browsers don't add it by themselves, so another website can't act as a signed-in caller. No cookies.
- **That header may come once.** Of two, we'd go by the first and a gateway in front of us perhaps by the last, so it could block, limit or log somebody else than the one we serve. An operation that has to know its caller answers with a 400 and `invalid_request`, RFC 6750's word for it. That's no 401, because signing in again wouldn't help. An operation open to anyone never looks at a token, so there a second one changes nothing.
- **Success is 200** unless the binding says `.created()`.
- **Names come from types.** `FindAccount` becomes `find_account`, held in an `OperationName` whose field is private. Nobody writes the string.
- **Capitals in a row are one word.** `FindSKU` is `find_sku`, `ListSKUs` is `list_skus`, and the failure `SKUTaken` is `/problems/sku-taken`. Blood's own `camel_case` starts a word at every capital, which gave `find_s_k_u`. So `FindSKU` and `FindSku` read the same to callers, and the build refuses to have both. A lone `s` after capitals counts as a plural, so `SKUIsTaken` would become `skuis-taken`: write `SkuIsTaken`.
- **What a failure means is a `match`, not a list of strings.** `akimbo.Problems` writes `FindProblem.Case`, the cases without their data. The app gives each one a kind and a title at the edge, and leaving one out is a compile error:

```rust
impl akimbo.Failure for FindProblem.Case {
    fn problem(case: Self) -> akimbo.Problem { match case { .NoSuchAccount => .NotFound("No such account") } }
}
```

- **The domain and the wire are apart in `accounts`.** The domain is its own package with sealed `Email` and `Name` types, no JSON and no mention of Akimbo. `wire.blood` holds the JSON shapes, the problems and the mapping. The `small` app skips this and uses one set of types.
- **The route union reads calls itself.** `@derive(akimbo.Routes)` gives `Route.parse(call)`, so the app layer is one one-line function. Arguments are read as the named operation's own type, so a caller can't name a different one.
- **One derive word per type:** `Value`, `Newtype`, `Query`, `Command`, `Problems` or `Routes`. All but `Routes` include JSON and its schema. Derives write only what a person would otherwise retype, never behaviour.

What the compiler refuses: the wrong answer type, two answers for one operation, a query on a command's method and the reverse, a mark that a derive didn't write, a failure with no meaning given, a route case that doesn't match the operation it holds, two operations that callers would know by one name, an operation with no doc comment, a hash map in what callers send, a pair in a recording, a made-up `OperationName`, `Reply`, `By` or `Token`, and one of the framework's private helpers. Each of these is in `conformance/lies`, and `./check` tries to get away with it every time.

`akimbo.table` checks more, and in a `const` a mistake stops the build. Blood doesn't print the reason, so `akimbo.mistakes(akimbo.draft(...))` lists them as typed values: an app without a name or a version, an operation nobody can reach, a binding or tool missing from the union, a tool listed twice, a malformed path, a path field the operation doesn't have, a problem field that reuses an RFC 9457 name, a tool whose input isn't always a JSON object, two bindings on one address, a binding on `/mcp`, a method that breaks the operation's promise, a pair, a QUERY with nothing to send, a list or nested value in a URL, an input without fields in a URL, a failure whose JSON was renamed, one failure name with two meanings, a newtype whose name is taken, and a failure with a name that Akimbo or another failure has, whatever its capitals.

Still to build:

- **Checking in two steps, because no single context sees everything.** Contract checks operations against the union and gives a `CheckedContract`. HTTP checks bindings against that, such as a path naming a field that doesn't exist, and gives a `Site`. Only a `Site` can be served.

Known limits:

- **Text in a path can't hold a slash,** not even an encoded one, and Blood answers that 400 itself, in plain text. Take such a value from the query string or the body.
- **Nobody has audited how we check tokens,** or Blood's `jwt`, which reads them. With `akimbo.Unaudited` that goes for the cryptography too, and with AWS-LC for Blood's layer around it. Until that changes, let a gateway you trust check tokens for anything that matters.
- **Fixes to AWS-LC take a newer Blood.** Each version of Blood names one version of AWS-LC. When somebody finds a hole in it, your app keeps that hole until Blood has a release with the fix, we have moved to it, and so have you.
- **Akimbo answers plain HTTP,** so something in front of it has to do HTTPS. Blood's server can do that itself, with `run_tls`, but we don't offer it yet.
- `akimbo.Jwt` is given its keys when the app starts. When the sign-in service changes them, restart, or use `akimbo.SignedBy`.
- **A key the service withdraws works for up to an hour more,** or a day if we can't reach the service.
- **Fetching keys rests on Blood's own HTTP client,** which hasn't been audited either, whichever TLS you choose. Tried by hand with `tls.Unaudited` on 30 December 2026, and with `tls.awslc` on 1 January 2027: both fetched the keys of Google's and GitHub's real services, and refused a certificate nobody vouched for. `./check` uses plain `http` on this machine. CI also checks a real token from GitHub with each, and fetches the keys over `https`.
- `http.Client.Host` won't call a private address, so a sign-in service inside your own network needs an `http.ClientFetch` that may.
- **Your own web app has to be named too,** even at the same address as the API, because browsers say which page a command comes from. Forget it and its commands get a 403.
- **No scope includes another.** If `admin` should cover `staff`, the token must list both.
- An MCP client that isn't told a scope may ask for all of them. That happens for a kind of caller that needs none, in an app where another kind needs some.
- A `Home` is an address without a path, so an API behind a prefix can't use the sign-in pages yet.
- **An operation is open unless the union says otherwise.** Nothing notices if neither the route nor the workflow asks for a caller. `conformance/access/` records who can ask for what, so a change shows in review.
- An app that has operations in `By` but uses `Server` instead of `Guarded` compiles, and answers 401 to all of them.
- Only one program can use the `accounts` file, with as many workers in it as you like. Several on one machine can share the SQLite database. Several machines need another kind, behind the same two capabilities.
- **Another program can hold up the SQLite database.** If it saves for longer than five seconds, sign-ups get a 500. Lookups go on until every worker waits. A start waits as long, then gives up and says why. If it reads for a long time, nobody waits, but the log grows until it's done.
- **`bsqlite` is Blood's own SQLite, and young.** It isn't the well-known one, but shares its file format. In `./check` the well-known one looks over a database after a race and a `kill -9`.
- **Without workers, whatever waits holds up everyone else,** such as a save or a question to a database, because Blood's server answers one at a time. `performance.md` has what that costs.
- **When every worker waits, so does everyone else.** `accounts` saves one at a time, in a file or in a database. So if 40 people sign up at once, all 32 workers wait for the disk and a lookup has to queue.
- **An operation runs even if its caller has left.** A worker isn't told. So when a crowd gives up, its requests are still worked through.
- **A layer around `http.App` never sees what workers answer.** To change every answer, put one around `akimbo.Worker` too.
- **A server with workers has one thread that talks to everyone.** On a Mac that was enough for about 108,000 quick requests a second. Several servers with workers each can't be had yet.
- **On a Mac, one of several servers gets every caller.** macOS lets listeners share a port but doesn't spread callers over them. See `handoff.md`.
- **A trap in a workflow stops the whole server,** on a worker too. That's Blood's rule for integer overflow, a failed `assert` or an index out of range, and `Reply.broken` can't catch it. Give numbers a range where they enter, such as `type Percent = u8 where self <= 100`. A value outside it gets a 400.
- **A very large API doesn't fit in a `const`.** Blood works one out with at most 64 MB, and then says `VM byte cap spent`. On 1 January 2027 that was at about 370 small operations, or 160 with nested input. Made in a function instead, `fn api() -> akimbo.Table`, a table with 300 of the large ones works, and is ready within half a second. But then a mistake in it stops the app when it starts, not the build.
- Blood answers some broken requests itself, such as a malformed header or an oversized body. Those errors are plain text, not RFC 9457 problems.
- The log is never shortened, and every account is kept in memory. Fine for an example, not for a big service. The database has neither limit.
- **In a crowd, the file may let somebody wait for as long as the rush lasts,** because Blood's locks don't keep an order. The database has a queue of its own for that.
- Each save waits for the disk. Saving several at once would be the next step if that's too slow.
- Five of the framework's own helpers are public, because another layer calls them: `x_describe`, `x_place`, `x_pointer`, `x_tell` and `x_try`. With `x_pointer`, an app could point at a field that doesn't exist. The others give it nothing it can't get anyway.
- `FindAccount.get(...)`, without `operation()`, isn't possible: Blood refuses an `impl` for every type at once.
- Two apps in one package can both have a `FindFailed`, but its `impl akimbo.Failure for` needs the full name, such as `app.rooms.FindFailed.Case`.
- The cost is one input struct, one `Answers` line and usually one failure union with its problems per operation. This is the first thing to judge against "the smallest app stays small".

## The package split

**On hold for the framework.** Do it when something outside needs Contract by itself. Nothing stands in the way: `./check` already builds each layer as its own package, and none needs another's private names. The cost is that the smallest app would list several packages, not one.

The files already divide along these lines, and `./check` keeps it that way.

| File in `packages/akimbo` | Goes to |
|---|---|
| `operation.blood`, `problem.blood`, `access.blood`, `derive.blood`, `schema.blood`, `unreadable.blood`, `probe.blood` | `contract` |
| `mask.blood`, `recording.blood` | `recording`, for apps that want it |
| `jwt.blood`, `ring.blood`, `keyring.blood`, `unaudited.blood` | `jwt`, for apps that want it |
| `table.blood`, `serve.blood`, `together.blood`, `workers.blood` | `http` |
| `server.blood` | `akimbo` |
| `agent.blood`, `plain_call.blood` | `agent` |
| `effect.blood`, `fetch.blood`, `openapi.blood`, `change.blood` | `publishing` |
| `explorer.blood`, `explorer_files.blood`, `reference.blood` | `explorer` |

## Tooling

- Blood is pinned to v0.0.30 (v0.0.24 was the first release with `std.JsonSchema`), by `toolchain` in `workspace.blood`. `package.lock` pins Blood's `http`, `mcp`, `jsonrpc`, `jwt`, `crypto`, `tls` and `bsqlite` packages to match. `mcp.client` and `mcp.oauth` are only for the tests in `conformance/rooms`.
- `workspace.blood` grants what `http`'s own dependencies may use: a clock for `schedule`, and files and network for `tls.io`. Files for `tls` are allowed in `packages/akimbo/package.blood`, because Akimbo uses it directly, and in `conformance/rooms/package.blood`, because an app chooses its TLS. It asks for them to find the system's certificates. `bsqlite` may use files, the clock, standard output and random numbers, in `examples/accounts/database/package.blood`. It asks for the last because of SQL's own `random()`, which we never call. Review any new grant.
- Other projects fetch `packages/akimbo` from Git, with the `package.blood` in the README. Decided on 31 December 2026. Blood lets a fetched package do less than one in our workspace, and `blood check` here doesn't notice, so `./check` builds such a project. Two things follow. The framework has no `dbg`: a replay says why it stops through the `std.sys.Stdio` that the test gives it. And a test that needs threads or the host is in a `*_tests.blood` file, because Blood skips those in anyone else's project.
- The README's steps and the guide say which Blood to use, and so do `./setup` and `./check`, with `BLOOD_TOOLCHAIN`. Decided on 1 January 2027. Since v0.0.29, Blood refuses a project that's pinned to an older version, unless that variable names it. Its own page gives people the latest release, so our steps stopped at `blood pkg lock` an hour after 0.1.1 came out. They fetch our version in a line of its own, because Blood doesn't offer to when CI or an agent runs it.
- `docs/guide.md` is where a newcomer starts. Decided on 31 December 2026. `conformance/guide.py` follows it to the letter: it adds the code, runs the commands and compares every answer. So the guide can't fall behind the code, and `examples/store` is written from it, never by hand. Its pictures are of the real page, taken with `python3 conformance/guide.py --pictures`. `./check` doesn't compare them, because letters look different on another computer. Keep them small all the same, since Git never forgets one. Whoever uses Akimbo doesn't fetch them: Blood asks for the package's own files only.
- The guide puts what uses the Effect client in a project beside the store, not inside it. Blood refuses to build a package with a link in its folder, unless it's hidden, and pnpm, for one, fills `node_modules` with them. `./check` doesn't fetch Effect for this. It uses the one from `clients/effect`, and the guide has to name the same version.
- Build releases with `--lto thin`.
- npm for the test clients. No workspaces and no moon yet: they share nothing.
- One version for all packages until 1.0.

### A newer Blood

Decided on 31 December 2026. Every morning, CI runs the whole `./check` with Blood's latest release: `.github/workflows/newest-blood.yml`. It may fail, and nothing waits for it. GitHub mails a failure to whoever last changed the schedule. It may start such a run late or leave one out, and it stops them after 60 days without activity in the repository.

Since 1 January 2027 that run has a second job, `newcomer`. It installs Blood as Blood's own page says, and follows the README's steps and the guide with our last release. If that one is red, nobody new gets in, so look at it first.

To move there yourself:

```sh
./setup --newest     # changes workspace.blood and package.lock
./check
```

If that passes, commit those two files, and name the new version in the docs. "Try the examples" in the README needs it too, and `./check` says so. If it doesn't, Blood's notes on the release say what changed, and `blood rewrite` can do some of the work. See `blood guide upgrading`.

### A release

Decided on 31 December 2026. A release is a Git tag, such as `v0.1.0`, because Blood has no registry: other projects name the tag. Each is for one version of Blood. Publishing one is up to the repository's owner.

1. On a branch, start a part at the top of `CHANGELOG.md`, headed by the new version and the Blood in `workspace.blood`. What belongs in it is under "For the next release" in `handoff.md`. Give the README's steps, the beginning of the guide and `packages/akimbo/package.blood` the same. `./check` compares them. Only you can notice when that Blood asks for a newer Clang, and both pages have to say so.
2. Run `./check --release`. From then on, `./check` says what would break the callers of this release.
3. Merge it once CI is green, and publish it right away. Until then, the README names a tag that doesn't exist:

   ```sh
   git fetch origin
   git show origin/main:CHANGELOG.md | awk '/^## /{n++; next} n==1' | gh release create v0.1.2 --target "$(git rev-parse origin/main)" --prerelease --title "Akimbo 0.1.2, for Blood 0.0.30" --notes-file -
   ```
4. Follow the README's steps and the guide once, from GitHub. `gh workflow run newest-blood.yml` does that in its job `newcomer`.

- **Never move a tag.** Blood refuses one that no longer holds the commit in somebody's `package.lock`. Make a new release instead.
- **The README's steps and the guide belong to the last release.** When we move to a newer Blood, they stay as they are. `./check` tries them with the framework and the Blood of the checkout. If they need another change to work, they no longer fit the last release, so make a new one along with it.
- **It's marked as a pre-release** for as long as Akimbo isn't fit for production.

`./check` runs everything, and CI runs `./check`:

1. `blood check`, `blood lint` and `blood test`, including the allocation budgets. A warning from lint stops it, advice doesn't. In memory, Blood's own MCP client uses `rooms` as a new client and as an older one
2. The code keeps to `language.md` and `context-map.md`
3. Every app builds
4. The committed clients, plain and Effect, match fresh ones, and type-check. So do the lists of who can ask for what
5. The recorded HTTP and MCP requests get the same answers, from `accounts` and from the smallest app. `accounts` gives them with a file and with a database
6. Both clients and the official MCP client work against a live server
7. An account survives `kill -9`, also in the middle of a race for the same emails on several workers, in a file and in a database. A second program can't open the same file, or share the port. Every app says so when its port is taken
8. Both clients read awkward answers from `rooms`: missing values, unions, maps and lists
9. The official MCP client meets a closed tool, finds the sign-in service, signs in and comes back, with each kind of signature. If its token lacks a scope, it goes back for that. Once with Blood's own cryptography, and once with AWS-LC
10. The OpenAPI documents match fresh ones, are valid, and describe what the live server does
11. A page in a real browser can use the API from a site it knows, and from no other. Our own `/docs` asks with either hand and with both, by button, by key and by shooting the door. It keeps a token to itself and contacts nobody else. So does Scalar's. Ours takes a token wherever one is needed, and asks about the id that was typed, however big
12. A sign-in service hangs, recovers and changes its keys. Nobody waits for it, four servers cause one question, and the new key works on each without a restart. One server gets its keys the same way, alone or with workers. If the port is taken, the app says so and doesn't blame the service
13. Nothing breaks callers of the last release, unless the version says so. Clients generated earlier agree about what would
14. Real calls to `orders` are recorded, nobody is in the files, and the tests replay the same recording
15. In a project of its own that fetches Akimbo as the README says, the smallest app gives the same answers. All the others pass `blood check` that way too, `rooms` builds with AWS-LC by the lines in the README, a gap in a recording says what was asked, and Blood refuses everything in `conformance/lies`. The README, `CHANGELOG.md` and the package name the same version, and the README's steps the Blood it's for
16. Whoever follows the guide for newcomers gets every answer it promises, and ends up with `examples/store`. An agent can do there what the guide says, and both TypeScript clients rent a film. TypeScript misses the line that the guide has you take out, and finds in Effect's types what the guide says is there. A test shows what's wrong with a table

Three more things happen only in CI, each in a job of its own:

- **A real token.** `conformance/real_token.py` asks GitHub for a token that vouches for the run, and `rooms` tells it who it is, as a person and as an agent. A token made for another address, or changed on the way, gets a 401. All of that happens twice: with Blood's own cryptography, and with AWS-LC. Decided on 31 December 2026: no other job has `id-token: write`. Every program in a job may use its permissions, so nothing from npm runs in this one. AWS-LC does, as Blood's makers built it. It comes from where Blood comes from, and Blood compares it with the hash in its own package.
- **The newest Blood, and a newcomer,** every morning. See "A newer Blood" above.

## Order of work

1. ~~Repo with the prototype and its checks~~
2. ~~Push it to GitHub and see CI pass~~ Done on 29 December 2026. Public, under the MIT licence
3. ~~Write `language.md` and `context-map.md`~~ `./check` enforces both
4. ~~Finish the `accounts` scenario~~ Its events are saved, and survive a crash
5. ~~Independent design review~~ Done on 27 December 2026. Its serious findings are fixed
6. ~~Move the examples into packages of their own~~ The framework stays in one
7. ~~Then the rest of roadmap milestone 1~~ From here on, `roadmap.md` says what's next

## Decided

- Query or command is said on the operation's type. The HTTP method, including QUERY, belongs to the binding.
- HTTP and Agent are separate contexts. Tools have a list of their own in the table, decided on 28 December 2026, so Agent never sees a binding.
- Contract holds a problem's type, kind and title. HTTP turns the kind into a status, and MCP leaves the status out.
- Access works by proof, and the proof is a value: `By<Customer, CancelOrder>`. It replaced the planned `Authorized` capability on 28 December 2026, because the workflow then knows who is asking, not only that someone may.

The review may still challenge everything here except the first.

## Decisions needed

- None at the moment.

## Watch for

- **Too many packages too soon.** Four contexts and one composition package is enough.
- **Borrowed code.** We found no licence file in Rain's repository on 25 December 2026, so take ideas from it, not code.
- **Mapping code.** Keeping JSON out of the domain means writing conversions. It's worth it in `accounts` as a teaching example, but Akimbo shouldn't force it on small apps.
