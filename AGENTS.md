# AGENTS.md

Atlas is a proof-of-concept web app that has a local coding agent (Claude Code through the Claude Agent SDK,
OpenCode, or Gemini through Google ADK) write architecture wikis for git repositories, composes them into system-level wikis, and
answers questions over them, from the wikis and the code they were written from. [README.md](README.md) has the overview, the knowledge-base format and how to run it. This file holds
only what you would otherwise get wrong.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Develop (web on :5317, API on :4417, both reload) | `npm run dev` |
| Type-check web, server and tests | `npm run typecheck` |
| Run the tests (no model calls, under half a minute) | `npm test` |
| Run the lock-down test with real models (costs usage) | `npm run test:live` |
| Benchmark the knowledge bases against plain checkouts (costs usage) | `npm run bench -- <command>` |
| Back up the installation into a new folder (the server may run) | `npm run backup -- [folder]` |
| Restore a backup (stop the server first) | `npm run restore -- <folder> [--replace]` |
| List accounts, reset a password, make an administrator (no server needed) | `npm run admin -- list \| reset <name> \| create <name>` |
| Re-encrypt the stored access tokens with the key in use | `npm run admin -- rotate-key` |
| Build the web app into `dist/` | `npm run build` |
| Serve API plus the built web app on :4417 | `npm start` |

There is no linter. Verify a change with `npm run typecheck`, `npm test` and by using the app.
`npm start` serves `dist/`, so rebuild after a UI change; it does not watch server files, so restart it after
a server change.

