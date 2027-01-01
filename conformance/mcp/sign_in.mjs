// The official MCP client meets a closed tool, finds the sign-in service by itself, signs in and comes back. If its token lacks a scope, it goes back for that.
// The service is a small stand-in, but its tokens are real: signed here by Node, and checked by the cryptography of whichever `rooms` it's given.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHash, generateKeyPairSync, sign } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const API = "http://127.0.0.1:8096"
const b64 = (value) => Buffer.from(value).toString("base64url")
const kinds = {
  RS256: () => generateKeyPairSync("rsa", { modulusLength: 2048 }),
  ES256: () => generateKeyPairSync("ec", { namedCurve: "P-256" }),
  EdDSA: () => generateKeyPairSync("ed25519")
}
const pairs = Object.fromEntries(Object.entries(kinds).map(([alg, make]) => [alg, make()]))

let alg = "RS256"
const token = (claims, key = pairs[alg].privateKey) => {
  const signed = `${b64(JSON.stringify({ alg, typ: "at+jwt", kid: alg }))}.${b64(JSON.stringify(claims))}`
  return `${signed}.${b64(sign(alg === "EdDSA" ? null : "sha256", Buffer.from(signed), { key, dsaEncoding: "ieee-p1363" }))}`
}

// The sign-in service. Whoever comes is signed in as `person`, with what they asked for if `generous`.
let person = "Ada", generous = true
const codes = new Map()
const service = createServer(async (req, res) => {
  const url = new URL(req.url, issuer)
  const json = (value, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value))
  let body = ""
  for await (const chunk of req) body += chunk
  if (url.pathname === "/.well-known/oauth-authorization-server") return json({
    issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, registration_endpoint: `${issuer}/register`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"], authorization_response_iss_parameter_supported: true
  })
  if (url.pathname === "/register") return json({ ...JSON.parse(body), client_id: "check" }, 201)
  if (url.pathname === "/authorize") {
    const code = `code-${codes.size}`
    codes.set(code, url.searchParams)
    const back = new URL(url.searchParams.get("redirect_uri"))
    back.search = new URLSearchParams({ code, iss: issuer, state: url.searchParams.get("state") ?? "" })
    return res.writeHead(302, { location: back.href }).end()
  }
  if (url.pathname === "/token") {
    const asked = new URLSearchParams(body), agreed = codes.get(asked.get("code"))
    assert.equal(createHash("sha256").update(asked.get("code_verifier")).digest("base64url"), agreed.get("code_challenge"))
    assert.equal(asked.get("resource"), `${API}/mcp`, "the client asks for a token for our agents' door")
    const scope = generous ? agreed.get("scope") ?? "" : ""
    return json({ access_token: token(claims({ sub: person, aud: asked.get("resource"), scope })), token_type: "Bearer", expires_in: 300, scope })
  }
  json({}, 404)
})
service.listen(0, "127.0.0.1")
await once(service, "listening")
const issuer = `http://127.0.0.1:${service.address().port}`
const claims = (more = {}) => ({ iss: issuer, aud: API, exp: Math.floor(Date.now() / 1000) + 300, sub: "Ada", scope: "staff", ...more })

const keys = JSON.stringify({ keys: Object.entries(pairs).map(([alg, { publicKey }]) => ({ ...publicKey.export({ format: "jwk" }), kid: alg, use: "sig", alg })) })
const rooms = spawn(process.argv[2] ?? "../../build/rooms", { env: { ...process.env, ROOMS_KEYS: keys, ROOMS_ISSUER: issuer }, stdio: "inherit" })

