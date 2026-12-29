import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { agree } from "../changes.ts"
import { AccountId, Api as Accounts } from "./api.ts"
import { Api as Rooms } from "./rooms-api.ts"

const makes = (ask: Effect.Effect<unknown, { readonly _tag: string }, any>) => () => Effect.runPromise(ask.pipe(
  Effect.match({ onSuccess: () => "answer", onFailure: ({ _tag }) => _tag === "SchemaError" || _tag === "HttpClientError" ? "lost" : _tag }),
  Effect.provide(FetchHttpClient.layer)
) as Effect.Effect<string>)

await agree("Effect", (baseUrl) => ({
  find: makes(Effect.gen(function* () { return yield* (yield* HttpApiClient.make(Accounts, { baseUrl })).api.find_account({ params: { id: AccountId.make(1) } }) })),
  describe: makes(Effect.gen(function* () { return yield* (yield* HttpApiClient.make(Rooms, { baseUrl })).api.describe_room({ params: { room: "a" }, query: {} }) }))
}))
