// Our own page at /docs, for orders. A customer needs a token but no scopes, and either hand can ask about any id.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const at = "http://localhost:8096"
const browser = await chromium.launch()
try {
  const page = await browser.newPage(), sent = [], wrong = []
  page.on("request", (request) => sent.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`))
  page.on("pageerror", (error) => wrong.push(error.message))
  const token = page.locator("#akimbo--token"), send = page.locator("#akimbo--send")
  /** Sends what's filled in: the status, and how each hand fared. */
  const ask = async () => {
    await send.click()
    await page.locator("#akimbo--send:not([aria-disabled])").waitFor()
    return [await page.locator(".status output").textContent(), ...await page.locator(".answer h3 span").allTextContents()]
  }
  const code = async (tab) => { await page.locator(".ask .tabs button", { hasText: tab }).click(); return page.locator(".ask .code pre").textContent() }

  // It's locked, though no scope is named, so the page takes a token and sends it with both hands.
  await page.goto(`${at}/docs#cancel_order`)
  await page.locator(".hand.agent").click()
  await page.locator("#cancel_order-id").fill("1")
  for (const [who, key, status, how] of [["", "NoneKey", "401", "NotSignedIn"], ["bob", "HeldKey", "403", "NotYours"], ["ada", "HeldKey", "200", "it worked"]]) {
    await token.fill(who)
    assert.equal(await page.locator(".cell.key").textContent(), key)
    assert.deepEqual(await ask(), [status, `HTTP: ${how}`, `Agent: ${how}`])
  }
  for (const [tab, line] of [["HTTP", /^Authorization: Bearer \.\.\.$/m], ["curl", /-H "Authorization: Bearer \$TOKEN"/], ["Agent", /^Authorization: Bearer \.\.\.$/m]]) assert.match(await code(tab), line)

  // JavaScript rounds a number this big, and then it's somebody else's order. We ask about the one that was typed, and show the one that was answered.
  const big = "9007199254740993"
  await page.locator('nav a[href="#find_order"]').click()
  assert(await token.isHidden(), "anyone may look an order up")
  await page.locator("#find_order-id").fill(big)
  assert.deepEqual(await ask(), ["404", "HTTP: NoSuchOrder", "Agent: NoSuchOrder"])
  assert(sent.includes(`GET ${at}/orders/${big} `) && sent.some((each) => each.startsWith(`POST ${at}/mcp `) && each.includes(`"arguments":{"id":${big}}`)), sent.slice(-2).join("\n"))
  const answers = await page.locator(".answer pre").allTextContents()
  assert.equal(answers.length, 3, "one for each hand, and the agent's whole message")
  for (const answer of answers) assert(answer.includes(big), answer)
  assert.match(await page.locator(".verdict").textContent(), /^Both barrels/)
  assert.equal(await code("curl"), `curl -X GET '${at}/orders/${big}'`)
  assert.match(await code("Agent"), /"id": 9007199254740993$/m)
  assert.match(await code("Python"), /orders\/9007199254740993",$/m)
  for (const tab of ["fetch", "Effect"]) assert.match(await code(tab), /^\/\/ Careful: JavaScript rounds [^]+OrderId(\.make)?\(9007199254740993\)/)
  await page.locator("#find_order-id").fill("7")
  for (const tab of ["fetch", "Effect"]) assert.match(await code(tab), /^const /)

  assert.deepEqual(wrong, [])
  console.log("Explorer for orders: ok, with a key that has no scopes and an id above 2^53")
} finally {
  await browser.close()
}