try {
  for (let tries = 0; ; tries++) {
    try { await fetch(`${API}/rooms`); break } catch (why) { if (tries > 50) throw why; await new Promise((go) => setTimeout(go, 100)) }
  }

  const closing = { name: "close_room", arguments: { room: "blue", why: "a leak" } }
  for (const options of [undefined, { versionNegotiation: { mode: "auto" } }]) {
    for (const [who, staff, by] of [["Ada", true, "RS256"], ["Bob", false, "RS256"], ["Ada", true, "ES256"], ["Ada", true, "EdDSA"]]) {
      alg = by
      person = who
      generous = staff
      const kept = {}
      const provider = {
        redirectUrl: "http://127.0.0.1/back",
        clientMetadata: { client_name: "check", redirect_uris: ["http://127.0.0.1/back"], token_endpoint_auth_method: "none" },
        clientInformation: () => kept.client, saveClientInformation: (it) => { kept.client = it },
        tokens: () => kept.tokens, saveTokens: (it) => { kept.tokens = it },
        codeVerifier: () => kept.verifier, saveCodeVerifier: (it) => { kept.verifier = it },
        discoveryState: () => kept.discovery, saveDiscoveryState: (it) => { kept.discovery = it },
        redirectToAuthorization: (it) => { kept.visit = it }
      }
      const client = new Client({ name: "check", version: "1" }, options)
      const transport = new StreamableHTTPClientTransport(new URL(`${API}/mcp`), { authProvider: provider })
      await client.connect(transport)

      // Open tools need nobody to sign in.
      assert.ok((await client.listTools()).tools.some((tool) => tool.name === "close_room"))
      // A list is data as well, but an older client only knows objects.
      const listed = await client.callTool({ name: "list_rooms", arguments: {} })
      assert.equal(listed.content[0].text, '["blue","red"]')
      assert.deepEqual(listed.structuredContent, options && ["blue", "red"])
      assert.equal(kept.visit, undefined)

      await assert.rejects(client.callTool(closing), "a closed tool sends the client to sign in")
      assert.equal(kept.visit.origin, issuer)
      assert.equal(kept.visit.searchParams.get("scope"), "staff", "we say which scope it needs")

      const back = await fetch(kept.visit, { redirect: "manual" })
      await transport.finishAuth(new URL(back.headers.get("location")).searchParams)
      if (!staff) {
        // Bob's token came without the scope. The client hears which one it lacks, and goes back for it by itself.
        kept.visit = undefined
        await assert.rejects(client.callTool(closing), "a token without the scope sends the client back")
        assert.equal(kept.visit.searchParams.get("scope"), "staff")
        generous = true
        const again = await fetch(kept.visit, { redirect: "manual" })
        await transport.finishAuth(new URL(again.headers.get("location")).searchParams)
      }
      const result = await client.callTool(closing)
      assert.deepEqual(result.structuredContent, { room: "blue", by: who, why: "a leak" })
      await client.close()
    }
  }

  // The same tokens over plain HTTP, and the ones that must not work.
  const close = async (shown) => (await fetch(`${API}/rooms/blue/close`, {
    method: "POST", body: JSON.stringify({ why: "a leak" }), headers: { "content-type": "application/json", authorization: `Bearer ${shown}` }
  })).status
  for (alg of Object.keys(kinds)) {
    const good = token(claims())
    assert.equal(await close(good), 200)
    assert.equal(await close(token(claims({ scope: "" }))), 403)
    assert.equal(await close(token(claims({ scope: "staffing" }))), 403)
    const past = Math.floor(Date.now() / 1000) - 600
    const [head, said, signature] = good.split("."), bytes = Buffer.from(signature, "base64url")
    for (const [why, bad] of Object.entries({
      "another API's": token(claims({ aud: "https://other.example.com" })),
      "another service's": token(claims({ iss: "https://login.example.com" })),
      "too old": token(claims({ exp: past })),
      "never ending": token(claims({ exp: undefined })),
      "signed by a stranger": token(claims(), kinds[alg]().privateKey),
      "changed on the way": good.replace(/\.[^.]+\./, `.${b64(JSON.stringify(claims({ sub: "Eve" })))}.`),
      // Nobody needs a key to send these. So they have to be the caller's fault too, and not a 500.
      "not signed": `${head}.${said}.`,
      "signed with a byte too few": `${head}.${said}.${b64(bytes.subarray(1))}`,
      "signed with a byte too many": `${head}.${said}.${b64(Buffer.concat([bytes, bytes.subarray(0, 1)]))}`,
      "signed with nothing but zeros": `${head}.${said}.${b64(Buffer.alloc(bytes.length))}`
    })) assert.equal(await close(bad), 401, `${alg}, ${why}`)
  }

  console.log("Sign-in: ok, by the official MCP client, old and new, with RS256, ES256 and EdDSA")
} finally {
  rooms.kill()
  service.close()
  service.closeAllConnections()
}
