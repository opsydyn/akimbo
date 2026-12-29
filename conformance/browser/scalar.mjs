// Scalar at /docs, for an app that asked for it: rooms with DOCS=scalar.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { chromium } from "playwright"

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  // Its script comes from npm here, so this doesn't lean on the CDN, but the browser still compares the fingerprint.
  const called = [], wrong = []
  page.on("request", (request) => { if (/^http/.test(request.url())) called.push(`${request.method()} ${request.url()}`) })
  page.on("console", (message) => { if (message.type() === "error") wrong.push(message.text()) })
  page.on("pageerror", (error) => wrong.push(error.message))
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.fulfill({
    body: readFileSync(`../../build/scalar-${route.request().url().match(/@([\d.]+)\//)[1]}.js`),
    headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }
  }))
  const docs = "http://localhost:8096"
  await page.goto(`${docs}/docs`)
  await page.getByRole("link", { name: "Look for bookings" }).first().click()
  await page.getByRole("button", { name: "Test Request (query /bookings/search)" }).first().click()
  const [answer] = await Promise.all([page.waitForResponse((each) => each.request().method() === "QUERY"), page.getByRole("button", { name: /^Send/ }).last().click()])
  assert.equal(answer.status(), 200, "Scalar can send a QUERY")
  assert.deepEqual(wrong, [])
  assert.deepEqual(called.filter((each) => !each.includes(`${docs}/`)), [called.find((each) => each.includes("cdn.jsdelivr.net"))], "nothing else is contacted")

  // A command works from our own page, and nothing typed there can be sent elsewhere.
  const tried = await page.evaluate(async () => {
    const forbidden = new Promise((done) => document.addEventListener("securitypolicyviolation", (event) => done(event.effectiveDirective), { once: true }))
    const { status } = await fetch("/bookings/7", { method: "DELETE" })
    await fetch("http://127.0.0.1:8101/").catch(() => {})
    return [status, await forbidden]
  })
  assert.deepEqual(tried, [200, "connect-src"])
  console.log("Scalar: ok, reads our document, asks, and contacts nobody else")
} finally {
  await browser.close()
}
