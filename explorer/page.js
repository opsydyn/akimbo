// The page works as plain reading without this. Here it learns to ask. The hall, the skull and the sounds are in crypt.js, which comes first in the same file.
const { hall, beam, skull, noises, still } = crypt
const make = (tag, props = {}, ...inside) => { const it = Object.assign(document.createElement(tag), props); it.append(...inside); return it }
const start = document.getElementById("akimbo--start"), sections = [...document.querySelectorAll("section[data-path]")], links = [...document.querySelectorAll("nav li a")]
const hands = { http: true, agent: false }, HANDS = { http: "HTTP", agent: "Agent" }, seen = new Map(), opened = new Set(), latest = new Map(), refused = new Map(), log = []
// The same width at which page.css puts the list beside the page instead of above it
const wide = matchMedia("(min-width: 64rem)")
let now, asking, calm = false
document.documentElement.classList.add("asks")

// JavaScript rounds whole numbers above 2^53, and a rounded id is somebody else's. Here a big one keeps every digit, as a BigInt.
// Firefox before 135 and Safari before 18.4 can't do this, and still round.
const fromJson = (text) => JSON.parse(text, (_, value, { source } = {}) => typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(source) ? BigInt(source) : value)
const toJson = (value, indent) => JSON.stringify(value, (_, each) => typeof each === "bigint" ? JSON.rawJSON(each) : each, indent)
const isJson = (text) => { try { JSON.parse(text); return true } catch { return false } }

// Asking

// Someone may need a token and no scopes, so having no scopes doesn't mean it's open.
const locked = (at = now) => at.dataset.locked === "true"
const titleOf = (at) => at.querySelector("h2").textContent.replace(/\.$/, "")
const fields = (at = now) => [...at.querySelectorAll("[data-in]")]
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
const askOne = async ({ method, url, headers, body }, signal) => {
  // The browser notes how long each call takes. Our own clock would count drawing the shot too, which takes longer than most answers.
  performance.clearResourceTimings()
  const began = performance.now(), took = () => Math.max(1, Math.round(performance.getEntriesByName(new URL(url, location).href).at(-1)?.duration ?? performance.now() - began))
  try {
    const got = await fetch(url, { method, signal, headers: token.value && locked() ? { ...headers, Authorization: "Bearer " + token.value } : headers, body: body === undefined ? null : toJson(body) })
    const text = await got.text()
    let said = text
    try { said = fromJson(text) } catch { }
    return { status: got.status, words: got.statusText, headers: [...got.headers], size: new Blob([text]).size, said, ms: took() }
  } catch (error) { return { status: 0, stopped: signal.aborted, headers: [], size: 0, said: signal.aborted ? "You gave up waiting. The server may still have done it." : error.message, ms: took() } }
}

// What an answer means, whichever hand it came from

const rows = (at = now) => [...at.querySelectorAll("tr[data-problem]")]
const read = (hand, { status, said }, at) => {
  const byType = (type) => rows(at).find((row) => row.dataset.type === type)?.dataset.problem ?? "Unexpected"
  if (!status) return { failed: "No answer", value: said }
  if (hand === "http") return status < 400 ? { value: said } : { failed: byType(said?.type), value: said }
  if (said?.error) return { failed: rows(at).find((row) => row.dataset.title === said.error.message)?.dataset.problem ?? "Unexpected", value: said.error }
  const text = said?.result?.content?.[0]?.text
  let value = said?.result?.structuredContent
  if (value === undefined) try { value = fromJson(text) } catch { value = text ?? said }
  return said?.result?.isError ? { failed: byType(value?.type), value } : { value }
}
/** Where two answers differ, as pointers. The order of an object's fields means nothing. */
const differences = (a, b, at = "") => {
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return a === b ? [] : [at || "/"]
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => key in a && key in b ? differences(a[key], b[key], `${at}/${key}`) : [`${at}/${key}`])
}
/** A failure's own status says more than an agent's reply, which is always 200. */
const statusOf = ({ raw, failed }) => Number(rows().find((row) => row.dataset.problem === failed)?.cells[0].textContent) || raw.status
/** What it does to the door. */
const outcomeOf = (one) => {
  const { raw, failed } = one, status = statusOf(one)
  if (!raw.status) return raw.stopped ? "stopped" : "dark"
  if (!failed) return "open"
  if (failed === "Invalid") return "wide"
  return status >= 500 ? "broken" : status === 401 || status === 403 ? "locked" : status === 404 ? "nothing" : "held"
}
/** The same news twice: as it looks in the hall, and plainly for calm mode. */
const inWords = (one) => {
  const { raw, failed, value } = one
  const why = value?.title ?? value?.message ?? failed, wrong = value?.errors?.length ?? 1, right = `${wrong === 1 ? "One thing" : `${wrong} things`} to put right in the form.`, wants = now.dataset.scopes || "someone else"
  return {
    open: [`The door opens: ${raw.status} in ${raw.ms} ms.`, `It worked: ${raw.status} in ${raw.ms} ms.`],
    nothing: [`Bricked up. ${why}.`, `${why}.`],
    held: [`The door holds. ${why}.`, `Refused. ${why}.`],
    locked: failed === "NotSignedIn" ? token.value ? ["Nobody here knows that key.", "The server doesn't accept this token."] : ["Locked. It wants a token.", "It needs a token."] : failed === "NotAllowed" ? [`Your key doesn't fit. It wants ${wants}.`, `This token isn't enough. It needs ${wants}.`] : [`Your key doesn't fit. ${why}.`, `Refused. ${why}.`],
    wide: [`Wide of the door. ${right}`, `The request was wrong. ${right}`],
    broken: [`Something died in there: ${raw.status}. That's the server's fault, not yours.`, `The server broke: ${raw.status}.`],
    dark: ["The torches went out. Nobody answered, so is the server running?", "No answer. Is the server running?"],
    stopped: ["You gave up waiting. The server may still have done it.", "You gave up waiting. The server may still have done it."]
  }[outcomeOf(one)]
}

