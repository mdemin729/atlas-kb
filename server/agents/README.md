# Agent backends

A backend drives one agent harness headlessly and hides it behind `AgentBackend` (`types.ts`). The rest of
the server reaches it only through `server/agent.ts` and sees `AgentRun`, `AgentEvent` and `AgentResult`.
This page is the checklist for adding another backend and the table of how the existing ones differ.

## How the three backends differ

| | Claude Code (`claude.ts`) | OpenCode (`opencode.ts`) | Google ADK (`adk.ts`) |
| --- | --- | --- | --- |
| Where it comes from | bundled with the Agent SDK | installed separately, 1.x only | npm dependency, loaded on first use |
| Tools | the harness's own, limited by a tool list | the harness's own, limited by permission rules | Atlas's own (`file-tools.ts`) |
| Where the path guard is asked | `canUseTool` | permission questions over the event stream | inside each tool |
| Model list | asked from the harness | providers of the running server | asked from the provider and probed |
| Model when none is chosen | harness default | harness default | none: `requiresModel` |
| Effort levels of a model | reported by the harness | the model's variants | a rule by generation (`thinkingLevels`) |
| How a level is applied | the `effort` option | `variant` of the prompt | `thinkingConfig` of the agent |
| Cost | reported | reported, 0 when the price is unknown | not reported (`null`) |
| Token counts | reported | reported | reported |
| Sessions | files of the harness | storage of the harness, disposed | the Atlas database (`adk-sessions.ts`), disposed |
| Turn limit | the SDK's own | counted steps, then an abort | the framework's call limit |
| Retries on a rate limit or outage | the harness's own | the harness's own | Atlas's (`withRetries`) |
| A conversation that grows too long | compacted by the harness | compacted by the harness | trimmed by Atlas (`adk-context.ts`) |

## Adding a backend

1. **Register it.** Add the id to `AgentBackendId` in `shared/types.ts`, write `server/agents/<id>.ts` that
   exports an `AgentBackend`, and add it to `BACKENDS` in `server/agent.ts`. The UI needs no change: it
   lists what `/api/system` returns.
2. **Implement `run`.** It runs one prompt to completion.
   - Events: `init` once, with the session id, the model actually used and the effort the run has
     (`null` at the model's own default); `tool` for every tool call,
     under the common names (`Read`, `Glob`, `Grep`, `Write`, `Edit`) with an absolute `path` and the
     `pattern`, including calls that are refused; `text` for every complete block of text; `text-start`
     and `text-delta` as well when `streamText` is set; `retry` when the backend itself waits and
     repeats a call to the model, and `context` when it shortens the conversation itself (a harness
     that does either on its own has nothing to report).
   - Result: the final text, `costUsd` (`null` when the harness reports no price, never a guess),
     `tokens`, `numTurns`, `sessionId` only when `persistSession` is set, and `effort`: the level the
     run was at as far as the harness says, including the model's own default when it names it
     (Claude Code tells its Stop hook), and `null` when nobody names it. Never fill it from a table.
   - `model` is already resolved: a model in this backend's notation, or nothing for the harness
     default. `effort` is a level this backend listed, or several in order of preference, but
     possibly for another model: apply the first one the model in use takes (`applicableEffort`),
     never let a level that does not fit fail the run, and report in `init` the level the harness
     says it runs at when it says so. `resume` is a session id this backend returned earlier; one that no longer exists starts a
     new session instead of failing.
   - `cwd` is the directory the instructions call the current working directory. If the harness cannot
     start there, say so in the system prompt, as `opencode.ts` does.
   - `plainSystemPrompt` means the instructions are the whole system prompt; otherwise they are added to
     whatever the harness uses for coding work.
   - Failures are thrown as `AgentError` with a message a user can act on. A run that exceeds `maxTurns`
     fails with "The agent ran out of turns before finishing."
   - Cancellation: `run.signal` may already be aborted, and may be aborted while the harness is still
     starting. Check it before the prompt is sent, stop the harness when it fires, and throw
     `AgentError("Cancelled by user")`.
3. **Lock it down.** Repository content is untrusted input, so the backend must have all three:
   - no shell and no network tools, including ones the user's own harness configuration would add;
   - every path decided by `pathGuard` in `guard.ts`, which checks the path as written and where it
     really is;
   - nothing loaded from an analysed repository as configuration, plugins or instructions.

   Prove them twice. Add the backend to `test/live/lockdown.live.ts`: it runs a real model against a
   fixture (`test/fixture.ts`) and tries to read outside the roots, directly and through a link, to
   write outside the staging folder and to write a file that is not Markdown, in a repository that
   plants instruction files, harness configuration and code. It must pass without changes to the
   assertions; if the harness loads something else from a repository, plant that in the fixture. Then
   add `test/<id>.test.ts` for what can be checked without a model: the configuration handed to the
   harness and the answers given to its permission questions. Read how the harness evaluates its own
   permission rules before trusting them: OpenCode appends rules after an agent's own, which is why its
   rules are repeated on every session.
4. **List models** without calling a model. Set `selectionRequired` and implement `requiresModel` when
   the harness has no default of its own; set `customAllowed` when an id that is not listed can work.
   The list may be remembered, but `listModels(true)` must ask again. When it is empty, stale or could
   not be checked in full, say why in `error`: that sentence is shown under the model in Settings.
   Give every model its effort levels (`efforts`, lowest first, in the harness's own words, empty when
   it has none) and the list those of the default model (`defaultEfforts`). Take them from the harness
   when it reports them; the pickers in Settings and Ask show exactly this.
5. **Implement `check`, `describeProvider` and `version`.** `check` is a one-turn round trip with a
   deadline, at the model and effort it is handed (those chosen for the knowledge bases or those for Ask), that returns the error and a hint instead of throwing; the other two are cheap and are
   called for every backend when Settings opens.
6. **Implement `disposeSession`** if a session holds memory or storage that would otherwise stay.
7. **Take the provider from the environment.** No credentials, login flow or model id in code. Put
   `ATLAS_*` options in `server/config.ts`, and describe the set-up in `.env.example` and `README.md`.
8. **Keep the start cheap.** A backend that is not selected must cost nothing at server start: load a
   heavy SDK on first use and start a helper process on first run.

## Checking a backend

`npm run typecheck` and `npm test`, then, in order of cost: `npm run test:live` with a model named for
the backend (`ATLAS_TEST_<ID>_MODEL`), the agent check in Settings, one question in Ask, and the
generation of one small public repository. Add the backend to the table above and to the backend rules
in `AGENTS.md`.
