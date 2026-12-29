// The same page in a real browser, from a site the API knows and from one it doesn't. Only a browser can tell whether CORS works.
import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"
import { build } from "esbuild"
import { chromium } from "playwright"

const API = "http://127.0.0.1:8096"

// The generated clients, as a front end would ship them.
const script = `
  import { Effect } from "effect"
  import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
  import { HttpApiClient } from "effect/http-api"
  import { Api } from "./effect/rooms-api.ts"
  import { connect } from "./fetch/rooms-api.ts"
  const run = (effect) => Effect.runPromise(effect.pipe(Effect.provide(FetchHttpClient.layer)))
  window.viaClient = () => run(Effect.gen(function* () {
    const client = yield* HttpApiClient.make(Api, { baseUrl: "${API}", transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken("staff")) })
    return [
      yield* client.api.list_rooms(),
      yield* client.api.search_bookings({ payload: { ByPerson: { person: "Ada" } } }),
      yield* client.api.close_room({ params: { room: "blue" }, payload: { why: "a leak" } })
    ]
  }))
  const plain = connect({ baseUrl: "${API}", token: () => "staff" })
  const sure = (got) => { if (!got.ok) throw got.problem; return got.value }
  window.viaPlain = async () => [
    sure(await plain.list_rooms()),
    sure(await plain.search_bookings({ ByPerson: { person: "Ada" } })),
    sure(await plain.close_room({ room: "blue", why: "a leak" }))
  ]`
const { outputFiles } = await build({ stdin: { contents: script, resolveDir: "../../clients", loader: "ts" }, bundle: true, nodePaths: ["../../clients/effect/node_modules"], write: false, format: "iife", platform: "browser" })

const site = createServer((req, res) => req.url === "/app.js"
  ? res.writeHead(200, { "content-type": "text/javascript" }).end(outputFiles[0].text)
  : res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><script src=/app.js></script>"))
// One server under two names. To a browser they're two sites.
site.listen(8101)
await once(site, "listening")

// Runs in the page. "blocked" is all a page learns when its browser says no.
const visit = async (api) => {
  const json = { "content-type": "application/json" }
  const ask = async (path, options) => {
    try {
      const answer = await fetch(api + path, options)
      return [answer.status, answer.headers.get("www-authenticate"), await answer.text()]
    } catch { return "blocked" }
  }
  return {
    read: await ask("/rooms"),
    query: await ask("/bookings/search", { method: "QUERY", headers: json, body: '{"ByPerson":{"person":"Ada"}}' }),
    put: await ask("/bookings/7/slot", { method: "PUT", headers: json, body: '{"slot":{"from":9,"to":10}}' }),
    remove: await ask("/bookings/7", { method: "DELETE" }),
    stranger: await ask("/rooms/blue/close", { method: "POST", headers: json, body: '{"why":"a leak"}' }),
    nowhere: await ask("/nowhere"),
    agent: await ask("/mcp", {
      method: "POST",
      headers: { ...json, accept: "application/json, text/event-stream", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "list_rooms" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_rooms", arguments: {}, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } })
    }),
    client: await window.viaClient().catch(() => "blocked"),
    plain: await window.viaPlain().catch(({ why }) => why === "no answer" ? "blocked" : why)
  }
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto("http://localhost:8101")
  const known = await page.evaluate(visit, API)
  assert.deepEqual(known.read, [200, null, '["blue","red"]'])
  assert.deepEqual(known.query, [200, null, "[2,3]"])
  assert.equal(known.put[0], 200)
  assert.equal(known.remove[0], 200)
  assert.deepEqual(known.stranger.slice(0, 2), [401, 'Bearer scope="staff"'], "a page can read why it was refused")
  assert.equal(known.nowhere[0], 404)
  assert.match(known.agent[2], /"name":"rooms"/)
  for (const client of [known.client, known.plain]) assert.deepEqual(client, [["blue", "red"], [2, 3], { room: "blue", by: "Ada", why: "a leak" }])

  await page.goto("http://127.0.0.1:8101")
  for (const [what, answer] of Object.entries(await page.evaluate(visit, API))) assert.equal(answer, "blocked", what)
  console.log("Browser: ok, for a site we know and one we don't")
} finally {
  await browser.close()
  site.close()
}
