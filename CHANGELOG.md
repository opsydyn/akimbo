# Changelog

What each version of Akimbo brings, newest first. Each is made for one version of Blood, which still changes quickly. Before 1.0, a new version may change anything, and this page says what.

## 0.1.1, for Blood 0.0.28

A guide for newcomers, a better page at `/docs`, and a newer Blood. Nothing else in the framework has changed, so your callers won't notice.

**It's still a prototype. Not for production:** please read "What to know first" before you build on it.

To try it, follow [the guide](https://github.com/opsydyn/akimbo/blob/v0.1.1/docs/guide.md). **If you have an app on 0.1.0,** change the tag in your `package.blood` to `v0.1.1` and `toolchain` to `0.0.28`, then run `blood pkg update`. [Blood says what else is new in it](https://github.com/anomalyco/blood/releases/tag/v0.0.28).

![Both guns raised in the hall of a video store: HTTP and the agent both got the film](https://raw.githubusercontent.com/opsydyn/akimbo/v0.1.1/docs/pictures/both-barrels.png)

### What's new

- **A guide for newcomers.** In eight short steps you open a video store that rents out old horror films, to people and to agents. Every answer it promises is checked against the code.
- **On the page at `/docs`, each answer hangs under a piece of its own door.** After a 200 light falls out of it, after a 401 it has a padlock, and after a 404 it's bricked up.
- **The page says how long an answer really took.** It used to count drawing the shot as well, so 1 ms looked like 20.
- **Blood 0.0.28.** Akimbo is as fast with it as with 0.0.27, and uses no more memory.
- **The README's commands work when you paste them into a Mac's Terminal.** Two of them didn't.

### What to know first

**Nobody has audited the cryptography, and one bug in an operation can stop the whole server.** [What 0.1.0 said about both, and the rest of its list](https://github.com/opsydyn/akimbo/blob/v0.1.1/CHANGELOG.md#010-for-blood-0027), still holds. Only one of those things has been tried since: a token from a real sign-in service. It's the one GitHub signs for CI runs.

## 0.1.0, for Blood 0.0.27

The first version. Describe an operation once, and it serves people over HTTP and agents over MCP.

**It's a prototype. Not for production:** please read "What to know first" before you build on it.

To try it, follow ["Start an app of your own"](https://github.com/opsydyn/akimbo/blob/v0.1.0/README.md#start-an-app-of-your-own). It takes two files, and Blood is all you need.

### What's in it

- **One table for people and agents.** HTTP with GET, QUERY, POST, PUT, PATCH and DELETE, and MCP 2026-07-28, which also answers older clients. Agents get only what you list for them.
- **Typed failures.** Each operation has its own answer and its own ways to fail, and the compiler checks both. Callers get RFC 9457 problems.
- **Plain words for a wrong request,** with a pointer to each mistake, and nearly always all of them at once.
- **Who may ask is part of the type.** A workflow for customers gets a checked `Customer`, whether a person or an agent asked. Sign-in can be yours, or tokens (JWTs) from a sign-in service. Akimbo fetches that service's keys and keeps them fresh.
- **Clients for TypeScript,** one that needs only `fetch` and one for Effect, and an OpenAPI 3.2 document. All of them come from the same table.
- **A page at `/docs`** to read your API and try it. It's a hall from a 90s shooter: each operation has a door, and you ask by shooting it. Ask as a person, as an agent, or as both at once to see whether they get the same answer. Calm mode hides the game.
- **Workers,** so an operation that waits for a database doesn't hold everyone else up.
- **Tests without a server.** Try an operation as anyone, or turn a real call into a test with the people taken out.
- **A list of what would break your callers,** before you release a change.

### What to know first

- **Nobody has audited the cryptography** that checks tokens and fetches keys. It's Blood's own, and Blood says the same. For anything that matters, let a gateway you trust check tokens.
- **One bug can stop the whole server.** If an operation overflows a number, fails an `assert` or reads past the end of a list, Blood ends the program. Give incoming numbers a range, such as `type Percent = u8 where self <= 100`.
- **Some things have never been tried.** Among them are a token from a real sign-in service, a database on another machine, and Claude calling a tool. Claude Code does connect and list them, and MCP's official client calls them in our tests. [The others](https://github.com/opsydyn/akimbo/blob/v0.1.0/docs/handoff.md#never-tried) are written down too.
- **It's tested on Linux and on a Mac,** not on Windows.
- **Text in a path can't hold a slash,** not even an encoded one. Take such a value from the query string or the body.

The smaller limits are under "Known limits" in [the plan](https://github.com/opsydyn/akimbo/blob/v0.1.0/docs/monorepo-plan.md).
