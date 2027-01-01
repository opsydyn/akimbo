# Shared language

One word for each idea, in conversation, docs and code. `./check` reads the tables below, so they can't go stale:

- Every public type in the framework belongs to a term here.
- Every type named here exists.
- Words we've retired don't come back.

If a new type fits no term, that's a design question before it's a naming one.

## Terms

| Term | Meaning | In code |
|---|---|---|
| App | What an app calls itself, and its version. Agents are told both | `App` |
| Contract | Everything an API promises: its operations, shapes and failures, and which are tools | `Contract` |
| Operation | One thing a caller can ask for. Either a query or a command | `Operation` `Described` `Answers` `Purpose` `Purposeful` `Marked` |
| Operation name | What an operation is called, taken from its type | `OperationName` `Named` |
| Query | An operation that changes nothing | `Query` `ChangesNothing` |
| Command | An operation that changes something | `Command` `ChangesSomething` |
| Route | The union of every operation in one app | `Routes` |
| Value | A type that callers can send or receive | `Value` |
| Newtype | A value of its own kind around a plain one, such as an id | `Newtype` |
| Shape | What a value looks like as JSON, for whatever has to describe it | `Shape` `ShapeField` |
| Call | What a caller sent, before anyone has checked it | `Call` |
| Media type | What a request says its body is. We read JSON and nothing else | `MediaType` |
| Reply | What an operation gave back: an answer, a failure, or `Broken` when something went wrong that nobody promised | `Reply` `Outcome` `Api` |
| Workflow | The function that carries out a command: checked stages in, events out | The app's own |
| Event | Something that happened, in the past tense, such as AccountRegistered | The app's own |
| Capability | One thing a workflow needs from outside, such as checking whether an email is taken | The app's own |
| Caller | Whoever sent a call. An app gives each kind it knows a type of its own, such as Customer | `Caller` `By` `Asker` |
| Access | Who may ask for an operation: anyone, or only one kind of caller | `Access` `Refused` |
| Site | Where a web page was loaded from. An API lists the ones whose pages may use it | `Sites` `Visitor` |
| Scope | One permission a token can carry. A kind of caller says which it needs | `Scope` |
| Token | What a caller shows to prove who they are. A secret | `Token` |
| Claims | What a good token says about its holder | `Claims` `SignIn` `SignInDown` `Nobody` `Jwt` `SignedBy` |
| Home | Where an API lives, and which sign-in service makes tokens for it | `Home` `BadHome` |
| Keys | The public keys a sign-in service signs with | `Keys` `BadKeys` `NoKeys` `CantFetch` |
| Keyring | A service's keys over time: which to use now, and when to ask for newer ones | `Ring` `Keyring` |
| Cryptography | What says whether a signature is right, and keeps a connection private. An app names the one it trusts | `Unaudited` |
| Recording | The answers a workflow got from its capabilities, kept so it can be rerun without them | `Recording` `NotARecording` `Recordable` `Tape` `Taping` `Shelf` `Folder` `Playback` `Player` `Mask` |
| Failure | An expected way a workflow can go wrong, in the domain's own words | `Failure` `Problems` `Cases` `Never` |
| Problem | What a caller is told about a failure: its kind, a title, and fields safe to share | `Problem` `Kind` `Title` `ProblemType` `KnownProblem` `Explained` `Told` |
| Invalid | The problem of a request we can't read, with every mistake in it | `Invalid` `InvalidField` |
| Pointer | Where in a request something is, such as `#/email` | `Pointer` `InputField` `Fields` |
| Binding | How an operation is reached over HTTP: its method and path | `Binding` `Reads` `Writes` |
| Path | Where a binding lives, such as `/accounts/{id}` | `Path` `Segment` `Slot` `Source` |
| Status | The HTTP number for a kind of problem | `Status` |
| Table | A contract and every binding to it, checked when it's built | `Table` `Draft` |
| Change | A difference between two versions of a contract, and whether it breaks callers | `Change` `Changes` `Difference` `NotPromises` `BreaksCallers` |
| Probe | Trying an operation as a given caller, without a server | `Probed` |
| Mistake | Something wrong with a table that the compiler can't see | `Mistake` |
| Tool | An operation deliberately offered to agents. It needs no address | `Tool` |
| Server | The table, served to people and agents. `Guarded` when it has to know who is asking | `Server` `Guarded` |
| Door | One of several servers on the same port, each with a thread to itself | `Door` `DoorsClosed` |
| Worker | A thread that runs a server's operations, so one that waits holds nobody else up | `Worker` |
| Publication | Something generated from a contract: OpenAPI, a client, docs | Not a type yet |
| Explorer | The page where people read an API and try it: ours or Scalar | `Explorer` |
| Page | Something fixed that the server shows to anyone, such as a publication | `Page` |

## Retired

| Don't say | Say | Why |
|---|---|---|
| endpoint | operation or binding | It mixed what you can ask for with how it's reached |
| actor | caller | We had two words for whoever is asking |
| route table | table | The table holds bindings. Routes are the union of operations |

## Other people's words

Names we have to spell their way: `HttpApiEndpoint` is Effect's.

## Each app has its own language

The words of `accounts`, such as Registration or AccountRegistered, belong to that example's domain and aren't listed here. A bigger app would keep a page like this of its own.
