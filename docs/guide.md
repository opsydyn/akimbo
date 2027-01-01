# Your first API: a video store

A guide for newcomers. In eight short steps you open a small video store that rents out old horror films. People ask it things over HTTP, agents over MCP, and it comes with a page where you can try it all.

![The store's hall, with a sign that says STORE and a door for each operation](pictures/hall.png)

You don't need to know Blood. If you've read some Rust or TypeScript, most of it will look familiar, and the rest is explained on the way.

**What you need:** [Blood](https://github.com/anomalyco/blood#get-started), and Clang, which it builds with. On a Mac, that comes with the Xcode Command Line Tools, and `clang --version` should say 17 or more. On Linux, you need 16 or newer, or 18 with an Arm processor. Step 7 also uses [Node](https://nodejs.org) 22.18 or newer.

Akimbo is a prototype, so don't put anything real in your store yet.

## Before you open

This release of Akimbo is for Blood 0.0.30. Fetch that one, even if yours is newer, and have your terminal use it:

```sh
blood toolchain install 0.0.30
export BLOOD_TOOLCHAIN=0.0.30
```

Let it make you a small program to start from:

```sh
blood new store && cd store
```

Open a second terminal in that folder too, and give it the line with `export` as well. The first one is for the store, and the other is to ask it things.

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

It names Akimbo, and says what each package may touch. [The README](../README.md#start-an-app-of-your-own) says more about it.

## 1. List the films

Put this in `main.blood`, instead of what's there:

```rust
/// A video store for old horror films.
namespace store

/// A film's number in our store.
@derive(Copy, akimbo.Newtype, Eq, Show)
struct FilmId { number: u64 }

@derive(Copy, akimbo.Value, Eq, Show)
enum Status { OnShelf, Rented }

/// A film we rent out.
@derive(akimbo.Value, Eq, Show)
struct Film { id: FilmId, title: str, status: Status }

fn stock() -> Vec<Film> {
    [
        Film { id: FilmId { number: 1 }, title: "Nosferatu", status: .OnShelf },
        Film { id: FilmId { number: 2 }, title: "The Phantom Carriage", status: .OnShelf },
        Film { id: FilmId { number: 3 }, title: "Night of the Living Dead", status: .Rented },
    ]
}

/// List the films we have.
@derive(akimbo.Query)
struct ListFilms {}
impl akimbo.Answers<Vec<Film>, akimbo.Never> for ListFilms {}

@derive(akimbo.Routes)
enum Route {
    ListFilms(ListFilms)
}

layer Store: akimbo.Api {
    fn call(call: akimbo.Call) -> akimbo.Reply fails { akimbo.Refused } {
        match Route.parse(call)? {
            .ListFilms(q) => akimbo.always(q, stock())
        }
    }
}

const API: akimbo.Table = akimbo.table<Route>(akimbo.App { name: "store", version: "0.1.0" }, [
    ListFilms.operation().get("/films"),
], [])

pub fn main() needs { std.Log } fails { std.sys.IoError, http.RouteConflict } {
    provide { std.sys.Host, Store, akimbo.Server(API.documented()) } {
        akimbo.serve_alone(8096)?
    }
}
```

Fetch Akimbo, and open the store:

```sh
blood pkg lock
blood run
```

The first time takes about half a minute. Then the store says nothing, and waits for callers. If it doesn't get that far, now or in a later step, see [When something goes wrong](#when-something-goes-wrong).

Ask it for its films, from the other terminal:

```sh
curl http://127.0.0.1:8096/films
```

```json
[
  {"id":1,"title":"Nosferatu","status":"OnShelf"},
  {"id":2,"title":"The Phantom Carriage","status":"OnShelf"},
  {"id":3,"title":"Night of the Living Dead","status":"Rented"}
]
```

You get that on a single line. It's a whole API already, so what did you just write?

- **`Film` is what callers get,** and `akimbo.Value` lets it travel as JSON. `FilmId` is a number of its own kind. Callers see a plain `1`, but in your code nobody can pass some other number where a film's belongs.
- **`ListFilms` is what they can ask.** It's a query, because it only looks. The `///` line above it isn't only for you: people and agents read it too.
- **`Answers` says what comes back.** Here that's a list of films, and `Never` because nothing can go wrong.
- **`Route` names every operation, and `Store` answers them,** with a line for each.
- **`API` is the table:** what can be asked, and where. The first list is for people over HTTP. The second is for agents, and still empty.
- **`main` provides what the program needs,** and opens the store.
- **`needs { std.Log }` is for a log.** Leave it in. From our next release on, you can give your app one. Until then, this terminal tells you why if something breaks on your side.

You've also seen `fails` and `?`. They're about what can go wrong, and that's step 2.

### Look around

Now open <http://localhost:8096/docs> in a browser. It's a page about your API, made from the same code. There's a door for each operation, so there's only one. Click on it to walk there, and click again to shoot it. The Send button does the same:

![The page after asking for the films: the door stands open on a 200, with the films beside it](pictures/list.png)

It isn't only for show. You can ask for anything your API can do, copy the call as `curl`, TypeScript or Python, and read how each operation can fail. If you'd rather do that in peace, press Calm mode.

## 2. Look one up

Close the store with Ctrl+C, and do that before every change from here on. It only sees your new code when you open it again.

The next operation can fail, because we don't have every film. Add this above `@derive(akimbo.Routes)`, which is where all new code goes:

```rust
/// Look up one film.
@derive(akimbo.Query)
struct FindFilm { id: FilmId }
impl akimbo.Answers<Film, FindFilmFailed> for FindFilm {}

@derive(akimbo.Problems)
enum FindFilmFailed { NoSuchFilm { id: FilmId } }

impl akimbo.Failure for FindFilmFailed.Case {
    fn problem(case: Self) -> akimbo.Problem {
        match case { .NoSuchFilm => .NotFound("We don't have that film") }
    }
}

fn find(q: FindFilm) -> Film fails { FindFilmFailed } {
    match stock().find(|film| film.id == q.id) {
        .Some(film) => film
        .None => fail .NoSuchFilm { id: q.id }
    }
}
```

Three lines join it to the rest: one in `Route`, one in `Store` and one in `API`. They're the ones with a `+`:

```diff
 enum Route {
     ListFilms(ListFilms)
+    FindFilm(FindFilm)
 }

             .ListFilms(q) => akimbo.always(q, stock())
+            .FindFilm(q) => akimbo.answer(q, try find(q))

     ListFilms.operation().get("/films"),
+    FindFilm.operation().get("/films/{id}"),
```

- **`FindFilmFailed` lists every way it can fail,** and `find` names it after `fails`. Blood won't build a function that fails in any other way.
- **`problem` is what callers hear about each:** what kind it is, and your words for it. `.Case` is the failure without its `id`, and `akimbo.Problems` makes that for you.
- **`try` catches the failure,** so `akimbo.answer` can send either the film or the problem. The `?` you saw in `Store` does the opposite, and passes a failure on.
- **Forget the line in `Store`,** and Blood says `` no arm matches `FindFilm` ``. You can't have an operation that nobody answers.

Open the store again with `blood run`, and ask for a film that's there:

```sh
curl http://127.0.0.1:8096/films/1
```

```json
{"id":1,"title":"Nosferatu","status":"OnShelf"}
```

One that isn't:

```sh
curl http://127.0.0.1:8096/films/13
```

```json
{"type":"/problems/no-such-film","title":"We don't have that film","id":13,"status":404}
```

And something that isn't a number. You wrote nothing for that, so this answer is Akimbo's own:

```sh
curl http://127.0.0.1:8096/films/dracula
```

```json
{"type":"/problems/invalid","title":"Invalid request","errors":[{"detail":"must be a whole number, not text","pointer":"#/id"}],"status":400}
```

Now reload the page, and there's a second door. Go there, fill in 13 and press Send. It turns out to be bricked up:

![Film 13 on the page: the door is bricked up, with the problem beside it](pictures/no-such-film.png)

## 3. Give the films a place

So far the films are a list in your code. To rent one out, the store has to remember that it's gone. A `service` says what you need for that, and a `layer` is one way to get it:

```rust
/// Where the films are kept.
shareable service Films {
    fn all() -> Vec<Film>
    fn by_id(id: FilmId) -> Option<Film>
    fn save(film: Film)
}

/// Stands in for a database, and forgets everything when the store closes.
layer Shelves: Films {
    let films: std.sync.Shared<std.sync.Mutex<Vec<Film>>> = std.sync.Shared.new_mutex(stock())
    fn all() -> Vec<Film> { films.with_mutex { mut all => all.clone() } }
    fn by_id(id: FilmId) -> Option<Film> { films.with_mutex { mut all => all.find(|film| film.id == id) } }
    fn save(film: Film) {
        films.with_mutex { mut all =>
            all = all.map(|old| if old.id == film.id { film.clone() } else { old.clone() })
        }
    }
}
```

Now let the rest use it. Lines with a `-` go, and the ones below them take their place:

```diff
-fn find(q: FindFilm) -> Film fails { FindFilmFailed } {
-    match stock().find(|film| film.id == q.id) {
+fn find(q: FindFilm) -> Film needs { Films } fails { FindFilmFailed } {
+    match Films.by_id(q.id) {

-layer Store: akimbo.Api {
+layer Store: akimbo.Api needs { Films } {

-            .ListFilms(q) => akimbo.always(q, stock())
+            .ListFilms(q) => akimbo.always(q, Films.all())

-    provide { std.sys.Host, Store, akimbo.Server(API.documented()) } {
+    provide { std.sys.Host, Shelves, Store, akimbo.Server(API.documented()) } {
```

- **`needs { Films }` is part of the signature,** so you can see what a function uses without reading it.
- **`main` chooses the layer,** which is `Shelves` for now. Once you have a database, write a layer for it and change that one word. The rest won't notice.
- **`shareable` is for when several callers ask at once.** They'd all use the same list, so it needs a lock, and that's `Shared` and `Mutex`. `with_mutex` hands you the list itself: what `save` puts in `all` is what's kept.

Open the store again, and ask what you asked before. The answers are the same, and that's the point: callers can't tell.

## 4. Rent one out

Something that changes the store is a command. This one can fail in two ways:

```rust
/// Rent a film for the night.
@derive(akimbo.Command)
struct RentFilm { id: FilmId }
impl akimbo.Answers<Film, RentFilmFailed> for RentFilm {}

@derive(akimbo.Problems)
enum RentFilmFailed { NoSuchFilm { id: FilmId }, AlreadyRented { id: FilmId } }

impl akimbo.Failure for RentFilmFailed.Case {
    fn problem(case: Self) -> akimbo.Problem {
        match case {
            .NoSuchFilm => .NotFound("We don't have that film")
            .AlreadyRented => .Conflict("Somebody else has it tonight")
        }
    }
}

fn rent(c: RentFilm) -> Film needs { Films } fails { RentFilmFailed } {
    let .Some(film) = Films.by_id(c.id) else { fail .NoSuchFilm { id: c.id } }
    match film.status {
        .Rented => fail .AlreadyRented { id: c.id }
        .OnShelf => {
            let rented = Film { status: .Rented, ..film }
            Films.save(rented)
            rented
        }
    }
}
```

And the same three lines again:

```diff
     FindFilm(FindFilm)
+    RentFilm(RentFilm)
 }

             .FindFilm(q) => akimbo.answer(q, try find(q))
+            .RentFilm(c) => akimbo.answer(c, try rent(c))

     FindFilm.operation().get("/films/{id}"),
+    RentFilm.operation().post("/films/{id}/rent"),
```

- **`rent` is the rule of the house,** and reads like one: no such film, already rented, or it's yours.
- **`Film { status: .Rented, ..film }`** is the same film with another status.
- **It gets `post`,** because it changes something. On the page it's behind an iron door.

Open the store again, and rent Nosferatu:

```sh
curl -X POST http://127.0.0.1:8096/films/1/rent
```

```json
{"id":1,"title":"Nosferatu","status":"Rented"}
```

Then try to rent it again:

```sh
curl -X POST http://127.0.0.1:8096/films/1/rent
```

```json
{"type":"/problems/already-rented","title":"Somebody else has it tonight","id":1,"status":409}
```

## 5. Members only

Anyone can rent a film now, and you wouldn't know who. So let's hand out membership cards:

```rust
/// Somebody with a card of our store.
@derive(Eq, Show)
struct Member { name: str }

impl akimbo.Caller for Member {
    fn from_claims(claims: akimbo.Claims) -> Option<Self> { .Some(Member { name: claims.subject.clone() }) }
}

/// Stands in for a sign-in service. It knows only one card, and that's Ada's.
layer Cards: akimbo.SignIn {
    fn claims(token: akimbo.Token) -> Option<akimbo.Claims> {
        match token.lent() {
            "ada" => .Some(akimbo.Claims { subject: "Ada", scopes: [] })
            _ => .None
        }
    }
    // Where callers can get a token by themselves. We have no such place.
    fn home() -> Option<akimbo.Home> { .None }
}
```

And ask for one when somebody rents a film:

```diff
-    RentFilm(RentFilm)
+    RentFilm(akimbo.By<Member, RentFilm>)

-fn rent(c: RentFilm) -> Film needs { Films } fails { RentFilmFailed } {
+fn rent(_who: Member, c: RentFilm) -> Film needs { Films } fails { RentFilmFailed } {

-            .RentFilm(c) => akimbo.answer(c, try rent(c))
+            .RentFilm(c) => akimbo.answer(c, try rent(c.who, c.asks))

-    provide { std.sys.Host, Shelves, Store, akimbo.Server(API.documented()) } {
+    provide { std.sys.Host, Shelves, Store, Cards, akimbo.Guarded(API.documented()) } {
```

- **`By<Member, RentFilm>` says who may ask.** The other two operations stay open to everyone.
- **A caller shows a token,** `Cards` says whose it is, and `from_claims` makes that a `Member`. For somebody you know who isn't one, it could say `.None`.
- **`rent` wants a `Member`,** even if it doesn't use it yet, which is what the `_` says. So nobody can call it and forget about the card.

Open the store again. Without a card you don't get a film:

```sh
curl -X POST http://127.0.0.1:8096/films/1/rent
```

```json
{"type":"/problems/not-signed-in","title":"Sign in first","status":401}
```

With Ada's you do:

```sh
curl -X POST -H 'Authorization: Bearer ada' http://127.0.0.1:8096/films/1/rent
```

```json
{"id":1,"title":"Nosferatu","status":"Rented"}
```

Reload the page too. The door to rent a film has a padlock now, and wants a token:

![The door to rent a film: it's locked, and the answer says to sign in first](pictures/members-only.png)

Put in `ada`, ask for film 2, and it opens.

## 6. Let agents in

Agents get nothing unless you say so. This is where you do, in the table's second list:

```diff
-], [])
+], [ListFilms.operation().tool(), FindFilm.operation().tool(), RentFilm.operation().tool()])
```

That's all. Open the store again, and the same operations, with the same rules and the same failures, are tools at `/mcp`. The page shows how to connect an agent. For Claude Code it's this, in the other terminal:

```sh
claude mcp add --transport http store http://127.0.0.1:8096/mcp --header 'Authorization: Bearer ada'
```

Then start `claude` in the same folder. Ask it which films there are, and to rent you one.

You can also be the agent yourself. The page has two guns: the left one asks over HTTP, and the right one as an agent. Click Agent at the bottom to raise that one too, and the page says whether both got the same answer:

![Both guns raised: HTTP and the agent both got the film, and the page says that they agree](pictures/both-barrels.png)

## 7. Call it from TypeScript

Akimbo can write a client for your API. This one needs nothing but `fetch`, and [the one for Effect](#with-effect) comes after it. Let the store print it when you ask:

```diff
     provide { std.sys.Host, Shelves, Store, Cards, akimbo.Guarded(API.documented()) } {
+        if std.sys.Env.var("PRINT_FETCH") is .Some(_) { return std.sys.Stdio.write_out(akimbo.fetch_client(API))? }
         akimbo.serve_alone(8096)?
```

This doesn't open the store. It writes the client to a file, and ends:

```sh
PRINT_FETCH=1 blood run > store.ts
```

Use it in another new file, `rent.ts`:

```ts
import { connect, FilmId, match } from "./store.ts"

const store = connect({ baseUrl: "http://127.0.0.1:8096", token: () => "ada" })

const said = match(await store.rent_film({ id: FilmId(2) }), {
  ok: ({ title }) => `Enjoy ${title}!`,
  NoSuchFilm: ({ id }) => `There's no film ${id}`,
  AlreadyRented: () => "Somebody else has it tonight",
  NotSignedIn: () => "Show your card first",
  NotAllowed: () => "That card isn't one of ours",
  Invalid: ({ errors }) => `${errors.length} things to fix`,
  lost: ({ why }) => why
})

console.log(said)
```

Open the store again, so that film 2 is back on its shelf. Then run that in the other terminal:

```sh
node rent.ts
```

```text
Enjoy The Phantom Carriage!
```

Every way it can fail is in the type. Take out the line with `AlreadyRented`, and an editor that knows TypeScript says it's missing. `lost` is for when no answer comes, or one that this client doesn't know.

**When your API changes, print the client again.** It doesn't follow by itself. TypeScript then shows you what no longer fits.

### With Effect

There's a client for [Effect](https://effect.website) 4.2 as well. If that's all you want, skip the one above. Let the store print this one:

```diff
     provide { std.sys.Host, Shelves, Store, Cards, akimbo.Guarded(API.documented()) } {
+        if std.sys.Env.var("PRINT_EFFECT") is .Some(_) { return std.sys.Stdio.write_out(akimbo.effect_client(API))? }
```

It needs the `effect` package, so give it a project of its own, beside the store's folder:

```sh
npm install --prefix ../caller effect@4.2.2
npm pkg set --prefix ../caller type=module
PRINT_EFFECT=1 blood run > ../caller/store.ts
```

The last command doesn't open the store. It writes the client to a file, and ends. Do that again whenever your API changes.

Don't put this project inside the store's folder. Blood refuses to build a folder with links in it, and some package managers fill `node_modules` with them.

The file describes your API as an Effect `HttpApi`, with all operations in one group, `api`. Each is a function, and each failure an error with a tag of its own. `transformClient` shows Ada's card with every request. Put this in a new file, `../caller/rent.ts`:

```ts
import { Effect } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { Api, FilmId } from "./store.ts"

const rent = Effect.gen(function* () {
  const { api } = yield* HttpApiClient.make(Api, {
    baseUrl: "http://127.0.0.1:8096",
    transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken("ada"))
  })
  const { title } = yield* api.rent_film({ params: { id: FilmId.make(2) } })
  return `Enjoy ${title}!`
}).pipe(
  Effect.catchTags({
    NoSuchFilm: ({ id }) => Effect.succeed(`There's no film ${id}`),
    AlreadyRented: () => Effect.succeed("Somebody else has it tonight")
  }),
  Effect.provide(FetchHttpClient.layer)
)

console.log(await Effect.runPromise(rent))
```

Open the store again, so that film 2 is back on its shelf. Then run that in the other terminal:

```sh
node ../caller/rent.ts
```

```text
Enjoy The Phantom Carriage!
```

The type of `rent` holds what can still go wrong: `NotSignedIn`, `NotAllowed` and `Invalid`, because nothing catches those yet, and two that Effect adds. `HttpClientError` is for when no answer comes, or a failure that this client doesn't know. `SchemaError` is for an answer that looks different from what it expects.

## 8. Try it as anyone

You can try your rules without a server or a token. `akimbo.probe` asks as anyone you like: `signed_in("Ada")` has Ada's card, and `.Silent` has none. Put this in a new file, `main_tests.blood`:

```rust
namespace store

const NOSFERATU: FilmId = FilmId { number: 1 }

test "a film goes out once" {
    provide { Shelves, Store } {
        assert akimbo.probe(RentFilm { id: NOSFERATU }, akimbo.signed_in("Ada")) is .Answered(film) && film.status == .Rented
        assert akimbo.probe(RentFilm { id: NOSFERATU }, akimbo.signed_in("Grace")) is .Failed(.AlreadyRented { .. })
    }
}

test "anyone can look, but only members can rent" {
    provide { Shelves, Store } {
        assert akimbo.probe(FindFilm { id: NOSFERATU }, .Silent) is .Answered(_)
        assert akimbo.probe(RentFilm { id: NOSFERATU }, .Silent) is .Refused(.NotSignedIn)
    }
}
```

```sh
blood test
```

It ends with a line that counts your tests. Both should have passed:

```text
passed=2 failed=0 skipped=0 refused=0
```

## Where to go from here

You have an API for people and agents, with a page, a client and tests. [`examples/store`](../examples/store) has all the code together, if you want to compare.

**Something to try yourself:** let members bring a film back. It's another command, and a good reason to use that `_who`: only the one who rented it should be able to. [`examples/orders`](../examples/orders/main.blood) does something like it.

And when you need it, the README has:

| To | Read |
|---|---|
| Use a real sign-in service | [Who may ask](../README.md#who-may-ask) |
| Keep things in a database, without anyone waiting | [Operations that wait](../README.md#operations-that-wait) |
| Keep or search what went wrong on your side | [When something breaks](../README.md#when-something-breaks) |
| Let a web page use your API | [Web pages](../README.md#web-pages) |
| See what would break your callers | [Change it safely](../README.md#change-it-safely) |
| Turn a request that failed into a test | [Turn a failed request into a test](../README.md#turn-a-failed-request-into-a-test) |

## When something goes wrong

- **`older than the minimum allowed checkout pin`:** this terminal doesn't know which Blood to use yet. Give it the line with `export` from [the beginning](#before-you-open).
- **`` no arm matches `RentFilm` ``:** `Route` has an operation that `Store` doesn't answer yet.
- **`` layer `store.Store` needs `store.Films` ``:** nothing provides it. Add its layer to the others in `main`.
- **`assertion_failed (store:store.API)`:** the table doesn't fit your types. For example, a path says `{number}` where the field is called `id`, or an operation is in `Route` but in neither list. Blood can't say what's wrong, but a test can. Put this in a new file, `table_tests.blood`, with your own two lists in it, and run `blood test`:

  ```rust
  namespace store

  test "what's wrong with the table" {
      dbg(akimbo.mistakes(akimbo.draft<Route>(akimbo.App { name: "store", version: "0.1.0" }, [
          FindFilm.operation().get("/films/{number}"),
      ], [])))
      assert false
  }
  ```

  This test always fails, because that's how you get to see what it found. Delete it when your table is right.

- **`Address already in use`:** there's probably another store still open in some terminal.
- **`Unknown file extension ".ts"`:** your Node is older than 22.18.
- **`is a symbolic link, and a load reads only a package's own regular files`:** something in the store's folder is a link, probably in `node_modules`. Move that project out of it.
