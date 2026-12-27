// Calls the server with the official MCP client. Any surprise fails the check.
import assert from "node:assert/strict"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

// With no options, the client speaks the older protocol, which starts with a handshake.
for (const options of [undefined, { versionNegotiation: { mode: "auto" } }]) {
  const client = new Client({ name: "check", version: "1" }, options)
  await client.connect(new StreamableHTTPClientTransport(new URL("http://127.0.0.1:8096/mcp")))

  const { tools } = await client.listTools()
  assert.deepEqual(tools.map((tool) => tool.name), ["find_account"], "only operations marked as tools are offered")
  assert.equal(tools[0].annotations?.readOnlyHint, true)

  const found = await client.callTool({ name: "find_account", arguments: { id: 1 } })
  assert.deepEqual(found.structuredContent, { id: 1, name: "Ada", email: "ada@x.io" })

  const missing = await client.callTool({ name: "find_account", arguments: { id: 9 } })
  assert.equal(missing.isError, true)
  assert.equal(JSON.parse(missing.content[0].text).type, "/problems/no-such-account")

  await client.close()
}
console.log("MCP client: ok, old and new")
