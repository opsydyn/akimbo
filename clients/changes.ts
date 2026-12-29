// `akimbo.changes` says what breaks callers. Here clients generated for the old version meet the new answers, to see that it's true.
import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"

const ada = { id: 1, name: "Ada", email: "ada@x.io" }
const room = { name: "a", note: null, colour: "Blue", price: "Free", sale: null, seats: {}, sizes: [], open: true }
const missing = { type: "/problems/no-such-account", title: "No such account", status: 404, id: 1 }
const cases: ReadonlyArray<readonly [change: string, expected: string, ask: "find" | "describe", status: number, body: object | string]> = [
  // What we call safe
  ["nothing", "answer", "find", 200, ada],
  ["FieldAdded", "answer", "find", 200, { ...ada, age: 36 }],
  ["FieldAdded, in a failure", "NoSuchAccount", "find", 404, { ...missing, why: "deleted" }],
  ["another title", "NoSuchAccount", "find", 404, { ...missing, title: "Nobody here" }],
  ["nothing, for a room", "answer", "describe", 200, room],
  // What we say breaks
  ["FieldGone", "lost", "find", 200, { id: 1, name: "Ada" }],
  ["NowOptional", "lost", "find", 200, { ...ada, email: null }],
  ["KindChanged", "lost", "find", 200, { ...ada, id: "1" }],
  ["SuccessChanged", "lost", "find", 201, ada],
  ["StatusChanged", "lost", "find", 409, { ...missing, status: 409 }],
  ["FailureAdded", "lost", "find", 409, { type: "/problems/closed", title: "Closed", status: 409 }],
  ["Closed", "lost", "find", 401, { type: "/problems/not-signed-in", title: "Sign in first", status: 401 }],
  ["WordAdded", "lost", "describe", 200, { ...room, colour: "Mauve" }],
  ["WordAdded, to a union", "lost", "describe", 200, { ...room, price: { PerDay: { cents: 1 } } }],
  // JavaScript reads this as 9007199254740992, which is somebody else
  ["an id too big for JavaScript", "lost", "find", 200, '{"id":9007199254740993,"name":"Ada","email":"ada@x.io"}'],
  ["the biggest that fits", "answer", "find", 200, { ...ada, id: Number.MAX_SAFE_INTEGER }]
]

/** Each client says what it makes of an answer: "answer", the name of a failure it knows, or "lost". */
export const agree = async (client: string, asks: (baseUrl: string) => { readonly [ask in "find" | "describe"]: () => Promise<string> }) => {
  let answer: { status: number, body: object | string } = { status: 200, body: {} }
  const service = createServer((_, res) => {
    const type = answer.status < 400 ? "application/json" : "application/problem+json"
    res.writeHead(answer.status, { "content-type": type }).end(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body))
  }).listen(8103, "127.0.0.1")
  await once(service, "listening")
  const ask = asks("http://127.0.0.1:8103")
  try {
    for (const [change, expected, which, status, body] of cases) {
      answer = { status, body }
      assert.equal(await ask[which](), expected, change)
    }
  } finally {
    service.closeAllConnections()
    service.close()
  }
  console.log(`Changes: ok, an old ${client} client agrees about what breaks it`)
}