// Values with a name of their own. The table knows which operations give one and which want one, so an id from one answer can go into the next question.

const known = new Map(), lists = new Map()
for (const field of document.querySelectorAll("input[data-brand]")) {
  const { brand } = field.dataset
  if (!lists.has(brand)) lists.set(brand, make("datalist", { id: "akimbo--known-" + brand }))
  field.setAttribute("list", lists.get(brand).id)
}
const reach = (value, [step, ...rest]) => step === undefined ? value === null || typeof value === "object" ? [] : [value] : value === null || typeof value !== "object" ? [] : step === "*" ? Object.values(value).flatMap((each) => reach(each, rest)) : step in value ? reach(value[step], rest) : []
/** Keeps them for later, and says which another operation could use now. */
const pickUp = (value) => Object.entries(JSON.parse(now.querySelector("[data-named]").dataset.named)).flatMap(([pointer, brand]) => {
  const got = [...new Set(reach(value, stepsOf(pointer)).map(String))], takers = sections.filter((each) => each !== now && each.querySelector(`input[data-brand="${brand}"]`))
  if (!got.length || !lists.has(brand)) return []
  known.set(brand, [...new Set([...got, ...known.get(brand) ?? []])].slice(0, 50))
  lists.get(brand).replaceChildren(...known.get(brand).map((each) => make("option", { value: each })))
  return takers.length ? [{ brand, got, takers }] : []
})

// Examples to copy

