# Akimbo performance

Updated 31 December 2026. Measured on the `accounts` example in a 2-core cloud machine (Xeon 2.3 GHz, Linux 6.18): server on one core, `wrk` on the other, 64 connections, no database. Good for comparing changes, not for quoting. `accounts` has had workers since then, so measure `small` to compare with these.

## Where the time goes

CPU time per `GET /accounts/1`:

| | Requests/s, one core | Our code | Linux kernel |
|---|---|---|---|
| Akimbo, first prototype | 179,000 | 2.9 µs | 2.7 µs |
| **Akimbo, table built at compile time** | **267,000** | **0.95 µs** | 2.7 µs |
| Hand-written, no JSON between URL and route | 291,000 | 0.83 µs | 2.6 µs |
| Bare Blood `http`, no domain | 284,000 | 0.67 µs | 2.8 µs |
| Elysia 1.4.34 on Bun 1.5 | 68,000 | 7.2 µs | 7.4 µs |
| Hono 5.0.6 on Node 22 | 44,000 | 12.3 µs | 10.5 µs |

Elysia checks the id and the response, Hono checks nothing, and neither was tuned. Elysia 2 moves more work to build time and was not tested.

CPU time per MCP call of `find_account`, same setup:

| | Calls/s, one core | Our code | Linux kernel |
|---|---|---|---|
| First prototype | 113,000 | 5.8 µs | 3.0 µs |
| No session | 206,000 | 2.1 µs | 2.7 µs |
| **Read in one pass (measured later, see below)** | **232,000** | **1.9 µs** | 2.4 µs |

## Done: the table is a constant

Every request used to rebuild all bindings and their JSON Schemas: 1.25 µs and 80 allocations. Blood can run that at compile time:

```rust
const API: akimbo.Table = akimbo.table<Route>(app, [...])

provide { ..., akimbo.Server(API) } { akimbo.serve_alone(8096)? }
```

`akimbo.table` also checks itself, so a path naming a field that doesn't exist stops the build. Blood doesn't print why, so use `akimbo.mistakes(akimbo.draft(...))` to see.

## Done: Blood's own patterns

Measured in memory, without the network, because allocation counts are exact and times are steadier there. Rechecked with 14 rounds in turns:

| Whole request | Time before | Time now | Allocations before | Allocations now |
|---|---|---|---|---|
| `GET`, found | 485 ns | 362 ns | 3 | 2 |
| `GET`, not found | 812 ns | 372 ns | 14 | 2 |
| `POST`, accepted | 390 ns | 334 ns | 8 | 5 |
| `POST`, two wrong fields | 697 ns | 456 ns | 13 | 4 |
| MCP call | 1,700 ns | 1,060 ns | 3 | 3 |

On the real server, one core: not found went from about 219,000 to 286,000 a second, and MCP calls from about 196,000 to 232,000. A found `GET` gained too little to tell from noise, because the kernel dominates it.

In a `GET`, one allocation is the response body, which `http` needs, and the other is the example's stand-in database.

What helped:

- **Prepare at compile time, not only describe.** Each binding carries its URL fields ready to fill (`Slot`), and each known problem carries its opening text. Nothing looks at a JSON Schema while serving.
- **Splice, don't reparse.** A failure's fields are cut out of the JSON we just wrote and put after the prepared opening.
- **Borrow the request.** `Call` holds a `view str` and a `[u8]` slice, so the body and the name aren't copied.
- **Read JSON once with `std.json.Pull`.** It validates and reads in one strict pass. `std.json.Cursor` was convenient but took about 870 ns where `Pull` takes about 330.
- **`std.Flags<Key>` for "seen once".** A typed set in one word. `insert` says whether the key was new.
- **Trim once, and don't split.** Find the `@` instead of making a list of parts, and move the trimmed text into the value.
- **`move` when joining.** `akimbo.both` moves the second list of errors into the first instead of cloning both.

Looked at and left out:

- **`std.mem.Arena`** only holds slices made with `std.slice.new`. It doesn't catch ordinary allocations, so it isn't a per-request heap.
- **Zero-copy decoding** isn't possible with derived JSON: Blood's decoder always returns owned values. Text up to 23 bytes needs no allocation anyway.
- **`std.SoA` and hand-written SIMD** suit large arrays. Blood's JSON code already uses SIMD.

