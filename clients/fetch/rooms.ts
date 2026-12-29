// The awkward cases: optional values, unions, maps and lists, fields from every part of a request, and calls that never get there.
import assert from "node:assert/strict"
import { BookingId, connect, match, type Lost, type NoSuchBooking, type Result } from "./rooms-api.ts"

const baseUrl = "http://127.0.0.1:8096"
const api = connect({ baseUrl })
const as = (token: string) => connect({ baseUrl, token: async () => token })
const answer = <Value>(value: Value) => ({ ok: true, value })

assert.deepEqual(await api.describe_room({ room: "bare" }), answer({ name: "bare", note: null, colour: null, price: "Free", sale: null, seats: {}, sizes: [], open: false }))
assert.deepEqual(await api.describe_room({ room: "a b@c", colour: "Blue" }), answer({ name: "a b@c", note: "quiet", colour: "Blue", price: { PerHour: { cents: 500 } }, sale: "Free", seats: { sofa: 3 }, sizes: [2.5, null], open: true }))
assert.deepEqual(await api.list_rooms(), answer(["blue", "red"]))
assert.deepEqual(await api.find_room({ room: "blue", people: 4 }), answer({ room: "blue", people: 4, tall: 2 }))
assert.deepEqual(await api.search_bookings({ ByPerson: { person: "Ada" } }), answer([2, 3]))

const seven = BookingId(7)
assert.deepEqual(await api.move_booking({ id: seven, slot: { from: 9, to: 10 } }), answer({ id: 7, slot: { from: 9, to: 10 } }))
assert.deepEqual(await api.cancel_booking({ id: seven, reason: "ill & tired?" }), answer({ id: 7, reason: "ill & tired?" }))
assert.deepEqual(await api.cancel_booking({ id: seven }), answer({ id: 7, reason: null }))

// Who's asking
const closing = { room: "blue", why: "a leak" }
assert.deepEqual(await as("staff").close_room(closing), answer({ room: "blue", by: "Ada", why: "a leak" }))
assert.deepEqual(await as("guest").close_room(closing), { ok: false, problem: { _tag: "NotAllowed" } })
assert.deepEqual(await api.close_room(closing), { ok: false, problem: { _tag: "NotSignedIn" } })

// Lost: it says why, and never throws
const lost = (got: Result<unknown, { readonly _tag: string } | Lost>) => got.ok ? "ok" : "why" in got.problem ? got.problem.why : got.problem._tag
for (const room of ["", ".", ".."]) assert.equal(lost(await api.describe_room({ room })), "not a path")
assert.equal(lost(await api.describe_room({ room: "é?#%&" })), "ok")
// Blood refuses this one itself, in plain text.
assert.deepEqual(await api.describe_room({ room: "a/b" }), { ok: false, problem: { _tag: "lost", why: "unknown answer", status: 400 } })
assert.equal(lost(await connect({ baseUrl: "http://127.0.0.1:9" }).list_rooms()), "no answer")
assert.equal(lost(await api.list_rooms({ signal: AbortSignal.abort() })), "no answer")
assert.equal(lost(await connect({ baseUrl, token: () => { throw new Error("no session") } }).close_room(closing)), "no answer")

// Only a closed operation gets the token
const sent: Array<[string, string | null]> = []
const spy = connect({ baseUrl, token: () => "staff", fetch: (url, init) => { sent.push([String(url), new Headers(init?.headers).get("authorization")]); return fetch(url, init) } })
await spy.list_rooms()
await spy.close_room(closing)
assert.deepEqual(sent, [[`${baseUrl}/rooms`, null], [`${baseUrl}/rooms/blue/close`, "Bearer staff"]])

// Matching
const gone = await api.cancel_booking({ id: BookingId(404) })
const said: string | BookingId = match(gone, { ok: () => "cancelled", NoSuchBooking: ({ id }) => id, Invalid: () => "invalid", lost: ({ why }) => why })
assert.equal(said, 404)
const rest = match(gone, { ok: () => "cancelled" }, (problem) => { const which: "NoSuchBooking" | "Invalid" | "lost" = problem._tag; return which })
assert.equal(rest, "NoSuchBooking")
// An arm is only an arm if somebody wrote it: every object has a `constructor`.
const odd = { ok: false, problem: { _tag: "constructor" } } as unknown as typeof gone
assert.equal(match(odd, { ok: () => "ok" }, () => "the rest"), "the rest")

// What the compiler refuses. These are never run.
export const refused = () => {
  // @ts-expect-error a bare number isn't a booking's id
  api.cancel_booking({ id: 7 })
  // @ts-expect-error a field it doesn't have
  api.cancel_booking({ id: seven, why: "ill" })
  // @ts-expect-error `lost` is missing
  match(gone, { ok: () => 1, NoSuchBooking: () => 1, Invalid: () => 1 })
  // @ts-expect-error it can't fail this way
  match(gone, { ok: () => 1, NoSuchBooking: () => 1, Invalid: () => 1, lost: () => 1, NotSignedIn: () => 1 })
  // @ts-expect-error nor this way, with the rest taken care of
  match(gone, { ok: () => 1, NotSignedIn: () => 1 }, () => 1)
  // @ts-expect-error a field the problem doesn't have
  match(gone, { ok: () => 1, NoSuchBooking: ({ name }) => name }, () => 1)
  const typed: NoSuchBooking = { _tag: "NoSuchBooking", id: seven }
  return typed
}

console.log("Plain client, awkward cases: ok")