const literal = (value, field, make = "") => (field?.dataset.brand ? `${field.dataset.brand}${make}(${toJson(value)})` : toJson(value))
const object = (names, make) => names.length ? `{ ${names.map((field) => `${field.name}: ${literal(valueOf(field), field, make)}`).join(", ")} }` : ""
const tooBig = (value) => typeof value === "bigint" || typeof value === "object" && value !== null && Object.values(value).some(tooBig)
// Both clients hold numbers as JavaScript does, so there the digits would be lost after all.
const careful = () => tooBig(everything()) ? ["// Careful: JavaScript rounds whole numbers above 2^53, so this sends another one."] : []
const shell = (text) => "'" + text.replaceAll("'", "'\\''") + "'"
const python = (value) => value === null ? "None" : typeof value === "boolean" ? value ? "True" : "False" : Array.isArray(value) ? `[${value.map(python).join(", ")}]` : typeof value === "object" ? `{${Object.entries(value).map(([key, each]) => `${JSON.stringify(key)}: ${python(each)}`).join(", ")}}` : toJson(value)
const plainly = ({ method, url, headers, body }) => [`${method} ${url}`, ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`), ...(locked() ? ["Authorization: Bearer ..."] : []), ...(body === undefined ? [] : ["", toJson(body, 2)])].join("\n")
const examples = {
  HTTP: () => plainly(overHttp()),
  curl: () => {
    const { method, url, headers, body } = overHttp()
    return [`curl -X ${method} ${shell(location.origin + url)}`, ...Object.entries(headers).map(([name, value]) => `  -H ${shell(`${name}: ${value}`)}`), ...(locked() ? [`  -H "Authorization: Bearer $TOKEN"`] : []), ...(body === undefined ? [] : [`  -d ${shell(toJson(body))}`])].join(" \\\n")
  },
  fetch: () => {
    const ask = whole() ? literal(everything(), whole()) : object(fields().filter((each) => each.value !== ""))
    return [...careful(), `const got = await api.${now.id}(${ask})`, "", "match(got, {", "  ok: (value) => value,", ...rows().map((row) => `  ${row.dataset.problem}: (problem) => problem,`), "  lost: ({ why }) => why", "})"].join("\n")
  },
  Effect: () => {
    const part = (name, where) => { const some = fields().filter((each) => each.dataset.in === where && each.value !== ""); return some.length ? [`${name}: ${object(some, ".make")}`] : [] }
    const ask = whole() ? [`payload: ${literal(everything(), whole(), ".make")}`] : [...part("params", "path"), ...part("query", "query"), ...part("payload", "body")]
    return [...careful(), `const value = yield* client.api.${now.id}(${ask.length ? `{ ${ask.join(", ")} }` : ""})`].join("\n")
  },
  Python: () => {
    const { method, url, body } = overHttp()
    return [...(locked() ? ["import os"] : []), "import requests", "", "got = requests.request(", `    ${JSON.stringify(method)}, ${JSON.stringify(location.origin + url)},`, ...(locked() ? [`    headers={"Authorization": f"Bearer {os.environ['TOKEN']}"},`] : []), ...(body === undefined ? [] : [`    json=${python(body)},`]), ")", "print(got.status_code, got.json())"].join("\n")
  },
  Agent: () => plainly(asAgent())
}

/** Colours for anything on this page that looks like code: JSON, a type, a request or a command. */
const TOKENS = /(?<note>(?:^|\s)\/\/.*)|(?<name>"(?:[^"\\]|\\.)*"(?=\s*:)|\b[\w-]+\??(?=: ))|(?<text>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(?<number>\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(?<word>\b(?:true|false|null|True|False|None|const|await|yield|import|GET|POST|PUT|PATCH|DELETE|QUERY)\b)|(?<type>\b(?:string|number|boolean|unknown|Array|[A-Z][a-z]\w*)\b)/gm
const colour = (to, text) => {
  // Long enough that nobody would read it for its colours
  if (text.length > 60_000) return void (to.textContent = text)
  const out = []
  let from = 0
  for (const it of text.matchAll(TOKENS)) { out.push(text.slice(from, it.index), make("span", { className: "c-" + Object.keys(it.groups).find((each) => it.groups[each] !== undefined), textContent: it[0] })); from = it.index + it[0].length }
  to.replaceChildren(...out, text.slice(from))
}
const copier = (from) => {
  const it = make("button", { type: "button", className: "copy", textContent: "Copy" })
  it.onclick = async () => { try { await navigator.clipboard.writeText(from.textContent); it.textContent = "Copied" } catch { getSelection().selectAllChildren(from); it.textContent = "Selected" } setTimeout(() => it.textContent = "Copy", 1500) }
  return it
}
/** Something to copy, in more ways than one. Each way has a name and a function that writes it. */
const samples = (ways) => {
  const code = make("pre", { tabIndex: 0 }), tabs = make("div", { className: "tabs" })
  let chosen
  const show = () => {
    const open = ways(), picked = open.find(([name]) => name === chosen) ?? open[0]
    tabs.replaceChildren(...open.map(([name]) => {
      const it = make("button", { type: "button", textContent: name })
      it.setAttribute("aria-pressed", name === picked[0])
      it.onclick = () => { chosen = name; show(); tabs.querySelector("[aria-pressed=true]").focus() }
      return it
    }))
    colour(code, picked[1]())
  }
  return { parts: [tabs, make("div", { className: "code" }, code, copier(code))], show }
}

// The hall, and what the player does in it

const gun = new Image(); gun.alt = ""; gun.src = "@GUN@"
const noise = noises(), face = skull()
const verdict = make("p", { className: "verdict" }), hint = make("p", { className: "hint" })
verdict.setAttribute("role", "status"); hint.setAttribute("aria-hidden", "true")
let said = ["", ""], found = ""
/** Some news, how to put it in calm mode if that's different, and what else came with it. */
const say = (text, how = "", plain = text, more = "") => { said = [text, plain]; found = more; verdict.className = `verdict ${how}`; speak(); suggest("") }
const speak = () => verdict.replaceChildren(said[calm ? 1 : 0], ...(found && !calm ? [make("span", { className: "found", textContent: ` ${found}` })] : []))
const suggest = (text) => { hint.textContent = text; scene.classList.toggle("hinting", !!text) }
let pointed = "", warned
const view = hall({
  // The hall only knows capitals and digits.
  title: document.querySelector("h1").textContent.normalize("NFD").toUpperCase().replace(/\p{M}/gu, "").replace(/[^A-Z0-9]+/g, " ").trim() || "API", gun, sound: noise.play,
  rooms: sections.map(({ id, dataset }) => ({ name: id.replaceAll("_", " ").toUpperCase(), method: dataset.method || "AGENT", kind: dataset.kind, group: Number(dataset.group) })),
  over: (target) => {
    // What came of the last shot stays, until you point at something else.
    const what = target ? target.kind + (target.door ?? target.name ?? "") : ""
    if (what === pointed) return
    pointed = what
    suggest(!target || asking ? "" : { next: () => `Walk to: ${titleOf(sections[target.door])}`, door: () => wouldAsk("Click"), lock: () => "Locked. Click to put in your token", gun: () => `Click to ${using().includes(target.name) ? "lower" : "raise"} the ${target.name === "http" ? "HTTP gun" : "agent's gun"}`, wall: () => "" }[target.kind]())
  },
  shoot: (target, { finger }) => {
    if (target.kind === "next") return go(sections[target.door].id)
    if (target.kind === "gun") { buttons[target.name].click(); pointed = ""; return suggest("") }
    if (target.kind === "lock") return lock.click()
    if (now === start || asking) return
    if (target.kind === "wall") { view.fire(using()); view.miss(target); return say("You shot the wall. Nothing was sent.") }
    // A finger gives no warning before it lands, so something that changes things waits for a second tap.
    if (finger && now.dataset.command === "true" && warned !== now) { warned = now; setTimeout(() => { warned = undefined; suggest("") }, 5000); return suggest(wouldAsk("Tap again")) }
    ask(target)
  }
})
const wouldAsk = (how) => `${how} to ask ${using().length === 2 ? "with both hands" : using()[0] === "http" ? "over HTTP" : "as an agent"}${now.dataset.command === "true" ? ". It changes something" : ""}`
const scene = make("div", { className: "scene" }, view.canvas, verdict, hint)

// The parts of the page that move from operation to operation

const sample = samples(() => Object.entries(examples).filter(([name]) => can(name === "Agent" ? "agent" : "http")))
const key = make("label", { className: "token", htmlFor: "akimbo--token" }, "Your token ", token)
const twice = make("p", { className: "told", textContent: "This changes something, and with both hands it happens twice." })
const answers = make("div", { className: "answers" }), onward = make("div", { className: "onward" })
const list = make("ul", { className: "log" }), lately = make("div", { hidden: true }, make("h3", { textContent: "Lately" }), list)
const example = make("button", { type: "button", textContent: "Fill in an example" }), clear = make("button", { type: "button", textContent: "Clear" }), link = make("button", { type: "button", textContent: "Copy a link", title: "To this operation, with what you've filled in. Never your token" })
const help = make("div", { className: "help" }, example, clear, link)

const buttons = Object.fromEntries(Object.entries(HANDS).map(([name, label]) => {
  const it = make("button", { type: "button", className: "hand " + name }, gun.cloneNode(), make("span", { textContent: label })), other = name === "http" ? "agent" : "http"
  // There's always one hand up. Where only one can ask, it stays up.
  it.onclick = () => { if (can(other)) { hands[name] = !hands[name]; if (!hands[name]) hands[other] = true } refresh() }
  return [name, it]
}))
const send = make("button", { type: "button", id: "akimbo--send", textContent: "Send", title: "Ctrl or Cmd and Enter" })
// The verdict says it all aloud, once. These count along, so they stay silent.
const cell = (className, label) => { const value = make("output", { textContent: "–", ariaLive: "off" }), said = make("span", { textContent: label }); return { value, said, it: make("div", { className: "cell " + className }, value, said) } }
const status = cell("status", "Status"), time = cell("time", "ms"), tally = cell("tally", "Fails seen")
const home = make("a", { className: "cell face", href: "#akimbo--start", title: "Back to the start" }, face.canvas)
home.setAttribute("aria-label", "Back to the start")
const lock = make("button", { type: "button", className: "cell key" }), bar = make("div", { id: "akimbo--bar" }, status.it, time.it, buttons.http, send, buttons.agent, home, tally.it, lock)
bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Ask")
const anyLocked = sections.some((each) => locked(each)), wanted = () => now === start ? anyLocked : locked()
lock.onclick = () => { token.focus(); token.scrollIntoView({ block: "center" }) }

const can = (name) => now === start || (name === "http" ? !!now.dataset.path : now.dataset.tool === "true")
const using = () => Object.keys(HANDS).filter((name) => can(name) && (hands[name] || !can(name === "http" ? "agent" : "http")))

const refresh = () => {
  const here = now !== start, both = using().length === 2, wants = wanted(), scopes = here && now.dataset.scopes
  for (const [name, it] of Object.entries(buttons)) { it.disabled = !can(name); it.setAttribute("aria-pressed", using().includes(name)); it.title = can(name) ? "" : name === "http" ? "This has no address" : "Agents aren't offered this" }
  lock.replaceChildren(make("strong", { textContent: !wants ? "Open" : token.value ? "Held" : "None" }), make("span", { textContent: !wants ? "No key" : scopes ? "Key: " + scopes : "Key" }))
  lock.disabled = !wants
  view.hands(using(), can)
  sections.forEach((each, i) => {
    // The padlock comes off for a token, and stays on if that token didn't open it.
    view.lock(i, locked(each) && (!token.value || refused.get(each.id) === token.value))
    links[i].classList.toggle("opened", opened.has(each.id))
    for (const row of rows(each)) if (seen.get(each.id)?.has(row.dataset.problem) && !row.querySelector(".seen")) row.cells[1].append(make("span", { className: "seen", textContent: "Seen" }))
  })
  if (!asking || send.textContent !== "Give up") send.textContent = asking ? "Asking" : !here ? calm ? "Start" : "Walk in" : both ? "Send both" : "Send"
  time.it.hidden = !here
  status.said.textContent = here ? "Status" : "Opened"
  const met = (each) => seen.get(each.id)?.size ?? 0, sum = (count) => sections.reduce((all, each) => all + count(each), 0)
  tally.value.textContent = here ? `${met(now)}/${rows().length}` : `${sum(met)}/${sum((each) => rows(each).length)}`
  if (!here) { status.value.textContent = `${opened.size}/${sections.length}`; status.it.classList.remove("bad"); return connect.show() }
  twice.hidden = !both || now.dataset.command !== "true"
  sample.show()
}

const fillIn = (values) => { for (const field of fields()) if ((field.name || "all") in values) { field.value = values[field.name || "all"]; clearWrong([field]) } }
const show = (where, { focus = false, fill } = {}) => {
  const [id, written] = where.split("?"), next = sections.find((each) => each.id === id) ?? start
  if (next !== now) enter(next)
  fillIn(fill ?? (written ? Object.fromEntries(new URLSearchParams(written)) : {}))
  refresh()
  if (focus) { const h2 = now.querySelector("h2"); h2.tabIndex = -1; h2.focus({ preventScroll: true }); scrollTo({ top: wide.matches ? 0 : now.offsetTop - 12 }) }
}
const enter = (next) => {
  const first = !now
  now = next
  const findable = "onbeforematch" in document.body, listed = document.querySelector(`nav a[href="#${now.id}"]`), nav = listed.closest("nav")
  for (const each of [start, ...sections]) if (each === now) each.removeAttribute("hidden"); else each.setAttribute("hidden", findable ? "until-found" : "")
  document.querySelectorAll("nav a").forEach((each) => each === listed ? each.setAttribute("aria-current", "true") : each.removeAttribute("aria-current"))
  nav.scrollLeft = listed.offsetLeft - nav.offsetLeft - 20
  if (!first) listed.scrollIntoView({ block: "nearest", inline: "nearest" })
  document.title = now === start ? app : `${titleOf(now)} · ${app}`
  now.prepend(scene)
  // First the walk, then what this door has been through
  view.go(sections.indexOf(now), { atOnce: first })
  if (now === start) { now.querySelector(".way-in")?.append(key); face.set({ mood: "calm" }); say(...score()) } else furnish()
}
const app = document.title
/** How far you've come, and what you haven't seen yet. */
const score = () => {
  const left = sections.filter((each) => !opened.has(each.id)), unseen = sections.flatMap((each) => rows(each).filter((row) => !seen.get(each.id)?.has(row.dataset.problem)).map((row) => `${row.dataset.problem} at ${each.id}`)), count = `${opened.size} of ${sections.length}`
  if (!opened.size && !seen.size) return ["Pick a door.", "", ""]
  if (left.length) return [`${count} doors opened. Next: ${titleOf(left[0])}.`, "", `${count} have worked. Next: ${titleOf(left[0])}.`]
  if (unseen.length) return [`Every door opened. Still unseen: ${unseen.slice(0, 2).join(", ")}${unseen.length > 2 ? ` and ${unseen.length - 2} more` : ""}.`, "good", `All of them have worked. Failures you haven't seen: ${unseen.slice(0, 2).join(", ")}${unseen.length > 2 ? ` and ${unseen.length - 2} more` : ""}.`]
  return ["Every door opened and every way to fail seen. Nothing in here can scare you now.", "good", "You've seen everything this API can do, failures included."]
}
/** Everything an operation needs to be asked, moved to where you are. */
const furnish = () => {
  if (!now.querySelector(".head")) {
    const children = [...now.children].filter((each) => each !== scene), at = children.findIndex((each) => each.tagName === "FORM")
    now.append(make("div", { className: "left" }, make("div", { className: "head" }, ...children.slice(0, at)), make("div", { className: "ask" }, children[at])), make("div", { className: "right" }, make("div", { className: "got" }, ...children.slice(at + 1))))
    colour(now.querySelector(".type"), now.querySelector(".type").textContent)
  }
  if (locked()) now.querySelector(".head").append(key)
  example.hidden = clear.hidden = !fields().length
  now.querySelector(".ask").prepend(help); now.querySelector(".ask").append(twice, ...sample.parts)
  now.querySelector(".got").prepend(answers, onward); now.querySelector(".got").append(lately)
  clearWrong(); answers.replaceChildren(); onward.replaceChildren()
  status.value.textContent = time.value.textContent = "–"; status.it.classList.remove("bad")
  const before = latest.get(now.id)
  if (before) tell(before, { again: true }); else { face.set({ mood: "calm" }); say("Shoot the door, or press Send.", "", "Nothing asked yet.") }
}
const go = (id, options = {}) => { if (location.hash !== "#" + id) history.pushState(null, "", "#" + id); show(id, { focus: true, ...options }) }
const walk = (step) => go([start, ...sections][Math.max(0, Math.min(sections.length, sections.indexOf(now) + 1 + step))].id)

