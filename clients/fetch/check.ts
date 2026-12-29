// Uses the plain client against a live server. Any surprise fails the check.
import assert from "node:assert/strict"
import { AccountId, connect, match } from "./api.ts"

const api = connect({ baseUrl: "http://127.0.0.1:8096/" })

const found = await api.find_account({ id: AccountId(1) })
assert.deepEqual(found, { ok: true, value: { id: 1, name: "Ada", email: "ada@x.io" } })

const missing = match(await api.find_account({ id: AccountId(999) }), {
  ok: ({ name }) => name,
  NoSuchAccount: ({ id }) => `no account ${id}`,
  Invalid: ({ errors }) => errors.length,
  lost: ({ why }) => why
})
assert.equal(missing, "no account 999")

const register = async (name: string, email: string) => match(await api.register_account({ name, email }), {
  ok: ({ id }) => `registered ${id}`,
  EmailTaken: (problem) => `${problem.email} is taken`,
  Invalid: ({ errors }) => errors.map(({ pointer }) => pointer).join()
}, (other) => other.why)
assert.equal(await register("Ada", "ada@x.io"), "ada@x.io is taken")
assert.equal(await register(" ", "nope"), "#/name,#/email")

console.log("Plain client: ok")
