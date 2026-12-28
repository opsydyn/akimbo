// The sign-in service hangs, recovers and changes its keys. The API fetches its keys by itself, and nobody waits for that.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { generateKeyPairSync, sign } from "node:crypto"
import { createServer } from "node:http"

const API = "http://127.0.0.1:8096", PORT = 8102, issuer = `http://127.0.0.1:${PORT}/staff`
const b64 = (value) => Buffer.from(value).toString("base64url")
const wait = (ms) => new Promise((go) => setTimeout(go, ms))
const pair = () => generateKeyPairSync("ec", { namedCurve: "P-256" })

let keys = { one: pair() }, mood = "hangs", asked = 0
const service = createServer((req, res) => {
  const json = (value, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value))
  // Only the second of the two places for settings is there, so we see that both are tried.
  if (req.url === "/staff/.well-known/openid-configuration") return json({ issuer, jwks_uri: `http://127.0.0.1:${PORT}/keys` })
  if (req.url !== "/keys") return json({}, 404)
  asked++
  if (mood === "hangs") return
  json({ keys: Object.entries(keys).map(([kid, { publicKey }]) => ({ ...publicKey.export({ format: "jwk" }), kid })) })
})
await new Promise((go) => service.listen(PORT, "127.0.0.1", go))
const token = (kid, { privateKey }) => {
  const claims = { iss: issuer, aud: API, exp: Math.floor(Date.now() / 1000) + 300, sub: "Ada", scope: "staff" }
  const signed = `${b64(JSON.stringify({ alg: "ES256", kid }))}.${b64(JSON.stringify(claims))}`
  return `${signed}.${b64(sign("sha256", Buffer.from(signed), { key: privateKey, dsaEncoding: "ieee-p1363" }))}`
}
const close = async (shown) => (await fetch(`${API}/rooms/blue/close`, {
  method: "POST", body: JSON.stringify({ why: "a leak" }), headers: { "content-type": "application/json", authorization: `Bearer ${shown}` }
})).status
/** Tries every half second, and says how many seconds it took. */
const until = async (true_, limit, what) => {
  const start = Date.now()
  while (!(await true_())) { assert.ok(Date.now() - start < limit * 1000, `${what} within ${limit} s`); await wait(500) }
  return Math.round((Date.now() - start) / 1000)
}
/** The longest that any of 300 callers waited, in ms. */
const longest = async () => {
  let most = 0
  for (let i = 0; i < 300; i++) { const start = performance.now(); assert.equal((await fetch(`${API}/rooms`)).status, 200); most = Math.max(most, performance.now() - start) }
  return most
}

let said = ""
const rooms = spawn("../../build/rooms", { env: { ...process.env, ROOMS_FOLLOWS: issuer }, stdio: ["ignore", "inherit", "pipe"] })
rooms.stderr.on("data", (some) => { said += some })
try {
  const up = async () => { try { return (await fetch(`${API}/rooms`)).ok } catch { return false } }
  await until(up, 5, "the server starts without waiting for its sign-in service")
  const first = token("one", keys.one)

  // It takes our question and never answers. Nobody else may notice.
  await until(async () => asked === 1, 5, "we ask as soon as we start")
  const most = await longest()
  assert.ok(most < 1000, `a caller waited ${most} ms while the service hung`)
  const start = performance.now()
  assert.equal(await close(first), 500, "nobody gets in while there are no keys")
  assert.ok(performance.now() - start < 1000, "and they hear so at once")
  assert.equal(asked, 1, "it was still hanging")
  mood = "well"
  await until(async () => (await close(first)) === 200, 20, "a service that recovers is found")

  // Made-up keys mustn't make us ask again and again.
  keys = { ...keys, two: pair() }
  const second = token("two", keys.two), stranger = pair(), before = asked
  assert.equal(await close(second), 401)
  for (let i = 0; i < 300; i++) assert.equal(await close(token(`made-up-${i}`, stranger)), 401)
  const took = await until(async () => (await close(second)) === 200, 35, "a new key works without a restart")
  assert.equal(asked, before + 1, "one fetch for 300 made-up keys")
  assert.equal(await close(first), 200)

  // What we say about it is one line each, whatever the service sent, and never a token.
  assert.ok(said.includes("couldn't refresh the sign-in keys"))
  for (const line of said.trim().split("\n")) assert.match(line, /^(akimbo: couldn't refresh the sign-in keys: ".*"|close_room is broken: we have no keys from \S+ yet)$/)
  assert.ok(!said.includes(first) && !said.includes(second))
  console.log(`Keys: ok. A new one worked after ${took} s, and the longest wait while the service hung was ${most.toFixed(1)} ms`)
} finally {
  rooms.kill()
  service.close()
  service.closeAllConnections()
}