// Help with the form

const LIKELY = [[/e-?mail/i, "ada@example.com"], [/phone|mobile/i, "+44 20 7946 0000"], [/url|website/i, "https://example.com"], [/currency/i, "EUR"], [/country/i, "NL"], [/date|day$/i, new Date().toISOString().slice(0, 10)], [/name$|^who|person/i, "Ada"], [/why|reason|note|comment|message/i, "Just trying"]]
/** Something the server may well take: an id you've picked up, what the type allows, or what the name suggests. */
const guess = (field) => {
  const { brand = "", kind, least = 0 } = field.dataset
  if (field.tagName === "TEXTAREA") return field.defaultValue
  if (field.tagName === "SELECT") return [...field.options].find((each) => each.value)?.value ?? ""
  return known.get(brand)?.[0] ?? (kind === "json" ? String(Math.max(1, least)) : LIKELY.find(([name]) => name.test(field.name) || name.test(brand))?.[1] ?? field.name)
}
example.onclick = () => { for (const field of fields()) if (field.value === "") field.value = guess(field); clearWrong(); refresh() }
clear.onclick = () => { now.querySelector("form").reset(); clearWrong(); refresh() }
link.onclick = async () => {
  const filled = new URLSearchParams(fields().filter((each) => each.value !== each.defaultValue && each.value !== "").map((each) => [each.name || "all", each.value])).toString(), url = `${location.origin}${location.pathname}#${now.id}${filled && "?" + filled}`
  try { await navigator.clipboard.writeText(url); link.textContent = "Copied" } catch { history.replaceState(null, "", url); link.textContent = "It's in the address bar" }
  setTimeout(() => link.textContent = "Copy a link", 1500)
}