The tests in `test/` cover the server side that guards an agent: the path rule, the file tools, each
backend's sandbox configuration, the Google ADK loop with a scripted model, OpenCode's event stream
replayed from fixtures, what Settings and chats keep per backend, which model and effort an answer in Ask is written with
(`test/chat.test.ts`, with a script in place of a backend's `run`), the routes Settings are saved and
checked through (`test/routes.test.ts`, which asks `app` of `server/index.ts` without a port: that file
starts the server only when node is started with it), who may call the API and the MCP endpoint
(`test/access.test.ts`, `test/mcp.test.ts`), accounts and what each role may ask of every route
(`test/auth.test.ts`, `test/roles.test.ts`), whose a chat is and what a guest may do
(`test/guests.test.ts`), which clones count as code and who is given them in Ask and over MCP
(`test/code.test.ts`), how access tokens are encrypted and their key replaced (`test/crypto.test.ts`), and backup and restore (`test/backup.test.ts`, where every
case restores a backup into the installation it was made of), and what the metrics say after
things happened (`test/telemetry.test.ts`, with a reader in place of an exporter).
`test/jobs.test.ts` runs the job pipeline from the queue to the published wiki: git is real and clones
a repository the test makes on this machine, the agent is a script in place of a backend's `run`, and
what a restart does is tried by leaving rows in the database as a stopped server would. A change in
`server/jobs.ts` gets a case there. The tests run on `node:test` with no framework, each file in its
own process with a temporary data directory (`test/setup.ts`), and never call a model. The UI has no
tests. `npm run test:live` runs one scenario per backend against the real harness and a real model, and
only for the backends a model is named for (`ATLAS_TEST_CLAUDE_MODEL`, `ATLAS_TEST_OPENCODE_MODEL`,
`ATLAS_TEST_ADK_MODEL`, in the environment or in `.env`); run it after changing a backend or its guard.

## Layout

- `server/` — Hono API on Node. `agent.ts` is the only module the rest of the app reaches the agent through;
  behind it `agents/` has one module per agent backend (`claude.ts`, `opencode.ts`, `adk.ts`), the
  interface they implement (`types.ts`), the path rule they share (`guard.ts`) and the file tools Atlas
  implements itself for a backend without tools (`file-tools.ts`); `agents/README.md` is the checklist
  for adding a backend. `prompts.ts` defines
  what a knowledge base is, `jobs.ts` orchestrates generate / update / compose, `chat.ts` answers questions.
  `inventory.ts` counts where the source of a repository is, and `coverage.ts` checks a wiki against that count.
  `mcp.ts` serves the wikis to other agents at `/mcp`, `search.ts` is the full-text index and the
  relationship graph behind it. `backup.ts` writes and restores backups (`backup-cli.ts` is its command
  line), and `access.ts` decides which browser requests the server answers at all. `telemetry.ts` reports
  what the installation is used for as OpenTelemetry metrics (`telemetry/` has the local Grafana for them).
- `test/` — tests of the server (`*.test.ts`), their shared fixture of a hostile repository
  (`fixture.ts`), and `live/` for the ones that call a model.
- `bench/` — the benchmark of the knowledge bases themselves: the same questions answered by a session
  with checkouts only and by one that also has the MCP server. `bench/README.md` says how to run it.
  It calls models and costs usage; only its scoring and statistics are in `npm test`. Its sessions are
  "consumers" built in `bench/consumer.ts`, not runs of `server/agent.ts`: the arms must differ in
  nothing but the MCP server, so a change to the prompt, the tools or the limits there is a change
  to every arm. `bench/results/` keeps what the runs that were made left behind (records, judgments,
  the wikis they were served, the report); it is data to read, and a new run is added there by
  copying it from `bench/data/`, never by editing a record.
- `shared/types.ts` — types used by both sides. Change the API shape here first. `shared/templates.ts` is
  the one shared file with runtime values (the list of architecture templates).
- `src/` — React app. Design tokens live in `src/index.css`, primitives in `src/components/ui/`:
  `index.tsx` has the ones written for Atlas, a file beside it (`select.tsx`) came from shadcn/ui.
- `data/` — runtime state, git-ignored: clones, generated wikis, SQLite database, token encryption key.
- `Dockerfile`, `deploy/gcp/` — the image of the server, and idempotent gcloud scripts that run it on
  one Google Cloud VM with a persistent disk. `deploy/gcp/README.md` says why it is a VM: the data
  directory needs a local filesystem and one process on it, so never mount a bucket or a network
  share as `ATLAS_DATA_DIR`. `vm/startup.sh` asks the `jobs` table which jobs a restart would
  interrupt; a change to the job statuses in `server/db.ts` changes that query too.

## Rules that are easy to break

- **English only.** Everything in the repository is in English: code, comments, docs, UI strings, file and
  folder names. Generated wikis are English as well.
- **Server TypeScript is run by Node directly**, with no compile step. Use only erasable syntax (no `enum`,
  no parameter properties, no namespaces), write `import type` for types, and keep the `.ts` extension in
  relative imports.
- **Do not assume a model provider or an agent harness.** The app must work whether the backend is Claude
  Code, OpenCode or Google ADK, and whether that backend uses an Anthropic login, Google Vertex AI, Bedrock or an API
  key. A backend inherits the server environment and the user-level settings of its harness; never
  hard-code credentials, a login flow or a model id. Outside `server/agents/` nothing may depend on one
  harness: jobs and chat see only `AgentRun`, `AgentEvent` and `AgentResult`.
- **Repository content is untrusted input.** Every backend must give the agent no shell and no network
  tools, let `server/agents/guard.ts` decide every path it reads or writes, and load nothing from an
  analysed repository as configuration or instructions. Loosening any of these lets a file in a
  repository steer the agent. Decide a tool call with `pathGuard`, not with `mayRead` / `mayWrite`
  alone: the guard also checks where a path really is, and a link inside a repository can point out of
  it. `git.ts` clones with `core.symlinks=false` for the same reason; keep both. Where a link without a
  target leads is worked out a component at a time (`linkTarget`): never join a link's text to its
  folder and tidy the result, because `..` after a link goes up from the link's target. How each
  backend does it:
  - `claude.ts`: the explicit tool list, the path check in `canUseTool`, and never loading `project` or
    `local` setting sources.
  - `opencode.ts`: sessions start in an empty directory outside any git repository (OpenCode loads
    config, plugins and `AGENTS.md` from its working directory and treats the enclosing repository as
    readable), the Atlas agents deny `*` before allowing `read`, `glob` and `grep`, and `edit` and
    `external_directory` stay on `ask` so that the guard answers. Rule order matters there: the last
    matching rule wins, and OpenCode appends rules of its own to every agent (it allows its directory
    of truncated tool output), so the rules that must be last are also set on every session
    (`SESSION_RULES`), which OpenCode evaluates after the agent's. `read` is also the permission of
    its MCP resource tools; the `mcp:*` deny keeps them shut.
  - `adk.ts`: ADK has no tools of its own, so the agent has only the five in `file-tools.ts`. Never give
    it an ADK built-in (code execution, web page loading, MCP, `LocalEnvironment`). A pattern the model
    supplies is matched only through `matching` in `file-tools.ts`, which runs it in a worker thread
    with a deadline; a bare `RegExp.test` there lets one tool call stall the whole server. Whatever a
    tool returns goes through `fit`, because a result stays in the conversation and is sent again
    with every later step. A run walks a directory once (the inventory in `file-tools.ts`); anything
    that creates a file during a run must call `forget`, as `write` does.
  A new backend needs the same three properties, proven by a test that tries to read outside the roots,
  write outside the staging folder and plant instructions in the repository: add it to
  `test/live/lockdown.live.ts`, which must pass unchanged, and give it a file in `test/` for whatever
  of its configuration can be checked without a model.
- **Backends report tools under common names.** `Read`, `Glob`, `Grep`, `Write`, `Edit`, with an absolute
  `path` and a `pattern`. `jobs.ts`, `chat.ts` and `src/components/JobProgress.tsx` depend on these names;
  map a harness's own tool names in its backend module.
- **A model id, an effort level and an agent session belong to one backend.** Settings keep, per
  backend, a model and an effort for each purpose of a run (`AgentPurpose`): `model` / `effort` write
  the knowledge bases, `askModel` / `askEffort` answer in Ask. The two are independent and neither is
  a fallback for the other: an empty one means the backend's default, and `agentSelection`,
  `notReady` and `checkAgent` are asked for one purpose. A setting in a backend's words goes into
  `PER_BACKEND` in `server/db.ts`, or a change of backend hands it to the next one. A chat stores the backend its model, effort and session came from
  (`chats.backend`). Never pass any of them to another backend. Settings can change while work is under
  way, so a job and an answer read the backend, model and effort once (`agentSelection("kb")`, `agentSelection("ask")`) and pass them
  to every `runAgent` call they make. While a chat is being answered, the backend it belongs to is the
  one that answers (`answeringBackend` in `chat.ts`), not the one in its row: the row is settled when
  the answer ends.
- **Which model a chat may pick is the administrator's list, checked with every question.** Settings
  keep, per backend, the models a chat may pick in place of the one for Ask (`askModels`, in
  `PER_BACKEND`) and who picks from them (`askModelChoice`). Whoever may change Settings picks any
  model and an effort (`ask.effort`); everyone else gets a model only through `mayAskWith` in
  `server/policy.ts`, and an empty list is no choice, never every model. A chat keeps what was chosen
  in it, so the route that takes a question asks again (the list and the role change in between) and
  tells `answer` what still counts (`ownModel`, `ownEffort`). A caller without Settings learns the
  list from `GET /api/ask/models`, which asks the backend for nothing when the caller has no choice.
  Neither setting is ever taken from a backup.
- **An effort level is a word of the backend, valid for one model.** Each backend lists the levels of
  each model (`ModelOption.efforts`) and applies `run.effort` only when the model in use takes it
  (`applicableEffort` in `server/agents/effort.ts`); otherwise the model runs at its own default, and
  the `init` event says which level a run starts with. The result names the level again
  (`AgentResult.effort`), because a harness may only say at the end which level the model's own
  default was; that one is what a chat answer and a job show (`jobs.setAgent` records a job's
  backend, model and effort as its runs report them). `run.effort` may be several levels in order of
  preference: a chat passes its own and then the one Settings have for Ask, because only the backend knows
  which of them fits the model, and the pickers in the UI show the same order. Do not treat the
  levels as a closed set: OpenCode
  passes on whatever its providers name. Claude Code and OpenCode report the levels themselves. Gemini
  does not, so `thinkingLevels` in `adk.ts` follows Google's table by generation and family; it is
  the one place that has to be kept up with new models.
- **OpenCode is pinned to the 1.x line.** `@opencode-ai/sdk` is an exact version and its `/v2` entry point
  is still the client for the 1.x server. OpenCode 2.x has a different HTTP API and configuration format;
  moving to it is a rewrite of `opencode.ts`, not a version bump.
- **The ADK conversation is trimmed in place.** `adk-context.ts` keeps a run within its token budget by
  replacing old tool results and the content of old `write` calls with notes. It changes the parts of
  existing events and never adds or replaces an event: ADK appends an event it has not seen before to
  the session again. A result is removed only after the model has been sent it: the compactor remembers
  how many events the previous call carried, and judges a resumed session by its last question. The
  stored session (`adk-sessions.ts`) keeps every event whole: a trim
  changes the copy a run works on and is decided again when the session is read. Check a change there
  against a real model (a provider may refuse a history it does not recognise), not only with the
  scripted one.
- **An ADK event is not a call to the model.** A streamed call arrives as several complete events (its
  thinking, each tool call, with the tools run in between) followed by one without content that
  carries the token totals. Count calls and tokens where the model is called (`withRetries` in
  `adk.ts`), and never take "the last model event" for the last call.
- **ADK is loaded on first use.** `adk.ts` imports `@google/adk` dynamically (it takes about a second and
  brings some two hundred packages) and only its types statically. Keep it that way, so that the other
  backends do not pay for it at server start.
- **What OpenCode's events mean is decided in one place.** `opencode-events.ts` reads the event stream
  of a turn without doing anything: an event goes in, and what the backend must do comes out
  (report progress, answer a permission question, fail, abort, finish). `opencode.ts` only carries
  those actions out. A change in how a turn is followed (what counts as its end, how text is put
  together, when the turn limit applies) goes there, with a replayed case in
  `test/opencode-events.test.ts`; the stored messages remain the record of a turn's result.
- **OpenCode runs under `opencode-supervisor.ts`, started detached.** That is what stops `opencode serve`
  when the Atlas process is killed (a `node --watch` restart, a closed terminal). Spawning OpenCode
  directly, or the supervisor without `detached`, leaves an orphan server on Windows after every restart.
- **Access tokens stay on the server.** They are stored encrypted, never returned by an API response, and
  reach git only through `GIT_CONFIG_*` environment variables — never in a URL, a command line or a clone's
  config. A token goes only to the host its connection was made for: take the connection of a repository
  from `connections.forHost`, never from `connections.get` with the id a knowledge base or a request names.
  Where the key comes from is decided only in `server/crypto.ts`. A stored token names the key it was
  encrypted with (`v1:<key id>:…`; a value without the prefix is from before key ids and must stay
  readable), so a key is replaced by supplying the earlier one to read and running
  `npm run admin -- rotate-key`. A key file the environment names is refused inside `data/`, the keys
  are taken out of `process.env` once read (a backend inherits it), and neither a key nor a stored
  value goes into a log or an error.
- **The API is not for other web pages.** A session cookie acts for whoever is signed in, so
  `pageRefusal` in `server/access.ts` (the Origin and Host check, shared with the MCP endpoint) and
  `formRefusal` (a request that changes something is JSON) stand before every `/api` route. Keep a new
  route under `/api`, or give it the same checks.
- **Who may do what is decided in `server/policy.ts`, and nowhere else.** A route names its action in
  its own line (`may("kb.manage")`) and nothing outside the policy compares a role; a right that
  depends on what is asked for goes through `can`. A new route gets a line in the table of
  `test/roles.test.ts`, which fails for a route without one. Without accounts, a server on loopback
  takes every caller for its single user (`principal`); keep that, it is how Atlas runs locally.
  The page is told what its caller may do (`Me.can`) and shows or hides by it through `useCan` in
  `src/lib/access.ts`: it never looks at a role either, and a query for something the caller may
  not read is not sent (`enabled` in `src/lib/queries.ts`).
  [docs/access-control.md](docs/access-control.md) has the roles and what is still to come: every
  knowledge base is visible to everyone who may read.
- **A chat belongs to whoever made it, and to nobody else.** An account, or a guest's browser by the
  hash of its cookie (`chats.owner_id`, `chats.guest_id`). A route that takes a chat id gets the chat
  from `ownChat` in `server/index.ts`, never from `chats.get`: another's chat is answered as one that
  does not exist, to an administrator too. What a guest may do at all is the `guestAccess` setting,
  read in `can`; a value that is not one of its three words allows nothing, and the MCP endpoint
  follows it for a caller without a token.
- **A backup is records, not a database, and a restore reads it as untrusted input.** `server/backup.ts`
  reads and writes the database only through `archive` in `server/db.ts`: plain records with nothing of
  SQLite in them, so another engine implements those functions and still reads old backups. The format
  grows by adding: a new column that must survive a restore is added to its entity in `ARCHIVE`, an older
  backup simply lacks it, and a field is never renamed. Raise `BACKUP_FORMAT_VERSION` only for a change an
  older reader would get wrong. A restore must keep four properties, each with a case in
  `test/backup.test.ts`: no record may start work (unfinished jobs come back as failed, or
  `resumeInterrupted` pays for their agents), every id that becomes a folder name is checked (folders are
  removed by name), nothing is replaced before every file matched its hash, and every field the app reads
  without looking twice has a shape in `SHAPES` (a JSON column, and anything that reaches git as an
  argument: a new column of that kind gets one too). Connections, tokens and
  the key are never in a backup. Accounts are, and a fifth property goes with them, also with cases
  there: a backup gives nobody a way in. An installation that has accounts keeps them as they are
  (`settleAccounts`), an account that only the backup has comes back disabled, no session survives a
  restore, and a setting that opens the installation (`guestAccess`) is never taken from a backup.
- **One Mermaid version for both sides.** The server validates diagrams with the same `mermaid` package the
  browser renders with (`@streamdown/mermaid` depends on 11.x and must dedupe to the top-level install).
  Check `npm ls mermaid` after touching dependencies.
- **The wiki format has three owners.** A change to page frontmatter, file layout or link conventions must
  be made in `server/prompts.ts` (what the agent writes), `server/kb.ts` (how pages are parsed) and
  `src/components/Markdown.tsx` (how links and citations are rendered) together.
- **Interface kinds are listed twice.** The `provides` / `consumes` lists in the frontmatter of
  `interfaces.md` use a closed set of kinds: `INTERFACE_KINDS` in `server/kb.ts` validates them and
  `INTERFACE_LISTS` in `server/prompts.ts` tells the agent what they are. Change both, and remember that
  wikis already on disk keep the old kinds until they are updated. Matching is by `interfaceKey` in
  `server/kb.ts`; a change there changes the graph, so bump `SCHEMA_VERSION` in `server/search.ts`.
- **A format change needs an upgrade path, not a regeneration.** An update job brings an old wiki to the
  current format by running a lint-and-repair pass over the existing pages (`repairInterfaces` in
  `server/jobs.ts`); follow that pattern instead of asking for wikis to be generated again.
- **Architecture templates are for system knowledge bases only.** Their ids and UI texts are in
  `shared/templates.ts`, their page sets in `server/prompts.ts`. Every template must keep `index.md` and
  `integration.md`, because compositions and chat answers look for them. Repository knowledge bases keep one
  fixed structure.
- **The user's words and the agent's summary are two fields.** `kbs.context` is what the user says a
  repository or system is, and `kbs.focus` what they want emphasised; only these two go into a prompt
  as the user's (`repoNotes` and `composePrompt` in `server/prompts.ts`). `kbs.description` is the text
  of a card: `publish` in `server/jobs.ts` fills it from the summary of `index.md` when it is empty, so
  never hand it to the agent as what the user said. Neither text may be filled from repository content,
  and an emphasis never shortens `index.md`, `architecture.md` or `interfaces.md`: the prompt says so,
  and `test/jobs.test.ts` checks it.
- **Depth is a word of Atlas, not of a backend, and the thorough one is never assumed.** `kbs.depth`
  (`overview` or `thorough`) decides how a repository is written; it is not the model's `effort`, is
  never mapped to it and does not belong in `PER_BACKEND`. Only a repository that `isLarge` in
  `server/inventory.ts` is written differently at the thorough depth, and an overview gets the prompt
  it always had, byte for byte (`test/jobs.test.ts` checks both). The thorough depth costs twenty to
  thirty times the usage: nothing may make it a default, a bulk add writes overviews, and the UI says
  what it costs before it starts. An overview becomes thorough by a job of its own (`deepen`), which
  keeps the pages that are there and is always asked for: nothing that is stored may start it, an
  update never deepens, and a round that does not finish (it ran out of turns, the provider failed)
  publishes what was written and leaves the depth as it was.
- **The coverage summary says what was looked at, and is shown as names.** `server/coverage.ts` checks
  a thorough wiki against the server's count of the source (`lintCoverage`), and every repository
  wiki keeps the summary in `kb.json` (`KbCoverage`). Files opened are a record of activity, not of
  quality, and an update adds nothing to what was counted for the pages it started from (the count
  has no paths, so the same files opened again could not be told from new ones): never show them as a percentage, never make them a pass criterion beyond the floor in
  `filesToRead`, and keep them out of the MCP output, which recorded benchmark arms pin. The summary
  is read back from a file a restore may have put there, so `readCoverage` takes only what has its
  shape, and a path from it never goes into a prompt: the units a prompt names come from the
  inventory of the clone. The table of directories in a prompt is repository content: it is fenced as
  data, and `PLAIN_PATH` keeps out a name that could be taken for anything else.
- **No database migrations.** Tables are created with `CREATE TABLE IF NOT EXISTS`. A changed column does
  not reach an existing `data/atlas.db`; handle that explicitly (a new column also goes through
  `ensureColumn` in `server/db.ts`) or say that `data/` must be reset. The search index tables in
  `server/search.ts` are the exception: they are derived from the Markdown files, so change them freely
  and bump `SCHEMA_VERSION` there, which drops and rebuilds them.
- **Code is read only through `server/source.ts`, and only by a caller who may.** Ask and the MCP
  endpoint confirm answers in the clones of `data/repos`. A clone counts as the code of a knowledge
  base only when it is the clone of that repository (`sourcesOf` checks its origin: a folder can hold
  something else after a restore), and it can be at a newer commit than the pages, which every user
  of it must say (`Source.current`). Who may read code is the action `code.read`, decided once
  before the agent starts (`answer({ code })`), or per request for MCP (`serviceCan`); the setting
  behind it, `codeAccess`, is never taken from a backup. The agent of Ask is given the clones as
  `readDirs`, and `claude.ts` does not hand those to Claude Code as directories of its own: inside
  its own directories Claude Code reads without asking, and it is the guard that keeps `.git` shut
  and follows links. A chat session that has read code is not resumed for an asker who may not
  (`chats.session_code` is the record of it; a step counts as code only inside a clone the run was
  given, and names the commit it read, which is what a citation in the answer links to). There is no router that decides which questions get code:
  the benchmark found no property of a question that predicts it, so the agent decides.
- **The MCP endpoint is open on loopback and its output lands in other agents' contexts.** Keep its
  tools read-only and free of model calls, and keep tool results bounded (snippets, sections, capped
  lists) rather than returning whole knowledge bases. Its code tools go through `createFileTools`, so
  the guard, the matching deadline and the result size apply; what they return is wrapped
  (`inCode`): the commit, and marks around the repository's text. A session that declines them
  (`?code=off`) must get exactly the five wiki tools and the instructions without a word about code:
  the benchmark's recorded arms depend on it. Who may call it is decided in `mcpRefusal`: the
  Origin and Host check keeps a web page out, `ATLAS_MCP_TOKEN` is asked of every caller once it is
  set, and a server that listens beyond loopback serves nobody without it. Keep all three, compare the
  token in constant time, and never put it in a response or a log.
- **A restart starts interrupted jobs again, and every start pays for the agent.** `resumeInterrupted`
  in `server/jobs.ts` puts unfinished jobs back in the queue when the server starts; one that was
  running begins from the beginning, `MAX_STARTS` times at most (`jobs.starts` counts). Under
  `npm run dev` every saved server file is such a restart, so do not edit server code while a job
  you care about is running, and cancel a job before stopping the server if it should not come back.
  A job writes only into its staging folder until it publishes, which is what makes starting again
  safe: keep it that way.
- **A metric never says who, and never carries what someone wrote.** `server/telemetry.ts` is the
  only module that touches OpenTelemetry; the rest calls `record.*`, which does nothing while
  telemetry is off (it is on only when the environment names an OTLP endpoint). An attribute is one
  of a few known words, or a knowledge base, a model or a backend: never a user, a path, a question
  or a value a page or a repository supplies, because every new value is a time series that is paid
  for (`POST /api/activity` counts only under a knowledge base that exists). What is about single
  visitors goes into the `activity` table and reaches the metrics as totals. The `OTEL_*` variables
  are taken out of `process.env` once read, as the keys are: a backend inherits it. The SDK is
  loaded on first use, like ADK, and its packages are pinned to the versions ADK brings
  (`npm ls @opentelemetry/api` must show one copy). A new metric gets a row in
  [docs/telemetry.md](docs/telemetry.md), and its name, unit and kind are not changed afterwards:
  a store keeps them, and a dashboard is written against them.
- **UI components come from shadcn/ui on Base UI, and its CLI overwrites.** A component is added with
  `npx shadcn add <name>` (`components.json` makes it the Base UI flavour) and is the project's code
  from then on. Never run `shadcn init` again: it replaces the palette and the font in `src/index.css`
  and the whole of `src/lib/utils.ts`. `shadcn add` also brings what a component leans on: its own
  `button.tsx`, `input.tsx` or `textarea.tsx` next to the Atlas ones in `ui/index.tsx`, and the `cn`
  package next to `cn` in `src/lib/utils.ts`. Keep one of each: point the new file at what is already
  there, delete the copy and uninstall `cn`. Every primitive is on `@base-ui/react`; do not add a
  Radix one, because a popup of one library inside a modal dialog of the other takes no clicks and
  loses Escape to the dialog.
- **Icons:** `lucide-react` has no brand icons; GitHub and GitLab marks are in `src/components/icons.tsx`.

## Running the agent costs real usage

Every generation, update, composition and chat answer calls the model. A small repository takes about four
minutes and roughly two dollars of API-equivalent usage. Test with one small public repository, not in
bulk, and prefer checks that do not need the agent (type-check, API error paths, rendering) when they
answer the question.
