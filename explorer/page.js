// The page works as plain reading without this. Here it learns to ask.
const make = (tag, props = {}, ...inside) => { const it = Object.assign(document.createElement(tag), props); it.append(...inside); return it }
const sections = [...document.querySelectorAll("section")], links = [...document.querySelectorAll("nav a")]
const still = matchMedia("(prefers-reduced-motion: reduce)")
const hands = { http: true, agent: false }, seen = new Map(), log = []
let now, tab = "request", calm = false, asking = false

// JavaScript rounds whole numbers above 2^53, and a rounded id is somebody else's. Here a big one keeps every digit, as a BigInt.
// Firefox before 135 and Safari before 18.4 can't do this, and still round.
const fromJson = (text) => JSON.parse(text, (_, value, { source } = {}) => typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(source) ? BigInt(source) : value)
const toJson = (value, indent) => JSON.stringify(value, (_, each) => typeof each === "bigint" ? JSON.rawJSON(each) : each, indent)

// Asking

// Someone may need a token and no scopes, so having no scopes doesn't mean it's open.
const locked = () => now.dataset.locked === "true"
const fields = () => [...now.querySelectorAll("[data-in]")]
const valueOf = (field) => { if (field.dataset.kind !== "json") return field.value; try { return fromJson(field.value) } catch { return field.value } }
const given = (where) => fields().filter((each) => each.value !== "" && (!where || each.dataset.in === where)).map((each) => [each.name, valueOf(each)])
const whole = () => now.querySelector("[data-in=all]")
const everything = () => whole() ? valueOf(whole()) : Object.fromEntries(given())
const overHttp = () => {
  const { method, path } = now.dataset, all = everything()
  const query = new URLSearchParams(given("query").map(([name, value]) => [name, String(value)])).toString()
  const url = path.replace(/{(.+?)}/g, (hole, name) => name in all ? encodeURIComponent(all[name]) : hole) + (query && "?" + query)
  const takesBody = whole() || now.querySelector("[data-in=body]")
  return { method, url, headers: takesBody ? { "Content-Type": "application/json" } : {}, body: whole() ? all : takesBody ? Object.fromEntries(given("body")) : undefined }
}
const MCP = "2026-07-28"
const asAgent = () => ({
  method: "POST", url: "/mcp",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": MCP, "MCP-Method": "tools/call", "MCP-Name": now.id },
  body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: now.id, arguments: everything(), _meta: { "io.modelcontextprotocol/protocolVersion": MCP, "io.modelcontextprotocol/clientCapabilities": {} } } }
})
const token = make("input", { id: "akimbo--token", type: "password", autocomplete: "off", placeholder: "Kept in this page only, never saved" })
const askOne = async ({ method, url, headers, body }) => {
  const began = performance.now()
  try {
    const got = await fetch(url, { method, headers: token.value && locked() ? { ...headers, Authorization: "Bearer " + token.value } : headers, body: body === undefined ? null : toJson(body) })
    const text = await got.text()
    let said = text
    try { said = fromJson(text) } catch { }
    return { status: got.status, said, ms: Math.max(1, Math.round(performance.now() - began)) }
  } catch (error) { return { status: 0, said: error.message, ms: Math.max(1, Math.round(performance.now() - began)) } }
}

// What an answer means, whichever hand it came from

const rows = () => [...now.querySelectorAll("tr[data-problem]")]
const byType = (type) => rows().find((row) => row.dataset.type === type)?.dataset.problem
const read = (hand, { status, said }) => {
  if (!status) return { failed: "No answer", value: said }
  if (hand === "http") return status < 400 ? { value: said } : { failed: byType(said?.type) ?? "Unexpected", value: said }
  if (said?.error) return { failed: rows().find((row) => row.cells[2].textContent === said.error.message)?.dataset.problem ?? "Unexpected", value: said.error }
  const text = said?.result?.content?.[0]?.text
  let value = said?.result?.structuredContent
  if (value === undefined) try { value = fromJson(text) } catch { value = text ?? said }
  return said?.result?.isError ? { failed: byType(value?.type) ?? "Unexpected", value } : { value }
}
const sorted = (value) => Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value
// Agents get no status, and hear of a closed door in fewer words, so a failure counts as the same if its name is.
const same = (a, b) => a.failed || b.failed ? a.failed === b.failed : toJson(sorted(a.value)) === toJson(sorted(b.value))