// Mistakes the server names are shown at the field

const clearWrong = (fields = document.querySelectorAll(".wrong")) => { for (const each of fields) { each.classList.remove("wrong"); each.removeAttribute("aria-invalid"); while (each.nextElementSibling?.matches(".told")) each.nextElementSibling.remove() } }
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

const ask = async (where) => {
  if (now === start) return go((sections.find((each) => !opened.has(each.id)) ?? sections[0]).id)
  if (asking) return
  clearWrong()
  // A number that isn't one goes to the server, which says so. Broken JSON would arrive as text and mean something else.
  const broken = fields().find((each) => each.tagName === "TEXTAREA" && each.value !== "" && !isJson(each.value))
  if (broken) { mark(broken, "This isn't JSON yet, so nothing was sent."); broken.focus(); noise.play("click"); return say("Click. That isn't JSON yet, so nothing was sent.", "bad") }
  const at = now, used = using(), held = token.value, began = performance.now()
  asking = new AbortController()
  send.setAttribute("aria-disabled", "true"); refresh()
  view.shut(); view.fire(used)
  if (wide.matches && scrollY > now.offsetTop) scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" })
  const clock = setInterval(() => {
    const ms = Math.round(performance.now() - began)
    if (now === at) time.value.textContent = ms
    // By now a second click on the button means it.
    if (ms > 1500 && send.textContent !== "Give up") { send.textContent = "Give up"; send.removeAttribute("aria-disabled"); if (now === at) say("Still waiting.") }
  }, 100)
  const { signal } = asking, got = await Promise.all(used.map(async (name) => { const raw = await askOne(name === "http" ? overHttp() : asAgent(), signal); return { name, raw, ...read(name, raw, at) } }))
  clearInterval(clock); asking = undefined; send.removeAttribute("aria-disabled")
  latest.set(at.id, got)
  if (!got[0].failed) opened.add(at.id)
  if (got.some(({ raw, failed }) => raw.status === 401 || raw.status === 403 || failed === "NotSignedIn" || failed === "NotAllowed")) refused.set(at.id, held)
  for (const { failed } of got) if (rows(at).some((row) => row.dataset.problem === failed)) seen.set(at.id, (seen.get(at.id) ?? new Set()).add(failed))
  remember({ id: at.id, when: new Date(), got, form: fields(at).map((each) => each.value) })
  if (at !== now) return refresh()
  tell(got, { where })
  // On a phone the answer is further down. If you were watching the door, see what happens to it first.
  if (!wide.matches) setTimeout(() => { if (now === at) answers.scrollIntoView({ block: "start", behavior: still.matches ? "auto" : "smooth" }) }, where && !calm ? 900 : 0)
}
const remember = (one) => {
  log.unshift(one); log.length = Math.min(log.length, 8)
  lately.hidden = false
  list.replaceChildren(...log.map(({ id, when, got, form }) => {
    const { raw, failed } = got[0], it = make("button", { type: "button", title: "Bring this back" }, make("time", { textContent: when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) }), make("span", { textContent: id }), make("b", { className: failed ? "bad" : "", textContent: failed ?? raw.status }), make("i", { textContent: got.map(({ name }) => HANDS[name]).join(" and ") }))
    it.onclick = () => { latest.set(id, got); if (now.id !== id) go(id); fields().forEach((each, i) => each.value = form[i]); clearWrong(); tell(got, { again: true }) }
    return make("li", {}, it)
  }))
}
const sizeOf = (size) => size < 1000 ? `${size} bytes` : size < 1e6 ? `${(size / 1000).toFixed(1)} KB` : `${(size / 1e6).toFixed(1)} MB`
/** One answer, as it came. */
const shown = (one) => {
  const { name, raw, failed, value } = one, { kind, method } = now.dataset
  const pre = make("pre", { tabIndex: 0 }), more = (title, inside) => make("details", {}, make("summary", { textContent: title }), inside)
  const it = make("div", { className: failed ? "answer bad" : "answer" },
    make("h3", {}, make("span", { textContent: `${HANDS[name]}: ${failed ?? "it worked"}` }), make("small", { textContent: [raw.status ? `${raw.status} ${raw.words}`.trim() : "no status", `${raw.ms} ms`, ...(raw.status ? [sizeOf(raw.size)] : [])].join(", ") })),
    make("div", { className: "code" }, beam(kind, outcomeOf(one), name === "agent" ? "AGENT" : method), pre, copier(pre)))
  if (typeof value === "string") pre.textContent = value; else colour(pre, toJson(value, 2))
  if (raw.headers.length) it.append(more("Headers", make("dl", {}, ...raw.headers.flatMap(([name, value]) => [make("dt", { textContent: name }), make("dd", { textContent: value })]))))
  if (name === "agent") it.append(more("The whole message", make("pre", { textContent: toJson(raw.said, 2) })))
  return it
}
/** Both hands asked the same thing, so the answers should be the same too. Agents get no status, and hear of a closed door in fewer words, so a failure counts as the same if its name is. */
const compare = (a, b) => {
  const failed = a.failed || b.failed, apart = failed ? a.failed === b.failed ? [] : ["/"] : differences(a.value, b.value)
  if (!apart.length) return { same: true, words: inWords(a).map((each, i) => `${["Both barrels agree.", "HTTP and agents agree."][i]} ${each}`) }
  const where = failed ? `: HTTP got ${a.failed ?? "an answer"}, the agent ${b.failed ?? "an answer"}` : `, at ${apart.slice(0, 3).join(" and ")}`
  return { same: false, words: [`The answers differ${where}. ${now.dataset.command === "true" ? "That can be right for something that changes each time." : "HTTP and agents should agree here, so this is worth a look."}`] }
}
const tell = (got, { again = false, where } = {}) => {
  const worst = got.find((each) => each.failed) ?? got[0], outcome = outcomeOf(worst), { same, words: [wild, plain] } = got[1] ? compare(...got) : { same: true, words: inWords(worst) }
  const items = worst.failed ? [] : pickUp(worst.value)
  say(wild, worst.failed || !same ? "bad" : "good", plain, items.map(({ brand, got }) => `You picked up ${got.length === 1 ? `${brand} ${got[0]}` : `${got.length} of ${brand}`}.`).join(" "))
  answers.replaceChildren(...got.map(shown))
  onward.replaceChildren(...items.map(({ brand, got: [first], takers }) => make("p", {}, "Take ", make("code", { textContent: brand }), ` ${first} to `, ...takers.map((each) => {
    const it = make("button", { type: "button", textContent: titleOf(each) })
    it.onclick = () => go(each.id, { fill: { [each.querySelector(`[data-brand="${brand}"]`).name]: first } })
    return it
  }))))
  status.value.textContent = worst.raw.status || "none"; time.value.textContent = worst.raw.ms; status.it.classList.toggle("bad", !!worst.failed)
  for (const row of rows()) row.classList.toggle("now", got.some((each) => each.failed === row.dataset.problem))
  blame(got.find((each) => each.failed === "Invalid")?.value)
  face.set({ mood: outcome === "broken" || outcome === "dark" ? "broken" : worst.failed ? "hurt" : "glad" })
  view.land(outcome, { says: String(statusOf(worst)), where, atOnce: again })
  refresh()
  if (!again && outcome === "wide" && wide.matches) now.querySelector(".wrong")?.focus()
}