## Done: plain MCP calls skip the session

`plain_call.blood` recognises the one message agents nearly always send, checks it and writes the answer straight out. The official TypeScript client sends exactly that shape.

- **Strict on purpose.** Every key must be known and appear once, and each header must match and come once. Anything else goes to Blood's `mcp`.
- **A private operation still can't be called.** The fast path only looks through the list of tools.
- **Any answer goes to agents as text and as data,** since Blood v0.0.27. An older client, which can only read objects as data, takes the longer path and gets a list or a bare value as text alone.

Listing tools still opens a session, at about 7.4 µs. Clients do that rarely, so it can wait.

## Done: Blood v0.0.24

The same Akimbo code, old and new Blood in turns, medians:

| | Pinned commit `38118afb5` | v0.0.24 |
|---|---|---|
| `GET`, in memory | 358 ns | 359 ns |
| Not found, in memory | 363 ns | 365 ns |
| MCP call, in memory | 1,053 ns | 1,029 ns |
| `GET`, real server | 281,000 a second | 282,000 a second |
| MCP call, real server | 230,000 a second | 232,000 a second |

Requests are no faster: the differences are within the noise. Checking the code went from about 3 minutes to 10 seconds, because Akimbo no longer builds inside Blood's source tree.

## Checked: Blood v0.0.25

No code changes, and no difference in speed: old and new in turns, five rounds, all within 1%.

## Done: Blood v0.0.26

No code changes. Old and new in turns on 29 December 2026, on a noisy machine that was slower than the day before, so compare the columns and not the days.

| | v0.0.25 | v0.0.26 |
|---|---|---|
| `GET`, in memory, median of 8 | 417 ns | 400 ns |
| Not found, in memory | 466 ns | 449 ns |
| MCP call, in memory | 1,353 ns | 1,213 ns |
| `GET`, real server, median of 5 | 192,000 a second | 189,000 a second |
| MCP call, real server | 174,000 a second | 172,000 a second |
| Most memory used by the server | 3.7 MB | 3.5 MB |
| `blood check .`, from nothing | 19 s | 11 s |

On a real server nothing changed: rounds of the same version differ by 10% or more. In memory it may be a few per cent faster. Checking from nothing takes a little over half the time.

**Looked at and left out: OpenSSL.** This release adds OpenSSL backends for TLS and cryptography. Blood's HTTP client can take another TLS backend, but we found nothing ready-made that connects this one, so we'd have to write it. The second has no RS256 or ES256. Both run C code in our process, need a new grant, and call their own bindings unaudited. Since v0.0.27 the first one is connected, see below.

## Checked: Blood v0.0.27

Nothing got slower or faster: every difference is within the noise. `main` on the old version and the upgrade on the new one, in turns on 30 December 2026. This was a busy Mac, so don't compare it with the other tables.

| | v0.0.26 | v0.0.27 |
|---|---|---|
| `GET`, in memory, median of 5 | 248 ns | 245 ns |
| Not found, in memory | 252 ns | 257 ns |
| MCP call, in memory | 921 ns | 906 ns |
| `GET`, real server, our CPU time, median of 6 | 0.94 µs | 0.91 µs |
| MCP call, real server, our CPU time | 1.67 µs | 1.56 µs |
| Most memory used by the server | 4.3 MB | 4.3 MB |
| `blood check .`, from nothing, median of 3 | 3.4 s | 3.2 s |

What we use from it:

- **TLS that the app chooses.** Only an app that calls a sign-in service has to, see `monorepo-plan.md`.
- **Any JSON as data for agents,** where Blood's `mcp` used to take objects only.
- **`mcp.client` and `mcp.oauth`, in tests.** They ask `rooms` in memory, as a new client and as an older one, so agents are tested without npm too. `mcp.oauth` also showed that we missed one of the places where a service may keep its settings.

Looked at and left out:

- **OpenSSL.** `tls.openssl` now fits Blood's HTTP client, so an app on Linux can choose it. It runs C code in the app's process and needs permission for that. Not tried. In v0.0.28 it became `tls.awslc`, see below.
- **`crypto.Crypto` for checking tokens.** It has no RS256 or ES256 yet.
- **`mcp.http` as our server.** It keeps a session for every older client, which several servers would have to share. Ours keeps none, and answers a plain call without Blood's `mcp`.
- **The other MCP packages.** `mcp.testing` needs a session to talk to, `mcp.process` starts servers as programs, and `mcp.skills`, `mcp.events` and `mcp.tasks` are for things we don't offer.