// Examples to copy

const literal = (value, field, make = "") => (field?.dataset.brand ? `${field.dataset.brand}${make}(${toJson(value)})` : toJson(value))
const object = (names, make) => names.length ? `{ ${names.map((field) => `${field.name}: ${literal(valueOf(field), field, make)}`).join(", ")} }` : ""
const tooBig = (value) => typeof value === "bigint" || typeof value === "object" && value !== null && Object.values(value).some(tooBig)
// Both clients hold numbers as JavaScript does, so there the digits would be lost after all.
const careful = () => tooBig(everything()) ? ["// Careful: JavaScript rounds whole numbers above 2^53, so this sends another one."] : []
const shell = (text) => "'" + text.replaceAll("'", "'\\''") + "'"
const examples = {
  request: () => plainly(now.dataset.path ? overHttp() : asAgent()),
  fetch: () => {
    const ask = whole() ? literal(everything(), whole()) : object(fields().filter((each) => each.value !== ""))
    return [...careful(), `const got = await api.${now.id}(${ask})`, "", "match(got, {", "  ok: (value) => value,", ...rows().map((row) => `  ${row.dataset.problem}: (problem) => problem,`), "  lost: ({ why }) => why", "})"].join("\n")
  },
  effect: () => {
    const part = (name, where) => { const some = fields().filter((each) => each.dataset.in === where && each.value !== ""); return some.length ? [`${name}: ${object(some, ".make")}`] : [] }
    const ask = whole() ? [`payload: ${literal(everything(), whole(), ".make")}`] : [...part("params", "path"), ...part("query", "query"), ...part("payload", "body")]
    return [...careful(), `const value = yield* client.api.${now.id}(${ask.length ? `{ ${ask.join(", ")} }` : ""})`].join("\n")
  },
  curl: () => {
    const { method, url, headers, body } = overHttp()
    return [`curl -X ${method} ${shell(location.origin + url)}`, ...Object.entries(headers).map(([name, value]) => `  -H ${shell(`${name}: ${value}`)}`), ...(locked() ? [`  -H "Authorization: Bearer $TOKEN"`] : []), ...(body === undefined ? [] : [`  -d ${shell(toJson(body))}`])].join(" \\\n")
  },
  agent: () => plainly(asAgent())
}
const plainly = ({ method, url, headers, body }) => [`${method} ${url}`, ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`), ...(locked() ? ["Authorization: Bearer ..."] : []), ...(body === undefined ? [] : ["", toJson(body, 2)])].join("\n")
const names = { request: "HTTP", fetch: "fetch", effect: "Effect", curl: "curl", agent: "Agent" }

// The parts of the page that move from operation to operation

const code = make("pre", { tabIndex: 0 }), copy = make("button", { type: "button", className: "copy", textContent: "Copy" }), sample = make("div", { className: "code" }, code, copy), tabs = make("div", { className: "tabs" })
copy.onclick = async () => { try { await navigator.clipboard.writeText(code.textContent); copy.textContent = "Copied" } catch { getSelection().selectAllChildren(code); copy.textContent = "Selected" } setTimeout(() => copy.textContent = "Copy", 1500) }
const key = make("label", { htmlFor: "akimbo--token" }, "Your token ", token)
const twice = make("p", { className: "told", textContent: "This changes something, and with both hands it happens twice." })
const canvas = make("canvas", { width: 400, height: 140 }), scene = make("div", { className: "scene" }, canvas)
canvas.setAttribute("aria-hidden", "true")
const verdict = make("p", { className: "verdict" }), answers = make("div", { className: "answers" }), told = make("div", {}, verdict, answers)
told.setAttribute("role", "status")
const last = make("ul", { className: "log" }), lately = make("div", { hidden: true }, make("h3", { textContent: "Lately" }), last)

const gun = new Image(); gun.alt = ""; gun.src = "@GUN@"
gun.onload = () => paint()
const hand = (name, label) => { const it = make("button", { type: "button", className: "hand " + name }, gun.cloneNode(), make("span", { textContent: label })); it.onclick = () => { hands[name] = !hands[name]; if (!hands.http && !hands.agent) hands[name === "http" ? "agent" : "http"] = true; if (!can("http") || !can("agent")) hands[can("http") ? "http" : "agent"] = true; refresh() }; return it }
const buttons = { http: hand("http", "HTTP"), agent: hand("agent", "Agent") }
const send = make("button", { type: "button", id: "akimbo--send", textContent: "Send", title: "Ctrl or Cmd and Enter" })
const cell = (className, label) => { const value = make("output", { textContent: "–" }); return { value, it: make("div", { className: "cell " + className }, value, make("span", { textContent: label })) } }
const status = cell("status", "Status"), time = cell("time", "ms"), tally = cell("tally", "Fails seen")
const face = make("canvas", { width: 19, height: 19 }); face.style.cssText = "width:76px;height:76px"; face.setAttribute("aria-hidden", "true")
const lock = make("button", { type: "button", className: "cell key" }), bar = make("div", { id: "akimbo--bar" }, status.it, time.it, buttons.http, send, buttons.agent, make("div", { className: "cell face" }, face), tally.it, lock)
bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Ask")
lock.onclick = () => { if (locked()) { token.focus(); token.scrollIntoView({ block: "center" }) } }

const can = (name) => name === "http" ? !!now.dataset.path : now.dataset.tool === "true"
const using = () => ["http", "agent"].filter((name) => can(name) && (hands[name] || !can(name === "http" ? "agent" : "http")))

const refresh = () => {
  for (const name of ["http", "agent"]) { buttons[name].disabled = !can(name); buttons[name].setAttribute("aria-pressed", using().includes(name)); buttons[name].title = can(name) ? "" : name === "http" ? "This has no address" : "Agents aren't offered this" }
  const both = using().length === 2
  send.textContent = both ? "Send both" : "Send"
  twice.hidden = !both || now.dataset.command !== "true"
  const open = Object.keys(examples).filter((name) => name === "agent" ? can("agent") : can("http"))
  if (!open.includes(tab)) tab = open[0]
  tabs.replaceChildren(...open.map((name) => { const it = make("button", { type: "button", textContent: names[name] }); it.setAttribute("aria-pressed", name === tab); it.onclick = () => { tab = name; refresh(); tabs.querySelector("[aria-pressed=true]").focus() }; return it }))
  code.textContent = examples[tab]()
  const { scopes } = now.dataset
  lock.replaceChildren(make("strong", { textContent: !locked() ? "Open" : token.value ? "Held" : "None" }), make("span", { textContent: !locked() ? "No key" : scopes ? "Key: " + scopes : "Key" }))
  tally.value.textContent = `${seen.get(now.id)?.size ?? 0}/${rows().length}`
  for (const row of rows()) if (seen.get(now.id)?.has(row.dataset.problem) && !row.querySelector(".seen")) row.cells[1].append(make("span", { className: "seen", textContent: "Seen" }))
  if (!stage.busy) { stage.locked = locked() && !token.value; paint() }
}

const show = (id, { focus = false } = {}) => {
  const next = sections.find((each) => each.id === id) ?? sections[0]
  if (next === now) return
  const first = !now
  now = next
  const findable = "onbeforematch" in document.body
  for (const each of sections) if (each === now) each.removeAttribute("hidden"); else each.setAttribute("hidden", findable ? "until-found" : "")
  links.forEach((link) => link.hash === "#" + now.id ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current"))
  const listed = links.find((link) => link.hash === "#" + now.id), row = listed.closest("ol")
  row.scrollLeft = listed.parentNode.offsetLeft - row.offsetLeft - 20
  if (!first) links.find((link) => link.hash === "#" + now.id)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  if (!now.querySelector(".head")) {
    const children = [...now.children], at = children.findIndex((each) => each.tagName === "FORM")
    const head = make("div", { className: "head" }, ...children.slice(0, at)), got = make("div", { className: "got" }, ...children.slice(at + 1)), ask = make("div", { className: "ask" }, children[at])
    now.append(make("div", { className: "left" }, head, ask), make("div", { className: "right" }, got))
  }
  now.querySelector(".right").prepend(scene)
  if (locked()) now.querySelector(".head").append(key)
  now.querySelector(".ask").append(twice, tabs, sample)
  now.querySelector(".got").prepend(told); now.querySelector(".got").append(lately)
  verdict.textContent = "Nothing asked yet. The answer lands here."; verdict.hidden = false; answers.replaceChildren(); clearWrong(); rows().forEach((row) => row.classList.remove("now"))
  status.value.textContent = time.value.textContent = "–"; status.it.classList.remove("bad")
  Object.assign(stage, { open: 0, drip: 0, thud: 0, mood: "calm", kick: 0, shot: false, busy: false })
  if (focus) { const h2 = now.querySelector("h2"); h2.tabIndex = -1; h2.focus({ preventScroll: true }); scrollTo({ top: innerWidth < 1024 ? now.offsetTop - 12 : 0 }) }
  refresh()
}

// Mistakes the server names are shown at the field

const clearWrong = () => { document.querySelectorAll(".wrong").forEach((each) => { each.classList.remove("wrong"); each.removeAttribute("aria-invalid") }); document.querySelectorAll("form .told").forEach((each) => each.remove()) }
const isJson = (text) => { try { JSON.parse(text); return true } catch { return false } }
const mark = (field, why) => { field.classList.add("wrong"); field.setAttribute("aria-invalid", "true"); field.after(make("p", { className: "told", textContent: why })) }
// "#/lines/1/count" is 1/count in the field called lines. RFC 6901 writes "/" as ~1 and "~" as ~0.
const stepsOf = (pointer) => pointer.split("/").slice(1).map((step) => decodeURIComponent(step).replaceAll("~1", "/").replaceAll("~0", "~"))
const blame = (value) => {
  // Each goes right under its field, so the last one goes first.
  for (const { detail = "", pointer = "" } of [...value?.errors ?? []].reverse()) {
    const steps = stepsOf(pointer), field = whole() ?? fields().find((each) => each.name === steps[0])
    if (field) mark(field, `${steps.slice(whole() ? 0 : 1).join("/")} ${detail}`.trim())
  }
}

const ask = async () => {
  if (asking) return
  asking = true
  clearWrong()
  // A number that isn't one goes to the server, which says so. Broken JSON would arrive as text and mean something else.
  const broken = fields().find((each) => each.tagName === "TEXTAREA" && each.value !== "" && !isJson(each.value))
  if (broken) { mark(broken, "This isn't JSON yet, so nothing was sent."); broken.focus(); return void (asking = false) }
  const used = using(), at = now
  send.setAttribute("aria-disabled", "true")
  const shot = fire(used)
  const got = await Promise.all(used.map(async (name) => { const raw = await askOne(name === "http" ? overHttp() : asAgent()); return { name, raw, ...read(name, raw) } }))
  await shot
  asking = false; send.removeAttribute("aria-disabled")
  if (at !== now) return
  tell(got)
  log.unshift({ id: now.id, when: new Date(), got, form: fields().map((each) => each.value) }); log.length = Math.min(log.length, 8)
  lately.hidden = false
  last.replaceChildren(...log.map((one) => { const { raw, failed } = one.got[0], it = make("button", { type: "button", title: "Bring this back" }, make("time", { textContent: one.when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) }), make("span", { textContent: one.id }), make("b", { className: failed ? "bad" : "", textContent: failed ?? raw.status }), make("i", { textContent: one.got.map((each) => names[each.name === "http" ? "request" : "agent"]).join(" and ") })); it.onclick = () => { location.hash = one.id; show(one.id); fields().forEach((each, i) => each.value = one.form[i]); tell(one.got); refresh() }; return make("li", {}, it) }))
  if (innerWidth < 1024) told.scrollIntoView({ block: "start", behavior: still.matches ? "auto" : "smooth" })
}
const tell = (got) => {
  const worst = got.find((each) => each.failed) ?? got[0]
  verdict.textContent = got.length < 2 ? "" : same(got[0], got[1]) ? "Both barrels, one answer: HTTP and agents agree." : now.dataset.command === "true" ? "The answers differ. That can be right for something that changes each time." : "The answers differ. HTTP and agents should agree here, so this is worth a look."
  verdict.hidden = got.length < 2
  answers.replaceChildren(...got.map(({ name, raw, failed, value }) => {
    const it = make("div", { className: "answer" + (failed ? " bad" : "") }, make("h3", {}, make("span", { textContent: `${name === "http" ? "HTTP" : "Agent"}: ${failed ?? "it worked"}` }), make("small", { textContent: `${raw.status || "no status"}, ${raw.ms} ms` })), make("pre", { tabIndex: 0, textContent: typeof value === "string" ? value : toJson(value, 2) }))
    if (name === "agent") it.append(make("details", {}, make("summary", { textContent: "The whole message" }), make("pre", { textContent: toJson(raw.said, 2) })))
    return it
  }))
  status.value.textContent = worst.raw.status || "none"; time.value.textContent = worst.raw.ms; status.it.classList.toggle("bad", !!worst.failed)
  if (!seen.has(now.id)) seen.set(now.id, new Set())
  for (const row of rows()) { const hit = got.some((each) => each.failed === row.dataset.problem); row.classList.toggle("now", hit); if (hit) seen.get(now.id).add(row.dataset.problem) }
  blame(got.find((each) => each.failed === "Invalid")?.value)
  const broke = worst.raw.status >= 500 || !worst.raw.status
  Object.assign(stage, { mood: broke ? "broken" : worst.failed ? "hurt" : "glad", locked: worst.failed === "NotSignedIn" || worst.failed === "NotAllowed" })
  refresh()
  act(worst.failed ? broke ? "drip" : "thud" : "open")
}

// The scene: a door for each operation, and a gun for each hand

const stage = { open: 0, thud: 0, drip: 0, kick: 0, shot: false, firing: [], locked: false, mood: "calm", tick: 0, busy: false }
const pen = canvas.getContext("2d")
pen.scale(2, 2); pen.imageSmoothingEnabled = false
const look = face.getContext("2d")
const box = (to, color, x, y, w, h) => { to.fillStyle = color; to.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)) }
const chance = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const paint = () => { if (!calm) { paintScene(); paintFace() } }
const paintScene = () => {
  const flicker = stage.tick % 2, shake = stage.thud ? (stage.thud % 2 ? 1 : -1) : 0
  box(pen, "#120b09", 0, 0, 200, 70)
  for (let row = 0; row < 8; row++) for (let i = -1; i < 14; i++) {
    const x = i * 16 + (row % 2) * 8, near = Math.min(Math.abs(x + 8 - 42), Math.abs(x + 8 - 158)) + Math.abs(row * 7 - 20)
    const light = Math.max(0, 1 - near / (56 + flicker * 5)), c = chance(row * 31 + i)
    box(pen, `rgb(${46 + light * 92 + c * 10 | 0},${35 + light * 48 + c * 8 | 0},${31 + light * 22 + c * 7 | 0})`, x, row * 7, 15, 6)
  }
  box(pen, "#1c120f", 0, 56, 200, 14); for (let i = 0; i < 26; i++) box(pen, "#2d1f1a", i * 8 + chance(i) * 5, 58 + chance(i + 50) * 11, 5, 1)
  for (const x of [40, 156]) { box(pen, "#6b4a2a", x, 24, 4, 11); box(pen, "#2a1a10", x - 1, 23, 6, 2); box(pen, "#c8321c", x - 1, 14 + flicker, 6, 9 - flicker); box(pen, "#f39a2d", x, 15 + (1 - flicker), 4, 7); box(pen, "#ffe9a3", x + 1, 19, 2, 3) }
  // The doorway, what's behind it, and the door that slides up
  box(pen, "#8a7c6c", 74, 4, 52, 54); box(pen, "#55493e", 77, 7, 46, 51); box(pen, stage.open ? "#ffe2a0" : "#120b09", 80, 10, 40, 48)
  if (stage.open) { box(pen, "#fff6dc", 88, 18, 24, 40); if (stage.open > .6) box(pen, "#5a4326", 80, 58, 40, 4) }
  const lift = Math.round(stage.open * 44), tall = 48 - lift
  for (let i = 0; i < 5; i++) { box(pen, i % 2 ? "#6e3f1e" : "#7d4a25", 80 + i * 8 + shake, 10, 7, tall); box(pen, "#3a1f0f", 87 + i * 8 + shake, 10, 1, tall) }
  for (const y of [18, 44]) if (y - lift > 10) { box(pen, "#3c3a3a", 80 + shake, y - lift, 40, 4); box(pen, "#8f8a86", 83 + shake, y - lift + 1, 2, 2); box(pen, "#8f8a86", 115 + shake, y - lift + 1, 2, 2) }
  if (stage.locked && !stage.open) { box(pen, "#3a1f0f", 93 + shake, 25, 14, 17); box(pen, "#e9b44c", 94 + shake, 30, 12, 11); box(pen, "#e9b44c", 96 + shake, 26, 2, 4); box(pen, "#e9b44c", 102 + shake, 26, 2, 4); box(pen, "#e9b44c", 96 + shake, 25, 8, 2); box(pen, "#3a1f0f", 99 + shake, 33, 2, 5) }
  if (stage.drip) for (let i = 0; i < 11; i++) { const long = Math.min(stage.drip, 6 + chance(i + 7) * 44); box(pen, "#8d0f15", 75 + i * 4.7, 4, 4, long); box(pen, "#d42a2a", 76 + i * 4.7, 4, 1, long - 2) }
  if (stage.shot) for (let i = 0; i < 14; i++) box(pen, "#120b09", 84 + chance(i * 3) * 31, 14 + chance(i * 5 + 1) * 36, 2, 2)
  for (const name of ["http", "agent"]) if (now && can(name)) hold(name, using().includes(name), stage.firing.includes(name) ? stage.kick : 0)
}
const hold = (name, ready, kick) => {
  // One gun, drawn on the left. The other is its mirror image.
  pen.save()
  if (name === "agent") { pen.translate(200, 0); pen.scale(-1, 1) }
  if (!ready) pen.filter = "brightness(.45)"
  const x = 15 - kick * 5, y = (ready ? 23 : 47) + kick * 9
  if (gun.complete) pen.drawImage(gun, x, y, 65, 119)
  if (kick > .3) for (const [color, size] of [["#d8401c", 24], ["#f39a2d", 17], ["#fff3c4", 9]]) { const at = [x + 60, y + 3], r = size * kick; box(pen, color, at[0] - r / 2, at[1] - r / 2, r, r); box(pen, color, at[0] - r, at[1] - 2, r * 2, 4); box(pen, color, at[0] - 2, at[1] - r, 4, r * 2) }
  pen.restore()
}
const paintFace = () => {
  const { mood } = stage, bone = "#eadcc0", dark = "#17100d", mid = "#b5a284"
  look.clearRect(0, 0, 19, 19)
  box(look, bone, 5, 1, 9, 1); box(look, bone, 3, 2, 13, 2); box(look, bone, 2, 4, 15, 6); box(look, bone, 3, 10, 13, 2); box(look, mid, 15, 4, 2, 6); box(look, mid, 13, 2, 3, 2)
  const jaw = mood === "broken" ? 3 : mood === "glad" ? 1 : 0
  box(look, bone, 5, 12, 9, 2); box(look, dark, 5, 14, 9, jaw); box(look, mid, 5, 14 + jaw, 9, 2)
  for (const x of [6, 8, 10, 12]) { box(look, dark, x, 12, 1, 2); box(look, dark, x, 14 + jaw, 1, 1) }
  if (mood === "hurt") { box(look, dark, 4, 7, 4, 1); box(look, dark, 11, 7, 4, 1); box(look, dark, 4, 6, 1, 1); box(look, dark, 14, 6, 1, 1) } else { box(look, dark, 4, 5, 4, 4); box(look, dark, 11, 5, 4, 4) }
  const glance = using().length === 2 ? 0 : using()[0] === "http" ? -1 : 1
  if (mood !== "hurt" && mood !== "broken") { box(look, mood === "glad" ? "#e9b44c" : "#d42a2a", 5.5 + glance, 6, 2, 2); box(look, mood === "glad" ? "#e9b44c" : "#d42a2a", 12 + glance, 6, 2, 2) }
  box(look, dark, 9, 9, 1, 2)
  if (mood === "broken") { box(look, "#b3151d", 4, 9, 2, 5); box(look, "#b3151d", 13, 9, 1, 7) }
}
const frames = (count, each) => new Promise((done) => {
  if (calm || still.matches || document.hidden) { each(1, count); return done() }
  let i = 0
  const step = () => { i++; each(i / count, i); paint(); i < count ? setTimeout(step, 33) : done() }
  step()
})
const fire = async (used) => {
  Object.assign(stage, { busy: true, open: 0, drip: 0, shot: false, firing: used })
  await frames(7, (part) => stage.kick = 1 - part)
}
const act = async (what) => {
  stage.busy = true; stage.shot = what !== "open"
  if (what === "open") await frames(9, (part) => stage.open = part)
  if (what === "thud") await frames(7, (part, i) => stage.thud = part === 1 ? 0 : i)
  if (what === "drip") await frames(24, (part) => stage.drip = part * 50)
  stage.busy = false; stage.thud = 0; paint()
}
setInterval(() => { if (!calm && !still.matches && !document.hidden && !stage.busy) { stage.tick++; paintScene() } }, 260)

// Finding your way

links.forEach((link, i) => { if (i < 9) link.dataset.key = i + 1; else link.dataset.key = "" })
const find = document.getElementById("akimbo--find")
find.placeholder = "Name, path or method"
find.oninput = () => links.forEach((link) => { const at = document.querySelector(link.hash); link.parentNode.hidden = !(link.textContent + " " + at.id + " " + at.dataset.path).toLowerCase().includes(find.value.trim().toLowerCase()) })
find.onkeydown = (event) => { if (event.key === "Enter") links.find((link) => !link.parentNode.hidden)?.click() }
const quiet = make("button", { type: "button", className: "calm" })
quiet.onclick = () => settle(!calm)
const settle = (to) => { calm = to; document.body.classList.toggle("calmly", calm); quiet.textContent = calm ? "Bring back the crypt" : "Calm mode"; try { localStorage.setItem("akimbo-calm", calm ? "1" : "") } catch { } paint() }
document.querySelector("header").append(quiet, make("p", { className: "keys", innerHTML: "<kbd>1</kbd> to <kbd>9</kbd> pick, <kbd>/</kbd> finds, <kbd>Q</kbd> swaps hands, <kbd>Ctrl</kbd> or <kbd>Cmd</kbd> + <kbd>Enter</kbd> sends" }))
addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); return void ask() }
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches("input, select, textarea")) return
  if (event.key === "/") { event.preventDefault(); find.focus() }
  if (event.key === "q" && can("http") && can("agent")) { [hands.http, hands.agent] = hands.http && hands.agent ? [true, false] : hands.http ? [false, true] : [true, true]; refresh() }
  if (/^[1-9]$/.test(event.key)) links[event.key - 1]?.click()
})
document.addEventListener("input", (event) => { if (event.target.dataset.fills) document.getElementById(event.target.dataset.fills).value = event.target.value; refresh() })
document.addEventListener("submit", (event) => { event.preventDefault(); ask() })
document.addEventListener("beforematch", (event) => { const at = event.target.closest("section"); if (at) { history.replaceState(null, "", "#" + at.id); show(at.id) } })
addEventListener("hashchange", () => show(location.hash.slice(1), { focus: true }))
send.onclick = ask
document.body.append(bar)
let kept = ""
try { kept = localStorage.getItem("akimbo-calm") } catch { }
show(location.hash.slice(1))
settle(!!kept)