// The start page: where it all is, in full, and how an agent gets in

for (const each of document.querySelectorAll("[data-here]")) each.textContent = location.origin + each.dataset.here
const server = app.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "api", shut = sections.some((each) => each.dataset.tool === "true" && locked(each))
const connect = samples(() => [
  ["Claude Code", () => `claude mcp add --transport http ${server} ${location.origin}/mcp${shut ? ` \\\n  --header "Authorization: Bearer $TOKEN"` : ""}`],
  [".mcp.json", () => JSON.stringify({ mcpServers: { [server]: { type: "http", url: `${location.origin}/mcp`, ...(shut ? { headers: { Authorization: "Bearer ${TOKEN}" } } : {}) } } }, null, 2)]
])
start.querySelector(".agents")?.append(...connect.parts)

// Finding your way

links.forEach((link, i) => link.dataset.key = i < 9 ? i + 1 : "")
const find = document.getElementById("akimbo--find")
find.placeholder = "Name, path, field or failure"
/** What an operation can be found by, though its link doesn't show it. */
const about = new Map(sections.map((at) => [at.id, [...[...at.querySelectorAll(".address")].map((each) => each.textContent), at.id, ...fields(at).filter((each) => each.name).map((each) => `takes ${each.name}${each.dataset.brand ? `: ${each.dataset.brand}` : ""}`), ...rows(at).filter((row) => row.dataset.problem !== "Invalid").map((row) => `can fail: ${row.dataset.problem}, ${row.dataset.title}`), ...Object.values(JSON.parse(at.querySelector("[data-named]").dataset.named)).map((each) => `answers with ${each}`)]]))
const search = () => {
  const words = find.value.toLowerCase().split(/\s+/).filter(Boolean)
  for (const link of links) {
    link.querySelector(".why")?.remove()
    const shown = link.textContent.toLowerCase(), more = about.get(link.hash.slice(1)), hits = words.map((word) => shown.includes(word) || more.find((each) => each.toLowerCase().includes(word)))
    link.parentNode.hidden = !hits.every(Boolean)
    const why = hits.find((each) => typeof each === "string")
    if (why && !link.parentNode.hidden) link.append(make("small", { className: "why", textContent: why }))
  }
  for (const group of document.querySelectorAll("nav ol")) { const none = [...group.children].every((each) => each.hidden); group.hidden = none; if (group.previousElementSibling.tagName === "P") group.previousElementSibling.hidden = none }
  nothing.hidden = links.some((link) => !link.parentNode.hidden)
}
const nothing = make("p", { className: "nothing", textContent: "Nothing like that here.", hidden: true })
document.querySelector("nav").append(nothing)
find.oninput = search
const visible = () => [...document.querySelectorAll("nav a")].filter((each) => !each.parentNode.hidden && !each.closest("ol")?.hidden)
find.onkeydown = (event) => {
  if (event.key === "Enter") { links.find((link) => !link.parentNode.hidden)?.click(); find.value = ""; search() }
  if (event.key === "ArrowDown") { event.preventDefault(); links.find((link) => !link.parentNode.hidden)?.focus() }
  if (event.key === "Escape") { find.value = ""; search(); find.blur() }
}
document.querySelector("nav").onkeydown = (event) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], at = visible().indexOf(event.target)
  if (step && at >= 0) { event.preventDefault(); (visible()[at + step] ?? (step < 0 ? find : event.target)).focus() }
}

