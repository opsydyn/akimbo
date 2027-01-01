# Akimbo

<img src="explorer/art/word.png" width="405" alt="Akimbo, in bone letters over two crossed sawn-off shotguns">

An HTTP framework for [Blood](https://github.com/anomalyco/blood). Describe an operation once and it serves people over HTTP and agents over MCP, with typed errors and generated TypeScript clients.

**A prototype. Not for production:** nobody has audited it or the Blood underneath, and anything may still change.

**New here?** [The guide](docs/guide.md) builds your first API with you: a video store that rents out old horror films.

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

The first list is for people over HTTP, the second for agents over MCP. An operation can be in either, or both. To serve them:

```rust
provide { ..., akimbo.Server(API) } { akimbo.serve_alone(8096)? }
```

If the port is taken, it says so. This runs one operation at a time, so if yours have to wait for something, see "Operations that wait". `examples/small` is a whole app.

If you want, your API also gets a page where people can read it and try it, over HTTP and as an agent. Here's the one of the guide's video store:

[![A torchlit hall with a door for each operation. Someone has asked to find a film with both guns, and HTTP and the agent both got it](docs/pictures/both-barrels.png)](docs/guide.md)

## Start an app of your own

[The guide](docs/guide.md) takes you there step by step, and explains what you write. This is the short way, with an app that's already finished.

You need [Blood](https://github.com/anomalyco/blood#get-started), and Clang, which it builds with. On a Mac, that comes with the Xcode Command Line Tools, and `clang --version` should say 17 or more. On Linux, you need 16 or newer, or 18 with an Arm processor. This release of Akimbo is for Blood 0.0.30, so fetch that one, even if yours is newer, and have your terminal use it:

```sh
blood toolchain install 0.0.30
export BLOOD_TOOLCHAIN=0.0.30
```

Begin with our smallest app, under a name of your own:

```sh
blood new store && cd store
curl -fsSL https://raw.githubusercontent.com/opsydyn/akimbo/v0.1.2/examples/small/main.blood | sed 's/small/store/' > main.blood
```

Make this your `package.blood`:

```rust
Package {
    name: "store"
    entry: "store.main"
    toolchain: "0.0.30"
    deps: [
        Dep { name: "akimbo", source: .Git { url: "https://github.com/opsydyn/akimbo.git", tag: "v0.1.2", path: "packages/akimbo" }, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler, .Stdio] }
        Dep { name: "http", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
    ]
    grants: [
        Grant { via: ["http", "schedule"], source: .Blood, caps: [.Clock] }
        Grant { via: ["http", "tls.io"], source: .Blood, caps: [.Fs, .Net] }
        Grant { via: ["akimbo", "tls"], source: .Blood, caps: [.Fs] }
    ]
}
```

And start it:

```sh
blood pkg lock
blood run
```

It says nothing, and waits for callers. Ask it from another terminal:

```sh
curl http://127.0.0.1:8096/accounts/1
```

- **You get a release, not the newest commit.** [CHANGELOG.md](CHANGELOG.md) says what's in it, and what to know first. The rest of this page is about `main`, which may be ahead: [the release has a page of its own](https://github.com/opsydyn/akimbo/blob/v0.1.2/README.md).
- **For a newer one,** change the tag, and `toolchain` to the Blood it's for. Run the first two commands for that Blood, and then `blood pkg update`.
- **Blood asks you what each package may touch.** Nearly all of this is what its own `http` needs. Akimbo adds `.Stdio`, to say that a port is taken, for example.
- **Each release is for one version of Blood,** because Blood changes quickly. `toolchain` says which. A newer Blood refuses to work on an app for an older one, unless the terminal has that `export`. So give it to every new terminal.
- **If you list `tls` yourself,** as an app with `tls.Unaudited` does, leave out the last grant. Blood wants to hear it only once.
- **In a workspace,** `toolchain` and `grants` go into `workspace.blood`.

## Ids and other values of their own kind

```rust
@derive(Copy, akimbo.Newtype, Eq, Show)
struct AccountId { raw: u64 }
```

In JSON it's still a plain number. In Blood you can't pass another kind of id by mistake, and in TypeScript neither: there it's a brand. Write `AccountId(1)` in the plain client and `AccountId.make(1)` in the Effect one.

JavaScript rounds whole numbers above 2^53, so both clients refuse an answer with a bigger one. If your ids get that big, hold a `str`.

## Who may ask

Say it in the union, and the workflow gets a checked `Customer`:

```rust
enum Route { FindOrder(FindOrder), CancelOrder(akimbo.By<Customer, CancelOrder>) }
```

An operation without `By` is open to everyone. [The guide](docs/guide.md#5-members-only) shows every step, up to a workflow that gets its caller.

Each kind of caller says how to make one from what a good token says. If it needs scopes, it says which:

```rust
impl akimbo.Caller for Staff {
    fn scopes() -> Vec<akimbo.Scope> { [akimbo.Scope.of("staff")] }
    fn from_claims(claims: akimbo.Claims) -> Option<Self> { .Some(Staff { name: claims.subject.clone() }) }
}
```

Akimbo checks them, and tells a caller whose token lacks one which to ask for. Agents that support this go back for it by themselves.

Does a sign-in service give your callers tokens of three parts, with a dot between each? Then it signs them, and this is what changes in `main`:

```rust
// Where callers reach you, and the service as its tokens name it. Only an address on this machine may do without https.
let home = akimbo.Home.at("https://api.example.com", "https://login.example.com")?
provide { akimbo.Unaudited, tls.Unaudited, http.Client.Host, ..., akimbo.SignedBy(home), akimbo.Guarded(API) } { akimbo.serve(8096)? }
```

`Guarded` takes the place of `Server`, and `serve` that of `serve_alone`. The first two names are the cryptography your app trusts. That's [for you to choose](#choose-your-cryptography), with a line or two in `package.blood`.

`akimbo.serve` fetches the service's keys in the background and notices when they change, so no caller waits for it. People's programs send their token as `Authorization: Bearer ...`, and agents find out by themselves where to get one. If you already have the keys, use `akimbo.Jwt(home, keys)` and `akimbo.serve_alone`. For anything else, such as sessions or keys you hand out, write a `SignIn` of your own: see `examples/orders`.

A CI run can sign in too, with no secret to keep. GitHub signs a token for any job with `id-token: write`, so let your API follow `https://token.actions.githubusercontent.com`. Our own CI tests that. **Any repository on GitHub can get a token for your address.** So let `from_claims` compare `claims.subject` with [how GitHub writes yours](https://docs.github.com/en/actions/reference/security/oidc), such as `repo:you@1/yours@2:`, up to and including that last colon. These tokens carry no scopes.

### Choose your cryptography

A sign-in service signs each token, and publishes the keys to check it with. So an app that trusts one needs cryptography twice: to check the tokens, and to fetch those keys over TLS. Neither has a default, so you always see what you trust. Leave one out, and Blood won't build your app. With `akimbo.Jwt` you have the keys already, and need only the first.

| What for | Written in Blood | AWS-LC, in C |
|---|---|---|
| Checking tokens | `akimbo.Unaudited` | `crypto.awslc.Sys, crypto.awslc.Live` |
| Fetching the keys | `tls.Unaudited` | `tls.awslc.Sys, tls.awslc.Live` |

**This is new on `main`,** and comes with our next release. The last one, 0.1.2, always checks tokens with Blood's own. There you only choose the TLS, and leave out the names for checking tokens.

**Blood's own is for trying things out.** It refuses a forged token too, but nobody independent has looked for mistakes in it. In your `package.blood`, add this to the `deps`, take out the last grant, and run `blood pkg lock`:

```rust
Dep { name: "tls", source: .Blood, caps: [.Fs] }
```

**[AWS-LC](https://github.com/aws/aws-lc) is what Blood recommends for real apps.** AWS maintains it for itself and its customers, tests every change, and has proved parts of it right. Add this to the `deps`, and run `blood pkg lock`. Nothing else in there changes, also if you come from Blood's own:

```rust
Dep { name: "crypto.awslc", source: .Blood, caps: [.Random], allow_ffi: true }
Dep { name: "tls.awslc", source: .Blood, caps: [.Fs, .Random], allow_ffi: true }
```

In `main`, its four names take the place of the other two:

```rust
provide { crypto.awslc.Sys, crypto.awslc.Live, tls.awslc.Sys, tls.awslc.Live, http.Client.Host, ..., akimbo.SignedBy(home), akimbo.Guarded(API) } { akimbo.serve(8096)? }
```

- **Akimbo still isn't fit for production with it.** Nobody has audited Blood's layer around AWS-LC, Blood's HTTP server, or us.
- **`allow_ffi` lets C code run in your app,** and Blood can't hold that back.
- **The first build fetches the library,** about 2.6 MB. The makers of Blood built it from AWS's source, and Blood compares it with the hash in its own package. It's for Linux with glibc 2.35 or newer, macOS 14.4 or newer, and Windows. We haven't tried Windows.
- **A fix to AWS-LC takes a newer Blood, and an Akimbo for that Blood.** Each Blood names one version of it.
- **Your app gets about 1.6 MB bigger,** and stays about as fast: see `docs/performance.md`.

**Neither encrypts your own API.** Akimbo answers plain HTTP, and a token is a secret. So let something in front of it do HTTPS.

## When a request is wrong

Whoever sent it hears what's wrong in plain words, with a pointer to each place, and nearly always all of it at once. There's nothing to write for that, and agents hear the same:

```json
{"type":"/problems/invalid","title":"Invalid request","errors":[
  {"detail":"must be a whole number, not text","pointer":"#/id"},
  {"detail":"is missing","pointer":"#/lines/0/count"}
],"status":400}
```

What only your domain can judge, such as whether something is an email address, you say yourself: see `registration` in `examples/accounts/app/wire.blood`.

## When something breaks

Some things are no caller's fault, such as a full disk. Answer with `akimbo.Reply.broken(why)`, as `examples/accounts/app/main.blood` does, and all they hear is "Internal Server Error". You hear why, on standard error:

```text
akimbo: register_account is broken: the account could not be saved: No space left on device
```

To search that, or to send it somewhere else, give your app a log.

**This is new on `main`,** and comes with our next release. The last one, 0.1.2, prints everything, whatever `main` says.

Blood has several logs. Add this to the `deps` in your `package.blood`, and run `blood pkg lock`:

```rust
Dep { name: "log", source: .Blood, caps: [.Clock, .Env, .Fs, .Stdio] }
```

Then `main` provides one, like everything else. This one writes a line of JSON for each thing it hears, also on standard error:

```rust
pub fn main() needs { std.Log } fails { std.sys.IoError, http.RouteConflict } {
    provide { std.sys.Host, log.Stderr(log.Stderr.Config { format: .Json }), InMemory, OneEmail, Accounts, akimbo.Server(API) } {
        akimbo.serve_alone(8096)?
    }
}
```

There, the line above looks like this:

```json
{"ts":"2027-01-01T12:00:00Z","level":"error","kind":"event","target":"akimbo.http","msg":"register_account is broken","fields":{"operation":"register_account","why":"the account could not be saved: No space left on device"}}
```

- **`target` says where it came up:** `akimbo.http` for people, `akimbo.mcp` for agents, `akimbo.keys` for the keys of a sign-in service, and `akimbo.recordings` for a recording that wasn't kept.
- **An error needs you now, and a warning can wait.** If the keys can't be fetched, for instance, the ones you have stay good for a day. It's only an error when you have none.
- **`needs { std.Log }` stays in every `main`,** with a log or without. Blood's logs can be stacked, and this is the bottom one, which keeps nothing. If it's the only one, or yours doesn't take errors, Akimbo prints what broke instead.
- **Provide your log beside `akimbo.Server(API)`, as here, or around it.** Akimbo never hears of one that's further in.
- **Any `std.Log` will do,** though we've only tried this one. `blood guide telemetry` has others, for a file or a service. Keep this one beside them. On a full disk a file gets nothing, and Akimbo can't tell.
- **A log runs while the caller waits.** So a slow one slows your app down, and one that crashes stops the server.
- **We never add who asked, or what they sent.** The reason is the one you gave, so leave that out of it too.
- **If the server can't start, that's still printed,** in plain words and not as JSON. Your app gets it as a failure too. With [several servers](#more-quick-requests-than-one-core-can-take) you print it yourself.

## Operations that wait

While an operation waits for a database or a disk, `akimbo.serve_alone` answers nobody else. So give the server workers, which are threads that run your operations:

```rust
provide { database.Sqlite(path, 32), Accounts, akimbo.Server(API), std.tasks.PoolTasks } {
    akimbo.serve_with_workers(8096, 32)?
}
```

- **Now 32 operations can wait at once,** whether people or agents asked for them, and quick ones carry on meanwhile. See `examples/accounts`, which can keep its accounts in an SQLite database, with a connection for each worker.
- **Ask for as many workers as may have to wait at the same moment.** A worker with nothing to do costs next to nothing.
- **If all of them are busy,** up to 1,000 more requests wait for one. Whoever comes after that hears at once to try again in a second.
- **A quick operation takes about three times as much CPU this way.** If all of yours are quick, stay with `serve_alone`. `docs/performance.md` has the numbers.

Every service your operations use is a `shareable service`, even in an app without workers. Blood then refuses one that threads can't safely share.

With `akimbo.SignedBy`, put this around it, so its keys stay fresh:

```rust
akimbo.with_fresh_keys(|| akimbo.serve_with_workers(8096, 32)?)
```

## More quick requests than one core can take

Run several servers on one port:

```rust
provide { InMemory, OneEmail, std.tasks.PoolTasks } {
    akimbo.serve_together(8096, 4, |door| serve(door))?
}

fn serve(door: akimbo.Door) -> akimbo.DoorsClosed needs { LoadAccount, CheckEmail, std.Log, ... } {
    provide { Accounts, akimbo.Server(API) } { door.serve() }
}
```

This spreads the work on Linux. A Mac sends every caller to one of them. Each still runs one operation at a time, so this is for quick ones.

The servers share the capabilities you provide around them and nothing else. If one server stops, they all do.

`DoorsClosed` says why they stopped, or that the port was taken. Print it, as `conformance/rooms` does, because Blood only names a failure that leaves `main`. With one server, Akimbo prints it for you.

`akimbo.with_fresh_keys(|| try akimbo.serve_together(...))?` keeps the keys fresh here too. However many servers there are, the sign-in service is asked once.

## Describe it

```rust
akimbo.Server(API.documented())
```

This puts a page to read and try the API at `/docs`, and an OpenAPI document at `/openapi.json`. Anyone who can reach your server can see them, so it's off until you ask.

The page is Akimbo's own: a hall from a 90s shooter, with a door for each operation, and you ask by shooting it. One gun asks over HTTP and the other as an agent, and with both you see whether they get the same answer. An id from one answer goes straight into the next question. It loads nothing from elsewhere, and has a calm mode for quieter offices. If you'd rather have [Scalar](https://scalar.com), say so:

```rust
akimbo.Server(API.documented(.Scalar))
```

`akimbo.openapi(API)` prints an OpenAPI 3.2 document from the same table, without serving anything. See `conformance/openapi`.

## Call it from TypeScript

`akimbo.fetch_client(API)` prints a client that needs nothing but `fetch`:

```ts
const api = connect({ baseUrl: "https://api.example.com" })

const said = match(await api.find_account({ id: AccountId(1) }), {
  ok: ({ name }) => `Hello ${name}`,
  NoSuchAccount: ({ id }) => `There's no account ${id}`,
  Invalid: ({ errors }) => `${errors.length} things to fix`,
  lost: ({ why }) => why
})
```

A call never throws. Leave out a way it can fail and this doesn't compile, unless you add a function for the rest: `match(got, { ok: show }, (problem) => ...)`. `lost` means no answer came, or one this client doesn't know. It's in lower case because it's ours, not one of your API's failures. A plain `switch` on `problem._tag` works too.

For [Effect](https://effect.website) there's `akimbo.effect_client(API)`. [The guide](docs/guide.md#with-effect) shows how to print and use it. See also `clients/fetch` and `clients/effect`.

## Try it as anyone

```rust
assert akimbo.probe(cancel, akimbo.signed_in("7")) is .Answered(_)
assert akimbo.probe(cancel, akimbo.signed_in("8")) is .Failed(.NotYours { .. })
assert akimbo.probe(cancel, .Silent) is .Refused(.NotSignedIn)
```

No server and no token, but the real rules. The answer comes in the operation's own types, so expecting a failure it can't have won't compile. See `examples/orders/main_tests.blood`.

## Turn a failed request into a test

```rust
@derive(akimbo.Recordable)
shareable service LoadOrder { fn by_id(id: OrderId) -> Option<Placed> }
```

That writes `LoadOrder.Recorded`, which keeps every answer, and `LoadOrder.Replayed`, which gives them again without a database. A recording holds no names, texts or ids, only made-up ones that match where the real ones did. It lists every plain number and word it left as it was, so read that before you share it.

```sh
RECORD_TO=recordings build/orders
```

Then paste the file into a test:

```rust
provide { std.sys.SystemStdio, akimbo.Player(NOT_HIS) } {
    provide { LoadOrder.Replayed } {
        provide { Orders } { assert akimbo.replay(CancelOrder.operation()) is .Failed(.NotYours { .. }) }
    }
}
```

If the workflow asks for something that the recording doesn't have, the test stops and says what was asked. That's what `SystemStdio` is for.

See `RecordedOrders` in `examples/orders/main.blood`, and `recordings_tests.blood` beside it.

## Change it safely

```rust
akimbo.promises(API)          // what callers rely on, as JSON to keep with a release
akimbo.changes(was, API)?     // what's different now, and what breaks them
```

```
find_account: BREAKS the answer's #/email is gone
find_account: the answer's #/created_at is new

That breaks callers of 1.0.0, and 1.1.0 doesn't say so. Undo it, or make it a new major version.
```

So a break is something you decide, by changing `version` in `akimbo.App`. Before 1.0, a new minor version is enough. See the last lines of `examples/orders/main.blood` for how an app offers this to a build.

## Web pages

A web page can't use your API until you name the site it comes from, your own included:

```rust
let sites = akimbo.Sites.of(["https://app.example.com", "http://localhost:5173"])?
provide { ..., akimbo.Server(API.open_to(sites)) } { akimbo.serve_alone(8096)? }
```

## Try the examples

Blood is all you need for this too, in the version that `main` is for:

```sh
git clone https://github.com/opsydyn/akimbo.git && cd akimbo
blood toolchain install 0.0.30
export BLOOD_TOOLCHAIN=0.0.30
blood pkg fetch
blood run accounts.main
```

And in another terminal:

```sh
curl -H 'Content-Type: application/json' -d '{"name":"Ada","email":"ada@x.io"}' http://127.0.0.1:8096/accounts
curl http://127.0.0.1:8096/accounts/1
```

Accounts are kept in `accounts.jsonl`, or wherever `ACCOUNTS_FILE` says. With `ACCOUNTS_DB=accounts.db` they're kept in an SQLite database instead. Agents connect to `http://127.0.0.1:8096/mcp`.

`small.main`, `orders.main` and `store.main` start the same way, on the same port.

## Work on Akimbo

This also takes Node 22.18 or newer, and Python 3. `./setup` installs what the tests need, a browser included. `./check` runs everything that has to pass before a commit, and fetches AWS-LC and Blood's `log` the first time. Both find the right Blood by themselves.

## Look around

- `examples/small`: the smallest app, in one file
- `examples/accounts`: the full pattern. The domain, the app and two storages, a file and an SQLite database, are packages of their own
- `examples/orders`: an order only its own customer can cancel, over HTTP or MCP
- `examples/store`: the video store that [the guide](docs/guide.md) builds
- `packages/akimbo`: the framework
- `docs/language.md` and `docs/context-map.md`: the words we use, and what may depend on what
- `docs/handoff.md`: where things stand, what the next release changes for your app, what to try by hand, and what nobody has tried yet
- `CHANGELOG.md`: what each version brings
- `docs/monorepo-plan.md`, `docs/roadmap.md`, `docs/performance.md`

[MIT](LICENSE). The lettering in the explorer is [Jersey 10](https://github.com/scfried/soft-type-jersey), under the [Open Font License](explorer/art/jersey-OFL.txt).