## Checked: Blood v0.0.28

No code changes, and nothing got slower or faster. Old and new in turns on 31 December 2026, on the same busy Mac as the table above. The real server was `small`, because `accounts` has workers now.

| | v0.0.27 | v0.0.28 |
|---|---|---|
| `GET`, in memory, median of 9 | 255 ns | 257 ns |
| Not found, in memory, median of 3 | 254 ns | 254 ns |
| MCP call, in memory, median of 3 | 862 ns | 849 ns |
| `GET`, real server, our CPU time, median of 6 | 0.67 µs | 0.67 µs |
| MCP call, real server, our CPU time | 1.13 µs | 1.15 µs |
| Most memory used by the server | 2.6 MB | 2.6 MB |
| `blood check .`, from nothing, median of 3 | 4.6 s | 4.4 s |

Looked at and left out:

- **AWS-LC.** `tls.awslc` replaces `tls.openssl`. An app can choose it on Linux, macOS and Windows, with nothing to install first. It runs C code in the app's process and needs permission for that. Tried since, see "The price of choosing your cryptography".
- **`crypto.Crypto` for checking tokens.** It can now run on AWS-LC, but still has no RS256 or ES256.

## Checked: Blood v0.0.30

One line had to change, in `jwt.blood`. In memory we got a little faster, though not by more than the noise. Old and new in turns on 1 January 2027, on the same busy Mac as the two tables above. The new side also has that day's seals and checks, which cost nothing while serving.

| | v0.0.28 | v0.0.30 |
|---|---|---|
| `GET`, in memory, median of 5 | 260 ns | 236 ns |
| Not found, in memory | 278 ns | 267 ns |
| MCP call, in memory | 880 ns | 840 ns |
| `GET`, real server, our CPU time, median of 4 | 0.66 µs | 0.81 µs |
| MCP call, real server, our CPU time, median of 6 | 1.20 µs | 1.27 µs |
| Most memory used by the server | 2.5 MB | 2.3 MB |
| `blood check .`, from nothing, median of 3 | 4.3 s | 3.7 s |

**Blood's own server takes 0.12 µs more for a request, on a Mac.** Our code from before, on the new Blood, costs the same. Since this version the server owns each connection's descriptor, and probably looks it up for every read and write. With the kernel's share a request takes about 5 µs, so nobody will notice. Linux has a server of its own in Blood, which we haven't compared.

What we use from it:

- **`@sealed`,** for who is asking, what an operation does, and an account. See `monorepo-plan.md`.
- **`audience: .RequireNonEmpty`,** which replaces `require_aud: true` for tokens and means the same.

Looked at and left for later: `std.Log`, and RS256 and ES256 in `crypto.Crypto`. Both came the same day. See "When something breaks" in the README, and "The price of choosing your cryptography" here.

## The price of being right

After the review of 27 December 2026, a `GET` decodes and checks its path, and MCP answers check whether they hold an object. In memory, old and new in turns, five rounds, fastest times: `GET` 327 to 353 ns, not found 342 to 354 ns, MCP call 1,023 to 1,050 ns. Allocations didn't change.

## Done: shapes worked out at build time

Whether an answer is an object, and where a call's URL fields go, no longer needs a look at JSON Schema while serving. In memory, old and new in turns, five rounds, medians on 28 December 2026:

| Whole request | Before | Now |
|---|---|---|
| `GET`, found | 352 ns | 324 ns |
| `GET`, not found | 353 ns | 347 ns |
| MCP call | 1,055 ns | 963 ns |

An MCP call also makes one allocation fewer.

## The price of checking the body's type

On 28 December 2026, bodies had to say they are JSON, and plain MCP calls began to name the app. In memory, old and new in turns, five rounds, medians: `GET` 326 to 340 ns, not found 346 to 361 ns, MCP call 969 to 1,035 ns. Allocations didn't change. A `GET` has no body to check, so its cost is probably how the code is now laid out. It's about 0.4% of a whole request.