// How it looks and sounds

const kept = (name) => { try { return localStorage.getItem("akimbo-" + name) } catch { return null } }
const keep = (name, on) => { try { localStorage.setItem("akimbo-" + name, on ? "1" : "") } catch { } }
const quiet = make("button", { type: "button", className: "calm" }), loud = make("button", { type: "button", className: "loud", textContent: "Sound" }), more = make("button", { type: "button", textContent: "Keys", title: "?" })
let audible = false
const settle = () => {
  document.documentElement.classList.toggle("calmly", calm); view.calm(calm); noise.set(audible && !calm); speak()
  quiet.textContent = calm ? "Bring back the crypt" : "Calm mode"; loud.hidden = calm; loud.setAttribute("aria-pressed", audible)
}
quiet.onclick = () => { calm = !calm; settle(); refresh(); keep("calm", calm) }
loud.onclick = () => { audible = !audible; settle(); keep("sound", audible); noise.play("clink") }
const KEYS = [["Ctrl or Cmd + Enter", "Send"], ["Esc", "Give up waiting"], ["1 to 9", "Go to an operation"], ["← →", "Walk to the one before or after"], ["0", "Back to the start"], ["Q", "Swap hands: HTTP, agent, both"], ["/ or Ctrl or Cmd + K", "Find"], ["?", "This list"]]
const SIGNS = [["Wooden door", "A query. It only looks"], ["Iron door", "A command. It changes something"], ["Hatch", "Only agents are offered it"], ["Padlock", "It needs a token"], ["Holes beside the door", "The request was wrong, so it never got there"], ["Holes in the door", "It was refused"], ["Bricked up", "Nothing there: 404"], ["Blood", "The server broke"], ["Torches out", "Nobody answered"]]
const table = (rows, tag) => make("dl", {}, ...rows.flatMap(([a, b]) => [make("dt", {}, make(tag, { textContent: a })), make("dd", { textContent: b })]))
const done = make("button", { type: "button", textContent: "Close" })
const keys = make("dialog", { id: "akimbo--keys" }, make("div", { className: "both" }, make("div", {}, make("h2", { textContent: "Keys" }), table(KEYS, "kbd")), make("div", { className: "signs" }, make("h2", { textContent: "What the hall tells you" }), table(SIGNS, "b"))), done)
keys.setAttribute("aria-label", "Keys")
done.onclick = () => keys.close()
keys.onclick = (event) => { if (event.target === keys) keys.close() }
more.onclick = () => keys.showModal()
document.querySelector("header").append(make("div", { className: "looks" }, quiet, loud, more))

