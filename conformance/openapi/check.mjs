// Is each document valid OpenAPI 3.2, and is the one for `rooms` true?
// Every request here is made from the document alone, and every answer has to be one that it promised.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Validator } from "@seriousme/openapi-schema-validator"
import Ajv from "ajv/dist/2020.js"

const read = (app) => JSON.parse(readFileSync(new URL(`${app}.json`, import.meta.url)))
for (const app of ["accounts", "orders", "rooms"]) {
  const { valid, errors } = await new Validator().validate(read(app))
  assert.ok(valid, `${app}: ${JSON.stringify(errors)}`)

  // What a schema can't check: that every name leads somewhere, and every id is its own.
  const doc = read(app)
  for (const [, path] of JSON.stringify(doc).matchAll(/"\$ref":"#\/([^"]+)"/g)) assert.ok(path.split("/").reduce((at, key) => at?.[key], doc), `${app}: ${path}`)
  const operations = Object.entries(doc.paths).flatMap(([path, methods]) => Object.values(methods).map((operation) => ({ path, ...operation })))
  assert.equal(new Set(operations.map((each) => each.operationId)).size, operations.length, `${app}: ids`)
  for (const { path, operationId, security, parameters = [] } of operations) {
    for (const name of security.flatMap(Object.keys)) assert.ok(doc.components.securitySchemes?.[name], `${app}: ${operationId} needs ${name}`)
    assert.deepEqual(parameters.filter((each) => each.in === "path").map((each) => each.name), [...path.matchAll(/{(\w+)}/g)].map(([, name]) => name), `${app}: ${operationId}`)
  }
}

// JSON Schema lets an object hold more than it lists. We want to hear about anything the document doesn't mention.
const strict = (schema) => {
  if (Array.isArray(schema)) return schema.map(strict)
  if (schema === null || typeof schema !== "object") return schema
  const out = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, strict(value)]))
  return out.type === "object" && out.properties && !("additionalProperties" in out) ? { ...out, additionalProperties: false } : out
}
const rooms = strict(read("rooms"))
const ajv = new Ajv({ strict: false, allErrors: true })
ajv.addSchema({ $id: "doc", components: rooms.components })
const local = (schema) => JSON.parse(JSON.stringify(schema).replaceAll('"#/', '"doc#/'))
const resolve = (part) => part.$ref ? part.$ref.slice(2).split("/").reduce((at, key) => at[key], rooms) : part

// Every value here is one the schema allows. `full` also fills in what may be left out.
const samples = (schema, full) => {
  if (schema.const !== undefined) return [schema.const]
  if (schema.enum) return schema.enum
  if (schema.oneOf) return schema.oneOf.flatMap((each) => samples(each, full))
  if (schema.anyOf) return schema.anyOf.flatMap((each) => samples(each, full))
  if (Array.isArray(schema.type)) return schema.type.flatMap((type) => samples({ ...schema, type }, full))
  switch (schema.type) {
    case "null": return [null]
    case "string": return ["a b", "é?&\"%", "a/b", "a.", ""].filter((text) => new RegExp(schema.pattern ?? "", "u").test(text))
    case "integer": return [schema.minimum ?? -1, Math.min(schema.maximum ?? Infinity, 4_000_000_000)]
    case "number": return [0.5, -3]
    case "boolean": return [true, false]
    case "array": return [[], samples(schema.items, full)]
    case "object": {
      const names = Object.keys(schema.properties ?? {}).filter((name) => full || schema.required?.includes(name))
      const each = names.map((name) => samples(schema.properties[name], full))
      const most = Math.max(1, ...each.map((all) => all.length))
      return Array.from({ length: most }, (_, i) => Object.fromEntries(names.map((name, at) => [name, each[at][i % each[at].length]])))
    }
  }
  throw new Error(`no sample for ${JSON.stringify(schema)}`)
}

const seen = new Set()
let asked = 0
const ask = async (path, method, operation, { url = path, body, token, media = "application/json" }) => {
  const headers = { ...(body === undefined ? {} : { "content-type": media }), ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const answer = await fetch(`http://127.0.0.1:8096${url}`, { method: method.toUpperCase(), headers, body })
  const text = await answer.text(), what = `${method} ${url} ${body ?? ""} -> ${answer.status} ${text}`
  const promised = resolve(operation.responses[answer.status] ?? operation.responses.default)
  const [[type, { schema }]] = Object.entries(promised.content)
  assert.equal(answer.headers.get("content-type"), type, what)
  const fits = ajv.compile(local(schema))
  assert.ok(fits(JSON.parse(text)), `${what}\n${JSON.stringify(fits.errors)}`)
  seen.add(`${operation.operationId} ${operation.responses[answer.status] ? answer.status : "default"}`)
  asked++
  return answer.status
}

for (const [path, methods] of Object.entries(rooms.paths)) for (const [method, operation] of Object.entries(methods)) {
  const success = Number(Object.keys(operation.responses).find((status) => status < 300))
  const closed = operation.security.length > 0
  for (const full of [false, true]) {
    const parameters = operation.parameters ?? []
    const media = operation.requestBody?.content["application/json"].schema
    const bodies = media ? samples(media, full).map((value) => JSON.stringify(value)) : [undefined]
    const values = parameters.map(({ schema }) => samples(schema, full))
    const rounds = Math.max(bodies.length, ...values.map((all) => all.length), 1)
    for (let i = 0; i < rounds; i++) {
      let url = path
      const query = new URLSearchParams()
      parameters.forEach((each, at) => {
        const value = String(values[at][i % values[at].length])
        if (each.in === "path") url = url.replace(`{${each.name}}`, encodeURIComponent(value))
        else if (full || each.required) query.set(each.name, value)
      })
      if (query.size) url += `?${query}`
      const body = bodies[i % bodies.length]
      assert.equal(await ask(path, method, operation, { url, body, token: closed ? "staff" : undefined }), success, `${method} ${url} ${body}`)
      if (closed) {
        assert.equal(await ask(path, method, operation, { url, body }), 401)
        assert.equal(await ask(path, method, operation, { url, body, token: "guest" }), 403)
      }
      if (body !== undefined) {
        assert.equal(await ask(path, method, operation, { url, body: "{", token: "staff" }), 400)
        assert.equal(await ask(path, method, operation, { url, body, token: "staff", media: "text/plain" }), 415)
      }
    }
  }
}
assert.ok(asked > 50, "the document should have given us plenty to ask")
console.log(`OpenAPI: ok, three valid documents, and ${asked} answers from ${Object.keys(rooms.paths).length} addresses as promised`)
