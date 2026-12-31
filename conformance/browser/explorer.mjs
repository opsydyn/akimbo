// Our own page at /docs, used as a person would, against the live server.
import assert from "node:assert/strict"
import { chromium } from "playwright"

const at = "http://localhost:8096"
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] })
  await page.addInitScript(() => { const Real = window.AudioContext; window.heard = 0; window.AudioContext = class extends Real { constructor(...all) { super(...all); window.heard++ } } })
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
  const ask = async (how = () => send.click()) => {
    await page.locator(".log").evaluate((log) => { for (const each of log.children) each.dataset.old = "1" })
    await how()
    await page.waitForFunction(() => document.querySelector(".log li:first-child:not([data-old])") && !document.querySelector("#akimbo--send[aria-disabled]"))
    return [await page.locator(".status output").textContent(), ...await page.locator(".answer h3 span").allTextContents(), ...await page.locator("form .told").allTextContents()]
  }
  const verdict = page.locator(".verdict"), agree = async (on = "") => { const said = await verdict.textContent(); assert(said.startsWith(`Both barrels agree. ${on}`), said) }
  /** What one of the tabs has to copy: for the operation, or about the whole API on the start page. */
  const code = async (tab, where = ".ask") => { await page.locator(`${where} .tabs button`, { hasText: tab }).click(); return page.locator(`${where} .code pre`).textContent() }

  // It opens on where everything is, and how an agent gets in
  assert.deepEqual(await page.locator(".where code").allTextContents(), [at, `${at}/mcp`, `${at}/openapi.json`])
  assert.equal(await code("Claude Code", ".agents"), `claude mcp add --transport http rooms ${at}/mcp \\\n  --header "Authorization: Bearer $TOKEN"`)
  assert.deepEqual(JSON.parse(await code(".mcp.json", ".agents")), { mcpServers: { rooms: { type: "http", url: `${at}/mcp`, headers: { Authorization: "Bearer ${TOKEN}" } } } })

  // Both hands at once, and every way a closed door can answer
  await pick("close_room", { room: "blue", why: "a leak" })
  await http.click(); assert.equal(await agent.getAttribute("aria-pressed"), "true", "there's always one hand up")
  await http.click()
  assert.equal(await send.textContent(), "Send both")
  assert.match(await page.locator(".ask .told").textContent(), /twice/)
  const untouched = await page.evaluate(() => crypt.beam("command", "stopped", "POST").toDataURL()), beams = new Set([untouched]), beam = async () => beams.add(await page.locator(".beam").first().evaluate((it) => it.toDataURL()))
  for (const [who, on, ...expected] of [
    ["", "Locked. It wants a token.", "401", "HTTP: NotSignedIn", "Agent: NotSignedIn"],
    ["guest", "Your key doesn't fit. It wants staff.", "403", "HTTP: NotAllowed", "Agent: NotAllowed"],
    ["unlucky", "Something died in there: 500.", "500", "HTTP: Unexpected", "Agent: Unexpected"],
    ["staff", "The door opens: 200 in ", "200", "HTTP: it worked", "Agent: it worked"]
  ]) {
    await token.fill(who)
    assert.deepEqual(await ask(), expected)
    await agree(on); await beam()
  }
  await pick("close_room", { why: "" })
  assert.deepEqual((await ask()).slice(0, 3), ["400", "HTTP: Invalid", "Agent: Invalid"]); await beam()
  assert.equal(beams.size, 5, "what became of the door shows over the answer too: a padlock, blood, light, or a shot in the wall")
  assert.equal(await page.locator("#close_room-why + .told").textContent(), "is missing", "a mistake shows at its field")
  assert.equal(await page.locator(".tally output").textContent(), "3/3")
  assert.equal(await page.locator("#close_room .seen").count(), 3)

  assert.match(await page.locator(".ask .code pre").textContent(), /^Authorization: Bearer \.\.\.$/m, "the token isn't on the screen")

  // If the hands disagree, it says so
  for (const said of [{ error: { code: -32000, message: "Sign in first" } }, { result: { content: [], structuredContent: { room: "red", by: "Ada", why: "a leak" } } }]) {
    await page.route(`${at}/mcp`, (route) => route.fulfill({ json: said }))
    await pick("close_room", { why: "a leak" })
    await ask()
    assert.match(await verdict.textContent(), /^The answers differ/)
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
  // The time is the call's own. Drawing a shot takes longer, and that says nothing about the API.
  assert.equal(await page.locator(".time output").textContent(), await page.evaluate(() => String(Math.max(1, Math.round(performance.getEntriesByType("resource").at(-1).duration)))))
  await pick("describe_room", { room: "a b?c%", colour: "Blue" }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])
  assert.equal(JSON.parse(await page.locator(".answer pre").textContent()).name, "a b?c%")
  await pick("move_booking", { id: "7", slot: '{"from":"9"}' }); assert.deepEqual(await ask(), ["400", "HTTP: Invalid", "from must be a whole number, not text", "to is missing"], "in the order they were found")
  await pick("move_booking", { id: "7", slot: '{"from":9,"to":10}' }); assert.deepEqual(await ask(), ["200", "HTTP: it worked"])

  // Something to copy
  assert.match(await code("fetch"), /^const got = await api\.move_booking\(\{ id: BookingId\(7\), slot: \{"from":9,"to":10\} \}\)\n\nmatch\(got, \{[^]+NoSuchBooking:[^]+lost:/)
  assert.equal(await code("Effect"), 'const value = yield* client.api.move_booking({ params: { id: BookingId.make(7) }, payload: { slot: {"from":9,"to":10} } })')
  await pick("cancel_booking", { reason: "it's $HOME" })
  assert.equal(await code("curl"), `curl -X DELETE '${at}/bookings/7?reason=it%27s+%24HOME'`)
  await pick("close_room", { why: "it's $HOME" })
  assert((await code("curl")).endsWith(`-d '{"why":"it'\\''s $HOME"}'`))

  assert.match(await code("Python"), /json=\{"why": "it's \$HOME"\},/)

  // The hall does what the buttons do: you ask by shooting the door you're at. The next one is 240 pixels away.
  const hall = page.locator(".scene canvas"), hint = page.locator(".hint"), is = (name) => assert.match(page.url(), new RegExp(`#${name}$`))
  const shoot = async (doors = 0, down = 0) => { const { width, height } = await hall.boundingBox(); await hall.click({ position: { x: width / 2 + doors * 240, y: height / 2 + down } }) }
  await pick("list_rooms"); const before = called.length
  await shoot(.5); assert.match(await verdict.textContent(), /^You shot the wall/); assert.equal(called.length, before, "a wall doesn't ask")
  assert.deepEqual(await ask(shoot), ["200", "HTTP: it worked", "Agent: it worked"])
  await shoot(1); is("describe_room")
  await page.keyboard.press("ArrowRight"); is("close_room")
  await page.goBack(); is("describe_room"); assert(await page.locator("#describe_room h2").isVisible())
  // A padlock leads to where the token goes. With a key that doesn't fit it stays on.
  await pick("close_room", { room: "blue", why: "a leak" }); await token.fill(""); await shoot(0, 30)
  assert(await token.evaluate((it) => it === document.activeElement)); await token.fill("guest"); await ask(shoot)
  await hall.hover({ position: { x: 1, y: 1 } }); await shoot(0, 30); assert(await token.evaluate((it) => it === document.activeElement)); await token.fill("staff")

  // An id from one answer goes into the next question
  await pick("search_bookings"); await page.locator("[data-fills]").selectOption({ index: 1 }); await ask()
  assert.match(await verdict.textContent(), /You picked up 2 of BookingId\.$/)
  await pick("cancel_booking", { id: "x" }); assert.equal((await ask()).at(-1), "must be a whole number, not text"); await pick("search_bookings")
  await page.locator(".onward button", { hasText: "Cancel a booking" }).click(); is("cancel_booking")
  assert.equal(await page.locator("#cancel_booking form .told").count(), 0, "that was about the old one")
  const picked = await page.locator("#cancel_booking-id").inputValue(); assert.match(picked, /^\d+$/)
  assert.deepEqual(await page.locator("#akimbo--known-BookingId option").evaluateAll((all) => all.map((each) => each.value)).then((all) => all.includes(picked)), true)

  // A link brings along what's filled in, and never the token
  await pick("cancel_booking", { id: "7", reason: "ill & tired?" }); await page.locator(".help button", { hasText: "Copy a link" }).click()
  const link = await page.evaluate(() => navigator.clipboard.readText()), other = await browser.newPage()
  assert.equal(link, `${at}/docs#cancel_booking?id=7&reason=ill+%26+tired%3F`)
  await other.goto(link); assert.deepEqual([await other.locator("#cancel_booking-id").inputValue(), await other.locator("#cancel_booking-reason").inputValue(), await other.locator(".log li").count()], ["7", "ill & tired?", 0], "filled in, but not sent"); await other.close()

  // Keys, finding things by what they take or how they fail, and a call brought back
  assert.deepEqual(await ask(() => page.locator("#cancel_booking-id").press("Enter")), ["200", "HTTP: it worked"], "with two fields too")
  await page.locator("#cancel_booking h2").click()
  await page.keyboard.press("7"); is("close_room")
  await page.keyboard.press("/"); await page.keyboard.type("nosuch"); assert.deepEqual(await page.locator("nav li:visible .why").allTextContents(), Array(3).fill("can fail: NoSuchBooking, No such booking"))
  await page.locator("#akimbo--find").fill("reason"); await page.keyboard.press("Enter"); is("cancel_booking")
  await page.keyboard.press("?"); assert(await page.locator("#akimbo--keys").isVisible()); await page.keyboard.press("Escape"); assert(await page.locator("#akimbo--keys").isHidden())
  await pick("close_room", { why: "" }); await pick("list_rooms"); await page.locator(".log button", { hasText: "NotAllowed" }).click(); is("close_room")
  assert.equal(await page.locator("#close_room-why").inputValue(), "a leak")
  assert.equal(await page.locator(".status output").textContent(), "403")

  // Nobody has to wait for ever
  await page.route(`${at}/bookings/7`, () => {}); await pick("cancel_booking", { id: "7", reason: "" })
  await send.click(); await send.getByText("Give up").waitFor()
  assert.deepEqual(await ask(() => page.keyboard.press("Escape")), ["none", "HTTP: No answer"]); assert.match(await verdict.textContent(), /^You gave up waiting/)
  await page.unroute(`${at}/bookings/7`)

  // It's quiet until somebody wants to hear it
  assert.equal(await page.evaluate(() => window.heard), 0); await page.locator(".loud").click(); assert.equal(await page.evaluate(() => window.heard), 1)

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
  assert(await hall.isHidden() && await page.locator(".face").isHidden() && await page.locator(".loud").isHidden())
  await pick("list_rooms"); await ask(); assert.match(await verdict.textContent(), /^It worked: 200 in \d+ ms\.$/, "in plain words"); assert(await page.locator(".beam").isHidden())

  // On a phone nothing sticks out, and a first tap says what a second would change
  const phone = await browser.newPage({ viewport: { width: 360, height: 700 }, isMobile: true, hasTouch: true }), sent = []
  await phone.goto(`${at}/docs`)
  for (const each of await phone.locator("nav a").evaluateAll((all) => all.map((link) => link.hash))) {
    await phone.evaluate((to) => { location.hash = to }, each); await phone.locator(`section${each}`).waitFor()
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360, each)
  }
  // Loaded again, the browser has the pictures at once. That's another order of events for the hall.
  await phone.goto(`${at}/docs#cancel_booking?id=7`); await phone.reload(); phone.on("request", (request) => sent.push(request.method()))
  await phone.locator(".scene canvas").tap(); assert.equal(await phone.locator(".hint").textContent(), "Tap again to ask over HTTP. It changes something"); assert.deepEqual(sent, [])
  await phone.locator(".scene canvas").tap(); await phone.locator(".answer").waitFor(); assert.deepEqual(sent, ["DELETE"])

  // Someone who asked for less motion gets a hall that holds still, and without script it's all there to read
  const still = await browser.newPage({ reducedMotion: "reduce" }), door = still.locator(".scene canvas"), look = () => door.evaluate((it) => it.toDataURL())
  const light = () => door.evaluate((it) => it.getContext("2d").getImageData(it.width / 2 - 8, it.height * .66, 16, 8).data.reduce((all, each, i) => i % 4 === 3 ? all : all + each, 0))
  await still.goto(`${at}/docs#list_rooms`); await still.waitForTimeout(300); const [first, shut] = [await look(), await light()]; await still.waitForTimeout(500); assert.equal(await look(), first)
  await door.click(); await still.locator(".answer").waitFor(); await still.waitForTimeout(100); assert(await light() > shut * 2, "the door opens, and there's light behind it")
  const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await plain.goto(`${at}/docs`)
  assert.equal(await plain.locator("section:visible").count(), 9)
  console.log("Explorer: ok, with either hand and with both")
} finally {
  await browser.close()
}