addEventListener("keydown", (event) => {
  const { key, target } = event, command = event.ctrlKey || event.metaKey
  // Browsers send a form with two fields only from a button of its own, but Enter should always do it.
  if (key === "Enter" && (command || !event.isComposing && now !== start && target.matches("form input, #akimbo--token"))) { event.preventDefault(); return void ask() }
  if (command && key === "k") { event.preventDefault(); find.focus(); return find.select() }
  if (key === "Escape" && asking) return asking.abort()
  if (command || event.altKey || keys.open || target.matches("input, select, textarea")) return
  if (key === "/") { event.preventDefault(); find.focus(); find.select() }
  if (key === "?") keys.showModal()
  if (key === "q" && can("http") && can("agent")) { [hands.http, hands.agent] = hands.http && hands.agent ? [true, false] : hands.http ? [false, true] : [true, true]; refresh() }
  if (key === "0") go(start.id)
  if (/^[1-9]$/.test(key)) links[key - 1]?.click()
  if (/^Arrow(Left|Right)$/.test(key) && !event.shiftKey && !target.closest("pre, nav")) { event.preventDefault(); walk(key === "ArrowLeft" ? -1 : 1) }
})
document.addEventListener("input", (event) => { if (event.target.dataset.fills) document.getElementById(event.target.dataset.fills).value = event.target.value; if (event.target !== find) refresh() })
document.addEventListener("submit", (event) => event.preventDefault())
// Every link here goes the same way as a click on a door. With a modifier it opens a tab, as links do.
document.addEventListener("click", (event) => {
  const to = event.target.closest('a[href^="#"]')?.hash.slice(1)
  if (to && !event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); go(to) }
})
document.addEventListener("beforematch", (event) => { const at = event.target.closest("section"); if (at) { history.replaceState(null, "", "#" + at.id); show(at.id) } })
addEventListener("hashchange", () => show(location.hash.slice(1), { focus: true }))
send.onclick = () => asking ? send.textContent === "Give up" && asking.abort() : ask()

// The skull watches the pointer, looks away from a token, and falls asleep when nobody's there. Then the torches hold still too.

const glance = (x, y) => { const at = face.canvas.getBoundingClientRect(), dx = x - at.x - at.width / 2, dy = y - at.y - at.height / 2, far = Math.hypot(dx, dy); if (at.width) face.set(far < 44 ? { x: 0, y: 0 } : { x: dx / far, y: dy / far }) }
let idle
const stir = () => { clearTimeout(idle); face.set({ asleep: false }); view.sleep(false); idle = setTimeout(() => { face.set({ asleep: true }); view.sleep(true) }, 60_000) }
for (const name of ["pointermove", "pointerdown", "keydown", "scroll"]) addEventListener(name, stir, { passive: true, capture: true })
addEventListener("pointermove", (event) => glance(event.clientX, event.clientY), { passive: true })
document.addEventListener("focusin", ({ target }) => { face.set({ shut: target === token }); if (target.matches("input, select, textarea")) { const { x, y, width, height } = target.getBoundingClientRect(); glance(x + width / 2, y + height / 2) } })
document.addEventListener("focusout", () => face.set({ shut: false }))
setInterval(() => { if (!still.matches && !document.hidden && !calm) { face.set({ blink: true }); setTimeout(() => face.set({ blink: false }), 140) } }, 4300)

document.body.append(bar, keys, ...lists.values())
// Someone whose device asks for more contrast gets the calm page, unless they've said otherwise.
calm = kept("calm") === null ? matchMedia("(prefers-contrast: more)").matches : !!kept("calm"); audible = !!kept("sound")
settle()
stir()
show(location.hash.slice(1))
