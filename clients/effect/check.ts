// Uses the generated client against a live server. Any surprise fails the check.
import assert from "node:assert/strict"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { AccountId, Api } from "./api.ts"

const check = Effect.gen(function* () {
  const { api } = yield* HttpApiClient.make(Api, { baseUrl: "http://127.0.0.1:8096" })

  assert.equal((yield* api.find_account({ params: { id: AccountId.make(1) } })).email, "ada@x.io")
  const { id } = yield* api.register_account({ payload: { name: "Carol", email: "carol@x.io" } })
  assert.equal((yield* api.find_account({ params: { id } })).name, "Carol")

  const missing = yield* api.find_account({ params: { id: AccountId.make(999) } }).pipe(
    Effect.catchTag("NoSuchAccount", (e) => Effect.succeed(`no account ${e.id}`))
  )
  assert.equal(missing, "no account 999")

  const taken = yield* api.register_account({ payload: { name: "Ada", email: "ada@x.io" } }).pipe(
    Effect.catchTag("EmailTaken", (e) => Effect.succeed(`${e.email} is taken`))
  )
  assert.equal(taken, "ada@x.io is taken")

  const wrong = yield* api.register_account({ payload: { name: " ", email: "nope" } }).pipe(
    Effect.catchTag("Invalid", (e) => Effect.succeed(e.errors.map((each) => each.pointer)))
  )
  assert.deepEqual(wrong, ["#/name", "#/email"])

  // @ts-expect-error find_account can't fail with EmailTaken
  api.find_account({ params: { id: AccountId.make(1) } }).pipe(Effect.catchTag("EmailTaken", () => Effect.void))
})

await Effect.runPromise(check.pipe(Effect.provide(FetchHttpClient.layer)))
console.log("Effect client: ok")
