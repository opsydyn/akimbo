// The sign-in service hangs, recovers and changes its keys. The API runs four servers that share one set of keys, and then one server, alone and with workers. It fetches them by itself, and nobody waits for that.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { generateKeyPairSync, sign } from "node:crypto"
import { createServer, request } from "node:http"
import { connect } from "node:net"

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
/** Asks over a connection of its own, so Linux picks a server each time. `fetch` would stay with the first one. */
const ask = (method, path, headers = {}, body = "") => new Promise((go, fail) => {
  const asking = request(`${API}${path}`, { method, headers: { ...headers, "content-length": Buffer.byteLength(body) }, agent: false }, (res) => { res.resume(); res.on("end", () => go(res.statusCode)); res.on("error", fail) })
  asking.on("error", fail).end(body)
})
const close = (shown) => ask("POST", "/rooms/blue/close", { "content-type": "application/json", authorization: `Bearer ${shown}` }, JSON.stringify({ why: "a leak" }))
/** What 60 callers hear. The chance that one of four servers gets none of them is less than one in a million. */
const everywhere = async (shown) => [...new Set(await Promise.all(Array.from({ length: 60 }, () => close(shown))))]
/** Tries every half second, and says how many seconds it took. */
const until = async (true_, limit, what) => {
  const start = Date.now()
  while (!(await true_())) { assert.ok(Date.now() - start < limit * 1000, `${what} within ${limit} s`); await wait(500) }
  return Math.round((Date.now() - start) / 1000)
}
/** The longest that any of 300 callers waited, in ms. */
const longest = async () => {
  let most = 0
  for (let i = 0; i < 300; i++) { const start = performance.now(); assert.equal(await ask("GET", "/rooms"), 200); most = Math.max(most, performance.now() - start) }
  return most
}

let said = ""
const start = (more = {}) => {
  const started = spawn("../../build/rooms", { env: { ...process.env, ROOMS_FOLLOWS: issuer, ...more }, stdio: ["ignore", "inherit", "pipe"] })
  started.stderr.on("data", (some) => { said += some })
  return started
}
/** What a second one says while the first has the port, and the status it ends with. */
const beside = (more) => new Promise((go) => {
  let why = ""
  const second = spawn("../../build/rooms", { env: { ...process.env, ROOMS_FOLLOWS: issuer, ...more }, stdio: ["ignore", "inherit", "pipe"], timeout: 10_000 })
  second.stderr.on("data", (some) => { why += some })
  second.on("close", (code) => go([why, code]))
})
/** Only a refusal shows that nobody listens. A request can fail earlier: Linux keeps a dead server's port open for about 10 ms, because Blood's server uses io_uring. */
const refused = () => new Promise((go) => {
  const line = connect(8096, "127.0.0.1", () => { line.destroy(); go(false) })
  line.on("error", ({ code }) => go(code === "ECONNREFUSED"))
})
let rooms = start()
try {
  const up = async () => { try { return await ask("GET", "/rooms") === 200 } catch { return false } }
  await until(up, 5, "the server starts without waiting for its sign-in service")
  const first = token("one", keys.one)

  // It takes our question and never answers. Nobody else may notice.
  await until(async () => asked === 1, 5, "we ask as soon as we start")
  const most = await longest()
  assert.ok(most < 1000, `a caller waited ${most} ms while the service hung`)
  const from = performance.now()
  assert.deepEqual(await everywhere(first), [500], "nobody gets in while there are no keys")
  assert.ok(performance.now() - from < 1000, "and they hear so at once")
  assert.equal(asked, 1, "it was still hanging")
  mood = "well"
  await until(async () => (await close(first)) === 200, 20, "a service that recovers is found")
  assert.deepEqual(await everywhere(first), [200], "every server has the keys")
  assert.equal(asked, 2, "one fetch for four servers")

  // Made-up keys mustn't make us ask again and again.
  keys = { ...keys, two: pair() }
  const second = token("two", keys.two), stranger = pair(), before = asked
  assert.deepEqual(await everywhere(second), [401])
  for (let i = 0; i < 300; i++) assert.equal(await close(token(`made-up-${i}`, stranger)), 401)
  const took = await until(async () => (await close(second)) === 200, 35, "a new key works without a restart")
  assert.equal(asked, before + 1, "one fetch for 300 made-up keys")
  assert.deepEqual(await everywhere(second), [200], "on every server")
  assert.deepEqual(await everywhere(first), [200])

  // What we say about it is one line each, whatever the service sent, and never a token.
  assert.ok(said.includes("couldn't refresh the sign-in keys"))
  for (const line of said.trim().split("\n")) assert.match(line, /^akimbo: (couldn't refresh the sign-in keys: .+|couldn't tell who's asking: we have no keys from \S+ yet)$/)
  assert.ok(!said.includes(first) && !said.includes(second))

  // If the port is taken, that's all we say. The question we were asking is cut short, which is no fault of the service.
  mood = "hangs"
  const taken = "127.0.0.1:8096: Address already in use\n"
  assert.deepEqual(await beside({}), [`rooms: ${taken}blood failure: akimbo.DoorsClosed\n`, 1])
  for (const way of ["ROOMS_ALONE", "ROOMS_WORKERS"]) assert.deepEqual(await beside({ [way]: "1" }), [`akimbo: ${taken}blood failure: std.sys.IoError\n`, 1])
  mood = "well"

  // And one server, alone with `akimbo.serve` or with workers.
  for (const way of ["ROOMS_ALONE", "ROOMS_WORKERS"]) {
    rooms.kill()
    await until(refused, 5, "the port is free again")
    rooms = start({ [way]: "1" })
    await until(up, 5, "one server starts")
    await until(async () => (await close(second)) === 200, 5, "it has keys too")
  }
  console.log(`Keys: ok. A new one worked after ${took} s, and the longest wait while the service hung was ${most.toFixed(1)} ms`)
} finally {
  rooms.kill()
  service.close()
  service.closeAllConnections()
}
