// The awkward cases: optional values, unions, maps and lists, and fields from every part of a request.
import assert from "node:assert/strict"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { Api, BookingId } from "./rooms-api.ts"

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
  // A newtype in Blood is a brand here. On the wire it's still a bare number.
  const seven = BookingId.make(7)
  assert.deepEqual(yield* api.move_booking({ params: { id: seven }, payload: { slot: { from: 9, to: 10 } } }), { id: 7, slot: { from: 9, to: 10 } })
  assert.deepEqual(yield* api.cancel_booking({ params: { id: seven }, query: { reason: "ill" } }), { id: 7, reason: "ill" })
  assert.deepEqual(yield* api.cancel_booking({ params: { id: seven }, query: {} }), { id: 7, reason: null })

  const gone = yield* api.cancel_booking({ params: { id: BookingId.make(404) }, query: {} }).pipe(Effect.catchTag("NoSuchBooking", (e) => Effect.succeed({ id: e.id })))
  const lost: BookingId = gone.id
  assert.equal(lost, 404)
  // @ts-expect-error a bare number isn't a booking's id
  api.cancel_booking({ params: { id: 7 }, query: {} })
  // @ts-expect-error nor is another kind of id
  api.cancel_booking({ params: { id: Schema.Number.pipe(Schema.brand("RoomId")).make(7) }, query: {} })

  // Who's asking. The client sends the token, and each refusal is a typed error.
  const closing = { params: { room: "blue" }, payload: { why: "a leak" } }
  const as = (token: string) => HttpApiClient.make(Api, {
    baseUrl: "http://127.0.0.1:8096",
    transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(token))
  })
  assert.deepEqual(yield* (yield* as("staff")).api.close_room(closing), { room: "blue", by: "Ada", why: "a leak" })
  const guest = yield* (yield* as("guest")).api.close_room(closing).pipe(Effect.catchTag("NotAllowed", () => Effect.succeed("not allowed")))
  assert.equal(guest, "not allowed")
  const stranger = yield* api.close_room(closing).pipe(Effect.catchTag("NotSignedIn", () => Effect.succeed("not signed in")))
  assert.equal(stranger, "not signed in")
  // @ts-expect-error anyone may list the rooms, so it can't fail this way
  api.list_rooms().pipe(Effect.catchTag("NotSignedIn", () => Effect.void))
})

await Effect.runPromise(check.pipe(Effect.provide(FetchHttpClient.layer)))
console.log("Effect client, awkward cases: ok")