## The price of knowing who may ask

On 28 December 2026, every call began to carry who asked for it. For operations open to anyone, in memory, old and new in turns, four rounds on a noisy machine, fastest times: `GET` 341 to 348 ns, not found 363 to 368 ns, MCP call 1,037 to 1,092 ns. Allocations didn't change. A token is only looked up when an operation needs a known caller, and that costs whatever the app's `SignIn` costs.

## The price of choosing your cryptography

Since 1 January 2027, tokens are checked by the cryptography that the app provides. Blood's own costs what it did before. AWS-LC is a little faster with RS256 and ES256, which most services sign with, and slower with EdDSA.

One good token, in turns on a Mac with Apple's chip, the fastest of 60 rounds:

| Signed with | Before | `akimbo.Unaudited` | AWS-LC |
|---|---|---|---|
| RS256 | 11.0 µs | 11.3 µs | 9.8 µs |
| RS256, a key of 4096 bits | 41.1 µs | 41.9 µs | 32.3 µs |
| ES256 | 32.7 µs | 32.5 µs | 27.1 µs |
| EdDSA | 17.4 µs | 17.4 µs | 24.9 µs |

A whole request over a real connection, our CPU time, the lowest of 3. One server without workers, whose only operation says who is asking:

| | Before | `akimbo.Unaudited` | AWS-LC |
|---|---|---|---|
| No token | 5.8 µs | 5.8 µs | 5.8 µs |
| RS256 | 16.7 µs | 15.8 µs | 15.8 µs |
| ES256 | 37.5 µs | 38.3 µs | 32.5 µs |
| EdDSA | 23.3 µs | 23.3 µs | 30.0 µs |
| Most memory used by the server | 3.2 MB | 3.3 MB | 4.0 MB |
| Size of the app | 2.8 MB | 2.8 MB | 4.4 MB |

Less than 1 µs between two of them is noise. With 4 workers the differences are the same.

## The price of minding web pages

Every request is now asked which page it comes from, even when no site is allowed. In memory, old and new in turns, five rounds, medians on 28 December 2026: `GET` 343 to 361 ns, not found 364 to 382 ns, MCP call 1,091 to 1,147 ns. Allocations didn't change. An app that has called `open_to` adds a few headers to each answer, which we haven't measured.

## The price of looking for a second header

Since 30 December 2026, each of MCP's three headers is looked for twice, so that a message can't carry two. On a real server, old and new in turns, nine rounds, medians of our own CPU time: a plain call 1.35 to 1.39 µs, the longer path 5.93 to 6.02 µs. Allocations didn't change. Reading all the headers in one pass of our own would cost next to nothing, but that's one more reader to keep right.

## The price of saying what's wrong

Since 31 December 2026, a request we can't read is gone through a second time, to find every mistake in it. Good ones cost what they did. In memory, old and new in turns, three rounds on a busy machine, fastest times:

| Whole request we refuse | Before | Now |
|---|---|---|
| `GET` with a bad id | 0.3 µs | 0.9 µs |
| `POST` with two mistakes | 0.3 µs | 3 µs |
| `POST` of 60 KB with a mistake at its end | 21 µs | 180 µs |

Blood takes bodies of up to 1 MB, unless the app says otherwise. The worst one of that size that we could think of took 13 ms to refuse, and the slowest good one took 4 ms to read.

## Several servers, one storage

Measured on 29 December 2026, on a disk slowed down to 5 ms a save, while four people kept signing up. 16 connections asked for an account. `accounts` has one server with workers now, see "An operation that waits".

| | Reads/s | Median | Slowest 1% | Saves/s |
|---|---|---|---|---|
| One server, one lock (before) | 1,400 | 12 ms | 33 ms | 168 |
| Two servers, two locks | 2,500 | 9 ms | 45 ms | 173 |
| Four servers, two locks | 55,000 to 67,000 | under 0.1 ms | 30 to 35 ms | 176 to 181 |
| Eight servers, two locks | 87,000 | under 0.1 ms | 22 ms | 186 |

- **A save still holds up its own server.** Reads that land there wait for it, hence the slowest 1%. The more servers, the fewer land there.
- **Saves don't get faster.** They go one at a time, each waiting for the disk.
- **More servers than cores cost something:** two on one core answered about 112,000 a second, where one answered 149,000.
- **The shared lock is cheap.** Reading an account takes 54 ns alone, and 357 ns when two threads do nothing else.
- **We can't show the gain from more cores.** This machine has two, and the load generator needs one. Do it on a bigger one.

