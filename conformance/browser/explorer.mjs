// Our own page at /docs, used as a person would, against the live server.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const at = "http://localhost:8096"
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const called = [], wrong = []
  page.on("request", (request) => { if (/^http/.test(request.url())) called.push(request.url()) })
  page.on("pageerror", (error) => wrong.push(error.message))
  // The browser reports every 4xx as an error, and we ask for some on purpose. A blocked script or style is worth hearing about.
  page.on("console", (message) => { if (message.type() === "error" && !/^Failed to load resource: the server responded with a status of [45]\d\d/.test(message.text())) wrong.push(message.text()) })
  await page.goto(`${at}/docs`)
  assert.deepEqual(await page.evaluate(async () => { await document.fonts.ready; return [[...document.fonts].map((each) => each.status), [...document.images].every((each) => each.naturalWidth > 0)] }), [["loaded"], true], "its letters and pictures arrive")

  const token = page.locator("#akimbo--token"), send = page.locator("#akimbo--send"), agent = page.locator(".hand.agent"), http = page.locator(".hand.http")
  const pick = async (name, values = {}) => {
    await page.locator(`nav a[href="#${name}"]`).click()
    for (const [field, value] of Object.entries(values)) {
      const it = page.locator(`#${name}-${field}`)
      await (await it.evaluate((each) => each.tagName) === "SELECT" ? it.selectOption(value) : it.fill(value))
    }
  }
  /** Sends what's filled in: the status, how each hand fared, and mistakes shown at a field. */
  const ask = async () => {
    await page.locator(".log").evaluate((log) => { for (const each of log.children) each.dataset.old = "1" })
    await send.click()
    await page.waitForFunction(() => document.querySelector(".log li:first-child:not([data-old])") && !document.querySelector("#akimbo--send[aria-disabled]"))
    return [await page.locator(".status output").textContent(), ...await page.locator(".answer h3 span").allTextContents(), ...await page.locator("form .told").allTextContents()]
  }
  const agree = async () => assert.match(await page.locator(".verdict").textContent(), /^Both barrels/)

  // Both hands at once, and every way a closed door can answer
  await pick("close_room", { room: "blue", why: "a leak" })
  await http.click(); assert.equal(await agent.getAttribute("aria-pressed"), "true", "there's always one hand up")
  await http.click()
  assert.equal(await send.textContent(), "Send both")
  assert.match(await page.locator(".ask .told").textContent(), /twice/)
  for (const [who, ...expected] of [
    ["", "401", "HTTP: NotSignedIn", "Agent: NotSignedIn"],
    ["guest", "403", "HTTP: NotAllowed", "Agent: NotAllowed"],
    ["unlucky", "500", "HTTP: Unexpected", "Agent: Unexpected"],
    ["staff", "200", "HTTP: it worked", "Agent: it worked"]
  ]) {
    await token.fill(who)
    assert.deepEqual(await ask(), expected)
    await agree()
  }
  await pick("close_room", { why: "" })
  assert.deepEqual((await ask()).slice(0, 3), ["400", "HTTP: Invalid", "Agent: Invalid"])
  assert.equal(await page.locator("#close_room-why + .told").textContent(), "is missing", "a mistake shows at its field")
  assert.equal(await page.locator(".tally output").textContent(), "3/3")
  assert.equal(await page.locator("#close_room .seen").count(), 3)

  assert.match(await page.locator(".code pre").textContent(), /^Authorization: Bearer \.\.\.$/m, "the token isn't on the screen")

  // If the hands disagree, it says so
  for (const said of [{ error: { code: -32000, message: "Sign in first" } }, { result: { content: [], structuredContent: { room: "red", by: "Ada", why: "a leak" } } }]) {
    await page.route(`${at}/mcp`, (route) => route.fulfill({ json: said }))
    await pick("close_room", { why: "a leak" })
    await ask()
    assert.match(await page.locator(".verdict").textContent(), /^The answers differ/)
    await page.unroute(`${at}/mcp`)
  }

  // Every other shape of question
  await pick("list_rooms"); assert.deepEqual(await ask(), ["200", "HTTP: it worked", "Agent: it worked"]); await agree()
  await pick("search_bookings"); await page.locator("[data-fills]").selectOption({ index: 1 })
  assert.deepEqual(await ask(), ["200", "HTTP: it worked", "Agent: it worked"]); await agree()
  assert.match(await page.locator(".answer pre").first().textContent(), /2,\s+3/)
  await pick("search_bookings", { all: "{oops" }); const calls = called.length; await send.click(); await page.waitForTimeout(300)
  assert.equal(called.length, calls)
  assert.match(await page.locator("#search_bookings-all + .told").textContent(), /nothing was sent/)
  await pick("search_bookings", { all: '{"ByRoom":{"room":7}}' }); assert.deepEqual(await ask(), ["400", "HTTP: Invalid", "Agent: Invalid", "ByRoom/room must be text, not a number"]); await agree()
  await pick("suggest_room", { people: "4" }); assert.deepEqual(await ask(), ["200", "Agent: it worked"]); assert(await http.isDisabled(), "it has no address")
  await pick("cancel_booking", { id: "404" }); assert.deepEqual(await ask(), ["404", "HTTP: NoSuchBooking"]); assert(await agent.isDisabled(), "agents aren't offered it")
  const row = await page.locator("#cancel_booking tr[data-problem=NoSuchBooking]").elementHandle(), rename = (name) => row.evaluate((it, name) => { it.dataset.problem = name }, name)
  await rename("SKUTaken"); assert.deepEqual(await ask(), ["404", "HTTP: SKUTaken"], "a failure is known by its type, whatever its name"); await rename("NoSuchBooking")
  await pick("cancel_booking", { id: "7", reason: "ill & tired?" }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])
  await pick("find_room", { room: "blue", people: "x", tall: "007" }); assert.deepEqual(await ask(), ["400", "HTTP: Invalid", "must be a whole number, not text", "must be a number, not text"])
  await pick("find_room", { people: "4", tall: "2.5" }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])
  await pick("describe_room", { room: "a b?c%", colour: "Blue" }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])
  assert.equal(JSON.parse(await page.locator(".answer pre").textContent()).name, "a b?c%")
  await pick("move_booking", { id: "7", slot: '{"from":"9"}' }); assert.deepEqual(await ask(), ["400", "HTTP: Invalid", "from must be a whole number, not text", "to is missing"], "in the order they were found")
  await pick("move_booking", { id: "7", slot: '{"from":9,"to":10}' }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])

  // Something to copy
  const code = async (tab) => { await page.locator(".tabs button", { hasText: tab }).click(); return page.locator(".code pre").textContent() }
  assert.match(await code("fetch"), /^const got = await api\.move_booking\(\{ id: BookingId\(7\), slot: \{"from":9,"to":10\} \}\)\n\nmatch\(got, \{[^]+NoSuchBooking:[^]+lost:/)
  assert.equal(await code("Effect"), 'const value = yield* client.api.move_booking({ params: { id: BookingId.make(7) }, payload: { slot: {"from":9,"to":10} } })')
  await pick("cancel_booking", { reason: "it's $HOME" })
  assert.equal(await code("curl"), `curl -X DELETE '${at}/bookings/7?reason=it%27s+%24HOME'`)
  await pick("close_room", { why: "it's $HOME" })
  assert((await code("curl")).endsWith(`-d '{"why":"it'\\''s $HOME"}'`))

  // Keys, a link to one operation, and a call brought back
  await pick("cancel_booking"); await page.locator("#cancel_booking h2").click()
  await page.keyboard.press("8"); assert.match(page.url(), /#close_room$/)
  await page.keyboard.press("/"); await page.keyboard.type("query"); assert.equal(await page.locator("nav li:visible").count(), 1)
  await page.keyboard.press("Enter"); assert.match(page.url(), /#search_bookings$/)
  await page.locator(".log button", { hasText: "NoSuchBooking" }).click()
  assert.equal(await page.locator("#cancel_booking-id").inputValue(), "404")
  assert.equal(await page.locator(".status output").textContent(), "404")

  // A secret stays a secret, and nobody else hears of any of this
  await page.locator(".calm").click()
  assert(!(await page.evaluate(() => JSON.stringify([location.href, { ...localStorage }, { ...sessionStorage }, document.cookie]))).includes("staff"))
  assert.deepEqual(called.filter((each) => !each.startsWith(`${at}/`)), [])
  assert.deepEqual(wrong, [])

  assert.equal(await page.evaluate(async () => {
    const forbidden = new Promise((done) => document.addEventListener("securitypolicyviolation", (event) => done(event.effectiveDirective), { once: true }))
    await fetch("http://127.0.0.1:8101/").catch(() => {})
    return forbidden
  }), "connect-src", "nothing typed here can be sent elsewhere")

  // Calm mode is remembered
  await page.reload()
  assert(await page.locator(".scene").isHidden() && await page.locator(".face").isHidden())

  // On a phone nothing sticks out, and without script it's still there to read
  const phone = await browser.newPage({ viewport: { width: 360, height: 700 }, isMobile: true, hasTouch: true })
  await phone.goto(`${at}/docs#describe_room`)
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360)
  const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await plain.goto(`${at}/docs`)
  assert.equal(await plain.locator("section:visible").count(), 8)
  console.log("Explorer: ok, with either hand and with both")
} finally {
  await browser.close()
}
