// The awkward cases: optional values, unions, maps and lists, and fields from every part of a request.
import assert from "node:assert/strict"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { Api } from "./rooms-api.ts"

const check = Effect.gen(function* () {
  const { api } = yield* HttpApiClient.make(Api, { baseUrl: "http://127.0.0.1:8096" })

  const bare = yield* api.describe_room({ params: { room: "bare" }, query: {} })
  assert.deepEqual(bare, { name: "bare", note: null, colour: null, price: "Free", sale: null, seats: {}, sizes: [], open: false })
  const full = yield* api.describe_room({ params: { room: "a b@c" }, query: { colour: "Blue" } })
  assert.deepEqual(full, { name: "a b@c", note: "quiet", colour: "Blue", price: { PerHour: { cents: 500 } }, sale: "Free", seats: { sofa: 3 }, sizes: [2.5, null], open: true })

  assert.deepEqual(yield* api.list_rooms(), ["blue", "red"])
  const found = { room: "blue", people: 4, tall: 2 }
  assert.deepEqual(yield* api.find_room({ params: { room: "blue" }, query: { people: 4 } }), found)
  assert.deepEqual(yield* api.search_bookings({ payload: { ByPerson: { person: "Ada" } } }), [2, 3])
  assert.deepEqual(yield* api.move_booking({ params: { id: 7 }, payload: { slot: { from: 9, to: 10 } } }), { id: 7, slot: { from: 9, to: 10 } })
  assert.deepEqual(yield* api.cancel_booking({ params: { id: 7 }, query: { reason: "ill" } }), { id: 7, reason: "ill" })
  assert.deepEqual(yield* api.cancel_booking({ params: { id: 7 }, query: {} }), { id: 7, reason: null })
})

await Effect.runPromise(check.pipe(Effect.provide(FetchHttpClient.layer)))
console.log("Effect client, awkward cases: ok")