## Several servers, one set of keys

Measured on 29 December 2026. Each request carried a signed token, over 32 connections. Two rounds, on two cores, one of them shared with the load generator.

| | ES256, requests/s | RS256, requests/s |
|---|---|---|
| One server | 9,600 to 10,000 | 21,500 to 21,900 |
| Four servers, signature checked while holding the lock | 8,000 to 8,400 | 15,400 to 16,300 |
| Four servers, signature checked after letting go | 17,600 to 18,600 | 33,600 to 37,300 |

Checking a signature is by far the slowest part of such a request. Done under the shared lock, four servers were slower than one. So each request now copies the keys, lets go, and then checks.

The other numbers on this page are for one server without workers, unless they say so.

## An operation that waits

Measured on 31 December 2026 on a Mac with 12 cores: the smallest app, with a lookup that waits 5 ms as a database might make it. Rounds in turns, medians of two or three.

| | Alone | 8 workers | 32 workers |
|---|---|---|---|
| Slow lookups a second, 16 callers | 170 | 1,370 | 2,590 |
| Slow lookups a second, 64 callers | 170 | 1,360 | 5,500 |
| A quick lookup, while 16 wait | 180 ms | 7 ms | 0.03 ms |
| A quick lookup, while 64 wait | 390 ms | 42 ms | 6 ms |
| A quick lookup, nobody else there | 0.02 ms | 0.03 ms | 0.03 ms |
| Quick lookups a second, 16 callers | 197,000 | 107,000 | 109,000 |
| CPU for a quick lookup, ours and the kernel's | 6 µs | 18 µs | 19 µs |
| Memory after all this | 3 MB | 4 MB | 7 MB |

- **Alone, one waits and everybody waits.** Blood's server then runs one operation at a time, so more callers only make the queue longer. A wait of 5 ms takes about 6 on this Mac.
- **With workers, as many can wait as there are workers.** A quick lookup notices nothing until all of them are busy. Then it queues for the next one to be free.
- **Agents' calls behave the same.** The differences are within the noise.
- **Handing a request over and back costs about 12 µs.** That's nothing beside a wait of 5 ms and a lot beside a quick lookup, so an app with only quick ones should stay with `serve_alone`. The other numbers on this page are for that.

`accounts` waits for the disk at every sign-up. Before, it had 12 servers, and a Mac sends every caller to the same one. Three rounds, while four people kept signing up:

| | 12 servers | One server, 32 workers |
|---|---|---|
| A lookup, median | 14 ms | 0.02 ms |
| A lookup, slowest 1% | 27 ms | 0.06 ms |
| Sign-ups a second | 230 | 270 |

If 40 sign up at once, that's more than there are workers. They all wait for the disk then, and a lookup takes 35 ms. With 12 servers it took 313. Saves go one at a time either way, about 260 a second.

**When there's no room.** 1,500 callers asked at the same moment for something that takes 20 ms, with 8 workers. 1,008 got their answer, the last one after 2.9 s. The other 492 heard within 26 ms that too many were waiting. But when 5,000 asked for something quick at once, all of them got their answer, within 40 ms.

None of this has been measured on Linux, or on a machine with few cores.

## A real database

Measured on 31 December 2026 on the same Mac: `accounts` with 32 workers, its accounts in a file or in an SQLite database. Rounds in turns, medians of six, and of two for a million accounts.

| | File | Database |
|---|---|---|
| A lookup, nobody else there | 0.03 ms | 0.04 ms |
| CPU for a lookup, ours and the kernel's | 18 µs | 23 µs |
| Lookups a second, 16 callers | 102,000 | 104,000 |
| A lookup while four sign up, slowest 1% | 0.07 ms | 0.14 ms |
| Sign-ups a second, four people | 260 | 260 |
| Sign-ups a second, 40 people | 260 | 230 |
| The longest of those sign-ups | 2,900 ms | 290 ms |
| A million accounts: a lookup | 0.03 ms | 0.04 ms |
| A million accounts: a sign-up, nobody else there | 4 ms | 5 ms |
| A million accounts: memory | 319 MB | 74 MB |

