import { agree } from "../changes.ts"
import { AccountId, connect as accounts } from "./api.ts"
import { connect as rooms } from "./rooms-api.ts"

const makes = (got: { readonly ok: true } | { readonly ok: false; readonly problem: { readonly _tag: string } }) => got.ok ? "answer" : got.problem._tag

await agree("plain", (baseUrl) => ({
  find: async () => makes(await accounts({ baseUrl }).find_account({ id: AccountId(1) })),
  describe: async () => makes(await rooms({ baseUrl }).describe_room({ room: "a" }))
}))
