# Akimbo roadmap

Last updated: 1 January 2027. Akimbo is an HTTP framework for [Blood](https://github.com/anomalyco/blood): one description of an API serves people over HTTP and agents over MCP. Not for production. Terms are defined in `language.md`, and `handoff.md` says who is doing what.

## Principles

- An API is functions and types. No decorators on handlers.
- Describe each thing once. HTTP, MCP, OpenAPI, clients and docs all come from the operations and their bindings.
- Errors are typed from the Blood handler to the browser.
- Nothing is exposed to agents unless it is listed as a tool.

## Where we are

Working in the prototype:

- `Route` union as the source of truth, using `std.JsonSchema`
- A different answer and failure type for each operation, checked by the compiler
- HTTP GET, QUERY, POST, PUT, PATCH and DELETE, with fields from the path, the query string and the body
- OpenAPI 3.2 for HTTP callers, printed from the same table
- MCP 2026-07-28 over HTTP, and older clients too, tested with the official TypeScript client
- Generated clients, one in plain TypeScript and one for Effect, type-checked and run. An operation with two addresses is one function, at the first
- Names, failure kinds and methods taken from types, not strings
- What has to be true can't be made up: who is asking, what an operation does, and in `accounts` that somebody has an account. `./check` tries to lie about each
- A check that lists, as typed values, the mismatches the compiler can't see
- RFC 9457 problems for every HTTP error Akimbo sends (Blood answers some broken requests itself, in plain text), read back as tagged values by both clients
- An `accounts` example with the domain, the wire and storage kept apart. It keeps accounts in a file or in an SQLite database, and they survive a power cut in both
- Tools listed apart from addresses, so an operation can be for people, for agents or for both
- Each app introduces itself to agents with its own name and version
- Every mistake in a request told at once, in plain words and with a pointer to each place, whether it can't be read or the app refuses it
- The table built and checked at compile time: about 280,000 requests a second on one core, if no operation has to wait (see `performance.md`)
- Large APIs: one with 300 operations builds in seconds, and hardly answers any slower than one with eight
- Workers, so an operation that waits holds nobody else up. They share one storage, proven with a race and `kill -9`
- Several servers on one port, for an app with more quick requests than one core can take
- Access for people and agents, with sign-in by JWT, scopes, and keys that are fetched and refreshed, once for however many workers or servers
- Tests without a server: probe an operation as anyone, or replay a recorded call with the people taken out
- Our own page to read and try an API at `/docs`, with Scalar as the alternative
- A check that tells which changes break callers of the last release
- Use from another project, by steps in the README that `./check` follows too
- A guide for newcomers, with pictures. `./check` follows that as well, and `examples/store` is what it leads to
- Releases that such a project can name, the first being `v0.1.0`

Runs on Blood v0.0.30, as a normal project outside Blood's source tree. Public at [opsydyn/akimbo](https://github.com/opsydyn/akimbo) under the MIT licence since 29 December 2026, with every check run in CI.

Known gaps:

- If JSON has another name for a field, with `@std.Json(rename: ...)`, an app's own check still points at the name in Blood.
- The only real sign-in service whose tokens we've checked is GitHub's, for CI runs. We haven't tried one where people sign in.
- The cryptography underneath hasn't been audited.

`handoff.md` lists what has never been tried.

## Next

Nobody has started on any of these. The order comes from a review of this page on 1 January 2027. What came first before that is built: everything from workers to the guide for newcomers, and the move to Blood v0.0.30.

- **Cryptography that an app can choose.** This is the biggest reason why Akimbo isn't fit for production. Blood says to use AWS-LC for real apps: that has been audited, though Blood's thin layer around it hasn't. `tls.awslc` can already take the place of `tls.Unaudited`, but we haven't tried it. For tokens, `crypto.Crypto` has had every kind of signature that we check since v0.0.29, so `Check.accepts` can ask it instead. Both run C code in the app's process, and need permission for that.
- **What went wrong, in the app's own log.** Akimbo prints it to standard error. Through Blood's `std.Log` an app could choose where it goes, and search it.
- **The range of a newtype in its schema.** Blood leaves a `where` out, but our own derive can see it. Then an agent knows that a percentage ends at 100 before it asks, and a number out of range is told together with everything else.
- **Several servers on more than two cores, and on a Mac.** Since workers, only an app with more quick requests than one core can take needs several. On a Mac one of them gets every caller, and `handoff.md` has a fix that worked in a scratch copy.
- **Safari itself, and a screen reader,** for the explorer.
- **A base address for problem types.** RFC 9457 recommends absolute URIs where possible, and otherwise a full path, which ours are. It can become an option, so nobody's clients break.

Dropped on 30 December 2026: saving several events at once. Only the `accounts` example would gain.

## Milestones

### 1. Core types

- [x] Each operation returns its own type (prototype)
- [x] Failures checked per operation by the compiler (prototype)
- [x] Short syntax: types said once, names from types, failure kinds as a `match` (prototype)
- [x] Newtypes for ids and other values, in one word (prototype: `akimbo.Newtype`)
- [x] RFC 9457 problem details as the only error format (prototype)
- [x] QUERY, PUT, PATCH and DELETE, with fields from the path, query string and body (prototype)
- [x] QUERY's header rules (prototype)

### 2. Safe to expose

- [x] Access, shared by HTTP and MCP: `By<Customer, CancelOrder>` can't exist until the caller is known (prototype)
- [x] Agents find out by themselves where to sign in: protected resource metadata (RFC 9728), proven with the official MCP client (prototype)
- [x] A ready-made `SignIn` for JWTs signed with RS256, ES256 or EdDSA (prototype: `akimbo.Jwt`)
- [x] Fetch the service's keys, and fetch them again when they change, without anyone waiting (prototype: `akimbo.SignedBy` and `akimbo.serve`)
- [x] A token from a real sign-in service, checked in CI: GitHub's (`conformance/real_token.py`)
- [x] `insufficient_scope`, so an agent learns which scopes to ask for next, proven with the official MCP client (prototype: `Caller.scopes`)
- [x] Error domains: storage errors never reach a caller (prototype: `Reply.broken`)
- [x] CORS, including preflight for QUERY, proven in a real browser (prototype: `API.open_to(sites)`)
- [x] `Content-Type` checks on every body, for people and agents (prototype)

### 3. Describe it

- [x] OpenAPI 3.2 export, checked against a live server (prototype: `akimbo.openapi(API)`)
- [x] Serve the document to anyone, if the app asks for it with `API.documented()` (prototype)
- [x] Effect client: problem details as tagged errors (prototype)
- [x] Effect client: newtypes as branded types (prototype)
- [x] Plain `fetch` TypeScript client (prototype: `akimbo.fetch_client`)

### 4. Easy to trust

- [x] Record and replay: turn a request into a test that needs no database (prototype: `akimbo.Recordable`)
- [x] Probe: try an operation as different callers without starting a server (prototype: `akimbo.probe`)
- [x] Contract comparison: show which changes would break existing clients, and run it in CI (prototype: `akimbo.changes`)
- [x] Every morning, the whole check with Blood's latest release (`.github/workflows/newest-blood.yml`)

### 5. Fast

- [x] Table built at compile time (prototype)
- [x] No session for a plain MCP call: about 232,000 a second on one core (prototype)
- [x] Problems written ahead of time (prototype)
- [x] Allocation limits in `./check` (the budgets are in `examples/accounts/app/bench.blood`)
- [x] Several servers on one port, sharing one storage (prototype: `akimbo.serve_together`). The gain from more cores isn't measured yet
- [x] An operation that waits holds up nobody else (prototype: `akimbo.serve_with_workers`)
- [x] An example that asks a real database (`accounts`, with `ACCOUNTS_DB`)
- [x] Several servers for apps that use `SignedBy`, with one set of keys (prototype: `akimbo.with_fresh_keys`)

### 6. API explorer

- [x] Scalar at `/docs`, from our OpenAPI document (prototype: `API.documented(.Scalar)`)
- [x] Our own explorer, in HTML made from the table (prototype: `API.documented()`)
- [x] Try ours in Firefox, and in WebKit, Safari's engine (by hand, on 30 December 2026)
- [ ] Try ours in Safari itself, and with a screen reader
- [ ] Look at Blood UI again when it puts its text in the page

### 7. Open to others

- [x] Public repo, MIT licence, CI on every push
- [x] Use from another project, written down and checked
- [x] A first release, `v0.1.0`
- [x] A guide for newcomers (`guide.md`), with both TypeScript clients
- [x] Steps that work whichever Blood somebody has, followed every morning with its latest release and ours
- [ ] `CONTRIBUTING.md`

## Design: errors (RFC 9457)

Built in the prototype. Every HTTP error is `application/problem+json`:

```json
{
  "type": "/problems/email-taken",
  "title": "Email already in use",
  "email": "ada@x.io",
  "status": 409
}
```

The app says what each failure means, at the edge:

```rust
@derive(akimbo.Problems)
enum RegisterProblem { EmailTaken { email: str } }

impl akimbo.Failure for RegisterProblem.Case {
    fn problem(case: Self) -> akimbo.Problem {
        match case { .EmailTaken => .Conflict("Email already in use") }
    }
}
```

Decisions:

- **`type` replaces `_tag` on the wire**, and comes from the case name. The Effect client turns it back, so `Effect.catchTag("EmailTaken", ...)` still works.
- **App authors write only the kind, the title and the domain fields.** `ProblemType`, `Title` and `Status` are newtypes with private fields. HTTP makes the status from the kind and uses it for both the body and the response, so the two can't disagree.
- **Status belongs to HTTP.** Agents get the same problem over MCP without it.
- **Unexpected failures and unknown paths have no `type`**, which RFC 9457 reads as `about:blank`, and never include internals.
- **What breaks on the agents' side stays in our log too.** The agent only hears "Internal Server Error".
- **Unreadable input** is one `Invalid` problem with an `errors` list. Each entry has a `detail` and, when known, a `pointer` such as `#/email`.
- **A problem can't reuse a standard name** such as `status` or `detail` for its own field. `akimbo.mistakes` reports it.

Every wrong field is reported at once. The app checks each field, then joins the results:

```rust
let (name, email) = akimbo.both(
    akimbo.field(RegisterAccount.Field.Name, try domain.Name.parse(c.name), say_name),
    akimbo.field(RegisterAccount.Field.Email, try domain.Email.parse(c.email), say_email),
)?
```

- `RegisterAccount.Field` is written by the `Query` and `Command` derives, so a mistyped field won't compile.
- `say_email` is a `match` from the domain's reason to the caller's words, so a new reason won't compile until it has some.
- For three or more fields, nest it: `both(both(a, b), c)`.

JSON that can't be read never gets that far. The framework tells about it by itself, to people and agents alike:

| Sent | Told |
|---|---|
| `"id": "abc"` | `#/id` must be a whole number, not text |
| `"lines": [{"code": "a"}]` | `#/lines/0/count` is missing |
| `"pay": "Cheque"` | `#/pay` must be Cash or OnAccount, or an object with only `Card` |
| `{"id": 7` | send valid JSON: this ends too early |

- **Good requests don't pay for it.** Blood's reader stops at the first mistake, and its words are for us: "expected u64, found Token.Str at byte 6". Only when it has refused does `unreadable.blood` go through the text again, beside the operation's schema, and collect them all. `performance.md` has what that costs.
- **The schema doesn't show everything.** It leaves out a `where`, and that a type refuses names it doesn't know. Then we put what Blood stopped at into words. That's one mistake at a time, so a second number out of its range is only told once the first is right. A rule we have no words for, such as `self % 2 == 0`, becomes "isn't an allowed value". So does any rule for text, because Blood doesn't tell us which it was, except that an empty text "can't be empty".
- **A type with its own way of reading is quoted.** If its `impl std.Json` fails with `expected: "an amount such as 12.50"`, callers hear "must be an amount such as 12.50". What starts with a capital counts as the name of a type, and stays with us. If its schema, written by hand, allows several kinds of value, we leave them all to that reader.
- **Text that isn't JSON gets one message,** because the rest would only follow from that.
- **An answer stops growing** after about 2,000 bytes of mistakes, since somebody could send a million.

## Design: OpenAPI 3.2

`akimbo.openapi(API)` prints the document, as `effect_client` prints the client. It's for HTTP callers: an operation that only agents can use isn't in it.

- **Blood's JSON Schemas go in as they are,** because OpenAPI 3.2 uses the same version. So number limits come along, except those a `where` adds, which Blood leaves out of its schemas.
- **One response for each status,** listing every problem that has it. `default` is for what nobody promised, such as a 415 or a 500.
- **An open operation says so,** with an empty `security`. A closed one lists the scopes it needs.
- **Text in a path has a pattern.** Blood's router refuses slashes, control characters, and a dot or a space at the end.
- **An operation's second address gets a numbered id,** such as `find_room_2`, because every id must differ.
- **Checked for truth, not only for form.** `./check` makes requests from the document alone and compares each answer with what was promised.

Not in it yet: the licence, and how to get a token.

**Showing it.** `API.documented()` puts the document at `/openapi.json` and our own explorer at `/docs`. `API.documented(.Scalar)` puts Scalar there instead. It's off unless the app asks, because it tells anyone who can reach the server about every operation, closed ones included.

- Scalar's script comes from a public CDN, one exact version with its fingerprint, so a changed file won't run. The page needs the internet.
- People paste tokens into Scalar too, so the browser lets it talk to our server and nobody else. Scalar's chat, which would send the document away, is off.
- Commands from the page work on `localhost`. On a real address, name it in `open_to` like any other site.

## Design: newtypes

Built in the prototype:

```rust
@derive(Copy, akimbo.Newtype, Eq, Show)
struct UserId { raw: u64 }

type Hundred = u8 where self <= 100
@derive(Copy, akimbo.Newtype, Eq, Show)
struct Percent { raw: Hundred }
```

- **The JSON is that of what it holds,** so a `UserId` is a bare number on the wire.
- **Its name goes with it.** Blood's own schemas drop it, so `Newtype` writes it as `title`. OpenAPI and the tools that agents read show it too.
- **In both clients it's a brand,** in arguments, answers and typed errors. The JSON side of an error in the Effect client keeps the plain type, because that's what arrives.
- **A range is checked when a value is read.** `type Hundred = u8 where ...` alone isn't a newtype: it mixes freely with any other `u8`.
- **A name means one thing.** Two newtypes that hold different things under one name, or one named like a problem, stop the build.

Limits: two newtypes with the same name and the same contents share a brand. A newtype directly around another only shows the outer name. A range isn't in the schema, so callers learn of it from the 400.

Akimbo uses them itself for `OperationName`, `Path`, `ProblemType`, `Title`, `Status` and `Pointer`.

## Design: QUERY (RFC 10008)

QUERY is a read with a body: safe, idempotent and cacheable. It suits searches too complex for a URL.

```rust
SearchAccounts.operation().query("/accounts/search")
```

- Marked read-only for agents, like GET
- A missing `Content-Type` gets 400, and anything but JSON gets 415 with `Accept: application/json`. We never guess from the body
- Every answer from an address that takes QUERY says `Accept-Query: application/json`, whichever method was used. A 405 doesn't yet
- Input we can read but not accept gets 400, like everywhere else in Akimbo. The RFC allows 422 but doesn't ask for it, and one rule is easier to learn
- A QUERY with nothing to send, because everything is in the path, stops the build
- A browser asks first before a page on another site may send one, and HTML forms can't send it at all

Already there: `Method.Query` in Blood's `http`, `HttpApiEndpoint.query` in Effect 4.2, and a `query` operation in OpenAPI 3.2.

To check: whether Azure Functions and common proxies pass QUERY through. If not, offer an opt-in POST alias.

## Design: record and replay

`@derive(akimbo.Recordable)` on a capability `X` writes two layers. `X.Recorded` asks the real one and keeps what it said. `X.Replayed` says it again, with nothing behind it. A recording is pasted into a test, and `akimbo.replay` runs the workflow on it.

**Who is in it**

- **Nothing is recorded unless the app provides a recording layer.** Tokens are never in one: they stop at the door.
- **Every text and every newtype is swapped** for a made-up one with the same length, capitals and punctuation, before it's kept. So are map keys, and anything whose shape we don't know. The same value always gets the same swap, and so do a number and its text, because a token says "7" where the domain says 7.
- **A number's swap is a number too,** with as many digits, and written the way Blood writes it. So a 19-digit id still fits its type, and a replay knows a price again whether the caller sent 5, 5.0 or 5e0.
- **Plain numbers, words from a list, and true or false stay,** decided on 29 December 2026: without them a rule such as "over 100" would end differently. Every place where one stayed is listed in the file and in the log. To hide a number, make it a newtype.
- **The API's own scopes stay.** Any other is swapped, because it could name somebody.
- **If we run out of made-up values, nothing is saved.** One letter has only 26 others.
- **What can't be read isn't recorded,** because we couldn't tell what in it is private.

**Does it still tell the same story?**

- **`akimbo.ends_as_recorded()` says so, in the test.** Not while recording: a workflow that asks something the recording doesn't have must be stopped, and a stop would take the whole server with it.
- **Each answer is used once, in its turn,** so asking twice can give two answers.
- **A gap stops the test and names the question.** It never makes up an answer. The test provides the `std.sys.Stdio` that says so, because Blood lets no fetched package choose where its output goes.

**Limits**

- What a capability takes and gives needs JSON. The `accounts` domain has none on purpose, so it isn't recorded.
- A made-up value keeps the length and the punctuation of the real one.
- A rule about a value itself, such as a check digit, a date in a text or a newtype with a narrow range, can end differently afterwards.
- An `f32` in a newtype may come back as another one if it has more than seven digits. Then the replay stops and names the question. An `f64` always comes back.
- A capability may fail with one type, and may not take `mut` or `move`.
- Blood can't read a file into a test without a grant, so recordings are pasted. They hold nothing that needs escaping.

## Design: what breaks callers

`akimbo.promises(API)` writes down what callers rely on. `akimbo.changes(was, API)` compares a later version with it, and gives a typed list.

- **The direction decides.** We may accept more from callers and give them less choice, never the other way round. So a new word in an enum is fine to receive and breaks callers when we send it: our clients refuse an answer they can't read.
- **A new kind of failure breaks,** decided on 28 December 2026. The call failed anyway, but an old client can no longer say why.
- **A break needs a version that says so:** a new major one, or a new minor one before 1.0. It's accepted in code, where a review sees it.
- **We compare with the last release,** not the last commit, so what was never released can still change freely. `./check --release` writes it down, and only after everything else has passed.
- **Agents read a tool's schema before they call it,** so for a tool with no address only its disappearance, or a closed door, breaks anything.
- **Words don't count:** comments and titles aren't written down.
- **Checked against real clients.** `clients/changes.ts` gives old clients the new answers.

It can't see a range from a `where`, which Blood leaves out of its schemas, or a change of meaning. It reports a renamed newtype but doesn't call it a break: old clients still work, though code changes when a new one is generated. A path parameter that only gets another name counts as a break, because the address is written differently.

## Design: the plain client

`akimbo.fetch_client(API)` prints one TypeScript file that needs nothing but `fetch`.

- **A call gives back a value, `Result`, and never throws.** Every way it can fail is in its type.
- **`match` handles them all.** Leave one out, or add one that can't happen, and it doesn't compile. A function at the end takes the rest. It's a dozen lines and no library.
- **`lost` is ours.** No answer came, or one the client doesn't know. It's in lower case like `ok`, because an API may have a failure called `Lost`.
- **All of a request in one object.** Whether a field goes in the path, the query string or the body is our business.
- **Answers are checked.** A type alone would believe anything. The shape comes along as data, and one small function compares.
- **A whole number above 2^53 is refused.** JavaScript has already rounded it, so an id would be somebody else's. The Effect client let these through until 29 December 2026.
- **Names that clash get a `_`,** as in the Effect client. Tags stay as they are.
- **A token goes only to operations that need one.**

About 4.7 KB in a page, or 1.6 KB zipped, for the seven operations of `rooms`. The Effect client is 450 KB, or 150 KB zipped, nearly all of it Effect.

Limits: no retries, no caching and no streaming. Pass a `signal` for a time limit. A value in a path can't be empty, `.` or `..`, and Blood refuses one with a `/`.

## Design: API explorer

Built. `API.documented()` shows ours at `/docs`, and `API.documented(.Scalar)` shows Scalar. The look is a hall in a 90s first-person shooter, but every joke has a job:

- **A door for each operation.** Wood only looks, iron changes something, and a hatch is for agents alone. You ask by shooting the door or with Send, and walk to another by clicking on it.
- **The door shows what happened,** and stays that way. It opens on a 200 and is bricked up on a 404. A refusal leaves holes in it, a wrong request holes beside it, and a 500 blood. If nobody answers, the torches go out. A beam over the answer looks the same, so you see it further down the page too.
- **Two guns, one for each hand.** The left asks over HTTP, the right as an agent. With both, the page says whether they got the same answer. For a command it warns that it happens twice.
- **A padlock means it needs a token.** Click it to put yours in. If your token isn't enough, the padlock stays on.
- **A bar at the bottom,** with the status, the time, the key you hold, and how many of the operation's failures you've seen. The start page counts them for the whole API.
- **Calm mode hides all of it** and says the same in plain words, light or dark as your device is. The animations also stop for anyone whose device asks for less motion, and there's no sound until you ask for it.

And the useful parts:

- **It opens on where everything is:** the addresses, how to get in, how to connect an agent, and what a failure looks like.
- **You find an operation by its name or path, a field or a failure.** `/` starts looking, and `?` shows the other keys.
- **An id goes where it's wanted.** The table knows which operations answer with a `BookingId` and which ask for one. So the page offers to take the one you just got to the next form.
- **A link to an operation keeps what you filled in,** and never your token.
- **It's ordinary HTML,** so find, select, translate and read aloud all work. Without JavaScript it can still be read.
- **It reads the table, not the OpenAPI document,** which has no word for what only agents can ask.
- **A mistake shows at its field,** if the server names one.
- **Code to copy** for `fetch`, Effect, curl and Python, with what you've filled in.
- **A whole number keeps every digit,** even above 2^53, where JavaScript rounds. Neither client can hold one like that, so their code to copy says so.
- **A token stays in the page's memory.** It's never saved or shown, and the browser lets the page talk to our server and nobody else.
- **Nothing comes from outside.** It's 155 KB, and Scalar's script 4.9 MB. Our server doesn't zip what it sends. If a proxy does, it's 67 KB, and Scalar's 1.4 MB. The lettering is Jersey 10, under the Open Font License.

Limits: `./check` tests it in Chromium only. On 31 December 2026 it passed the same tests in Firefox, and in WebKit but for one message: its console complains about a stylesheet for any `<select>` on a page with a policy as strict as ours. It keeps the last eight calls, until you reload. Commands from the page work on `localhost`; on a real address, name it in `open_to`, as with Scalar.

**What ours can't do:** Swagger UI and Scalar sign you in with OAuth. Scalar also has environments, cookies of your own, themes, and code in dozens of languages. With `.Scalar` you get the languages, but it can't sign you in either: our OpenAPI document says that a token is needed, not where to get one.

**The spike, on 29 December 2026 with Blood v0.0.26: `ui.web` isn't ready for reading.** We made the page for `close_room` twice, in Blood UI and in plain HTML written from the table, and measured both in Chromium.

| | Blood UI | Plain HTML |
|---|---|---|
| Download, zipped | 377 KB, one operation | 4 KB, all eight |
| Ready on a slow phone, simulated | 3.1 s | 0.4 s |
| Select text and find in page | no | yes |
| What a screen reader gets | buttons and fields only | everything |
| Long lines | cut off | wrap |
| Swipe to scroll | no | yes |

It can send a request, but only through a hook we added to Blood's own JavaScript. Its browser painter draws each text as one line, so this isn't something a page can work around. Look again when `ui.web` puts its text in the page.

## Open questions

- ~~What if two operations use the same failure name with different fields?~~ The build stops: `Mistake.FailureMeansTwoThings`
- Where do problem type URIs live, and should each one be a real docs page in the explorer?
- ~~Does Scalar render QUERY operations from OpenAPI 3.2?~~ Yes, and it can send them. Tested with 1.89.0