- **The database costs a lookup about 5 µs of CPU.** The disk decides how fast saving goes, so there the two are much the same.
- **It gives everyone a turn.** Blood's locks and queues let in whoever comes at the right moment. So with the file, one of the 40 waited for as long as the rush lasted. With the database that was worse at first: whoever hadn't had a turn after five seconds got a 500. Now people sign up in the order they came, and that costs nothing we could measure.
- **Try a question on a big table.** Our first way to find the last id was `max(id)`, and for that `bsqlite` reads every row. With a million accounts a sign-up took 30 ms. With a few hundred, nothing showed.
- **Its log stays small.** We tidy it after every 500 accounts, when it's about 4 MB. If somebody is reading at that very moment, it has to wait for the next time. The most we saw was 9 MB, also with 21,000 lookups a second beside the sign-ups.

## A large API

Measured on 30 December 2026 on the same Mac: an API of eight operations and one of 300, each of them a tool too. CPU time for a request, ours and the kernel's together, medians of four rounds in turns.

| | 8 operations | 300 operations |
|---|---|---|
| `GET`, the last in the table | 6.3 µs | 6.3 µs |
| MCP call, the last tool | 6.2 µs | 7.6 µs |
| Building it from nothing, once | 3 s | 6 s |
| Memory for building it | 1.3 GB | 2.2 GB |

Only an agent's call notices, by about a microsecond, because the tools are looked through one by one.

## Next, by what it buys

1. **Fewer kernel calls.** The kernel is about 70% of a request. Blood's server waits with `io_uring` but then reads each request with its own call. Receiving into shared buffers would remove that call. This belongs in Blood's `http`, so propose it upstream.
2. **Cheaper workers.** Handing a request over and back takes about 12 µs of CPU. We haven't looked at where that goes.

Looked at and left out:

- **Finding an operation by number, or a tool by index.** With 300 of them there's next to nothing to gain, see above.
- **Saving several events at once.** Everyone waiting could share one trip to the disk, but only the `accounts` example would gain.

## Compiler settings

On v0.0.24, in memory, in ns. Medians of 14 rounds in turns, except the two marked *, which had 9:

| Build | GET | Not found | POST | Two wrong fields | MCP |
|---|---|---|---|---|---|
| Normal | 360 | 366 | 345 | 429 | 1,030 |
| **`--lto thin`** | **316** | **323** | **296** | **388** | **920** |
| Profile-guided * | 308 | 311 | 330 | 385 | 938 |
| Profile-guided and `--lto thin` | 303 | 323 | 283 | 361 | 880 |
| `BLOOD_CPU=native` | 363 | 370 | 356 | 433 | 1,057 |
| `--opt 3` * | 368 | 382 | 351 | 457 | 1,058 |

- **Use `--lto thin` for releases.** About 10 to 14% faster for one flag.
- **Profile-guided builds** add at most a few percent on top. Decide once there is a real app to profile.
- **`BLOOD_CPU=native` and `--opt 3` make no useful difference.**

## Where real apps win

One database call of 1 ms takes about 1,000 times as long as our own code per request. Types can help there, because Akimbo knows that a query changes nothing:

- **Join identical queries** that are running at the same moment, so the capability is asked once.
- **Safe caching and `ETag`** for queries, never for commands.
- **Run independent capabilities together**, and batch repeated lookups.

Joining and caching must include who is asking, or one person could see another's data. Leave them off until Access exists.

## Keeping it fast

- **Allocation budgets are the guard.** `examples/accounts/app/bench.blood` runs whole requests in memory, and `./check` fails if one allocates more than now. Counts are exact, so this works on any machine.
- **Profile before guessing.** `blood profile ENTRY --alloc --lines` names the line behind every allocation. The first guess about MCP was wrong.
- **Don't trust one timing.** On a shared machine the same program can take about 50% longer for a while. Two runs of the same benchmark gave 344 and 570 ns, and a five-round comparison once blamed `native` for a 45% slowdown that didn't exist. Run old and new in turns, many times, and compare medians and minimums.
- `blood bench -k account --save main`, then `--compare main`, takes about 20 seconds.
- Speed never changes the API or the domain. If it needs either, it doesn't go in.
