// `akimbo.changes` says what breaks callers. Here a client generated for the old version meets the new answers, to see that it's true.
import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { AccountId, Api as Accounts } from "./api.ts"
import { Api as Rooms } from "./rooms-api.ts"

let answer: { status: number, body: { [key: string]: unknown } } = { status: 200, body: {} }
const service = createServer((_, res) => {
  res.writeHead(answer.status, { "content-type": answer.status < 400 ? "application/json" : "application/problem+json" }).end(JSON.stringify(answer.body))
}).listen(8103, "127.0.0.1")
await once(service, "listening")

const at = { baseUrl: "http://127.0.0.1:8103" }
const find = Effect.gen(function* () { return yield* (yield* HttpApiClient.make(Accounts, at)).api.find_account({ params: { id: AccountId.make(1) } }) })
const describe = Effect.gen(function* () { return yield* (yield* HttpApiClient.make(Rooms, at)).api.describe_room({ params: { room: "a" }, query: {} }) })

/** What the client makes of it: an answer, the name of a failure it knows, or "lost". */
const makes = (ask: Effect.Effect<unknown, { readonly _tag: string }, any>) => Effect.runPromise(ask.pipe(
  Effect.match({ onSuccess: () => "answer", onFailure: ({ _tag }) => _tag === "SchemaError" || _tag === "HttpClientError" ? "lost" : _tag }),
  Effect.provide(FetchHttpClient.layer)
) as Effect.Effect<string>)

const ada = { id: 1, name: "Ada", email: "ada@x.io" }
const room = { name: "a", note: null, colour: "Blue", price: "Free", sale: null, seats: {}, sizes: [], open: true }
const missing = { type: "/problems/no-such-account", title: "No such account", status: 404, id: 1 }
const cases: Array<[string, string, typeof find | typeof describe, number, { [key: string]: unknown }]> = [
  // What we call safe
  ["nothing", "answer", find, 200, ada],
  ["FieldAdded", "answer", find, 200, { ...ada, age: 36 }],
  ["FieldAdded, in a failure", "NoSuchAccount", find, 404, { ...missing, why: "deleted" }],
  ["another title", "NoSuchAccount", find, 404, { ...missing, title: "Nobody here" }],
  ["nothing, for a room", "answer", describe, 200, room],
  // What we say breaks
  ["FieldGone", "lost", find, 200, { id: 1, name: "Ada" }],
  ["NowOptional", "lost", find, 200, { ...ada, email: null }],
  ["KindChanged", "lost", find, 200, { ...ada, id: "1" }],
  ["SuccessChanged", "lost", find, 201, ada],
  ["StatusChanged", "lost", find, 409, { ...missing, status: 409 }],
  ["FailureAdded", "lost", find, 409, { type: "/problems/closed", title: "Closed", status: 409 }],
  ["Closed", "lost", find, 401, { type: "/problems/not-signed-in", title: "Sign in first", status: 401 }],
  ["WordAdded", "lost", describe, 200, { ...room, colour: "Mauve" }],
  ["WordAdded, to a union", "lost", describe, 200, { ...room, price: { PerDay: { cents: 1 } } }]
]
try {
  for (const [change, expected, ask, status, body] of cases) {
    answer = { status, body }
    assert.equal(await makes(ask as typeof find), expected, change)
  }
} finally {
  service.closeAllConnections()
  service.close()
}
console.log("Changes: ok, an old client agrees about what breaks it")
