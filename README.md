# Atlas — architecture wikis of a system, written from its git repositories

A proof of concept: a web app that turns git repositories (GitHub, GitLab) into architecture wikis,
composes several of them into system-level wikis, and answers questions over all of them. It is for
people who have to find their way in a system that is spread over many repositories: what the parts
are, how they connect, where to look.
The writing is done by a coding agent running on the same machine. Which agent harness drives it is a
setting: Claude Code (through the Claude Agent SDK), OpenCode, or Gemini through Google's Agent
Development Kit.

| Stage | What it does |
| --- | --- |
| 1. Repository knowledge bases | Pick repositories by URL or from a GitHub/GitLab connection. For each one the agent clones it, explores the code with read-only tools and writes Markdown pages with Mermaid diagrams. "Update" revises only the pages affected by new commits. You can say what a repository is and what the agent should emphasise. |
| 2. System knowledge bases | Select several knowledge bases and compose the level above them: the system in its context, how the parts connect, integration contracts, end-to-end flows. The description follows an architecture template of your choice (C4 model, arc42 or 4+1 views). Sources and template can be changed later, and systems can be sources for larger systems. |
| 3. Ask | A chat with an agent that reads the wikis, confirms the details in the code of the repositories, and answers in Markdown with diagrams and links to the pages and source lines it used. Answers can be copied as Markdown. |
| 4. Use from other agents | An MCP endpoint lets any other agent session find the wiki of the repository it is working in, search all wikis and read pages, and search and read the code behind them when it has no checkout. See [Use the knowledge bases from another agent](#use-the-knowledge-bases-from-another-agent). |

Atlas began as knowledge bases for LLM agents, and other agents can still read the wikis over MCP. Its
own benchmark ([bench/results/REPORT.md](bench/results/REPORT.md)) found that an agent which can read the
code answers as well without the wikis, so they are offered to agents as an option and not as the
reason to run Atlas. What the wikis are worth to a person has not been measured.

The research behind the design is in [reports/knowledge-bases-from-git-repositories.md](reports/knowledge-bases-from-git-repositories.md);
the source notes it was written from are in [research_notes/](research_notes/knowledge-bases-from-git-repositories/).

## Run it

Requirements: Node.js 22.18+ (uses native TypeScript execution and `node:sqlite`), git, and an agent
backend able to reach a model provider on this machine. Claude Code and Google ADK come with the app;
OpenCode has to be installed separately.

```bash
npm install
npm run build
npm start
```

Then open http://127.0.0.1:4417. For development with hot reload use `npm run dev` (web on :5317, API on :4417).

The [Dockerfile](Dockerfile) builds an image of the server with the web app, git and OpenCode; state
stays outside it, in the directories mounted at `/data` and `/home/node`.
[deploy/gcp/](deploy/gcp/README.md) runs that image on one Google Cloud VM with a persistent disk.

`npm test` runs the server tests in under half a minute without calling a model: the rule that decides
where an agent may read and write, the file tools, the sandbox configuration of each backend, who may call
the MCP endpoint, and the job pipeline from the queue to the published wiki (with real git on a local
repository and a scripted agent). `npm run test:live`
tries the same sandbox with the real harnesses and real models, for the backends a model is named for in
`ATLAS_TEST_CLAUDE_MODEL`, `ATLAS_TEST_OPENCODE_MODEL` and `ATLAS_TEST_ADK_MODEL`; that one costs usage.

### Agent backend and model provider

Atlas does not have its own model credentials and does not run the model loop itself. It drives an agent
harness — a *backend* — which is chosen in Settings. Each backend inherits the server's environment and
the user's own configuration of that harness, so it uses whatever the harness is set up for on the machine.

**Claude Code** (default; the Claude Agent SDK ships its own binary):

- **Anthropic subscription or Console login** — run `claude auth login` once.
- **Google Vertex AI** — set `CLAUDE_CODE_USE_VERTEX=1`, `ANTHROPIC_VERTEX_PROJECT_ID`, `CLOUD_ML_REGION` and
  authenticate with `gcloud auth application-default login`. Put the variables in the environment, in `.env`
  next to the app (see [.env.example](.env.example)), or in the `env` block of `~/.claude/settings.json`.
- **API key / Bedrock / Foundry** — the corresponding Claude Code variables work the same way.

**OpenCode** (install it yourself, for example `npm install -g opencode-ai`; tested with 1.19.6):

- Atlas starts `opencode serve` on loopback when it needs it and stops it after five idle minutes, or
  when Atlas itself stops, even if it is killed (a small supervisor process watches for that).
- Any provider OpenCode is connected to can be used: one added with `opencode providers login`, or one
  that OpenCode picks up from environment variables. For Google Vertex AI set `GOOGLE_CLOUD_PROJECT` (and
  `GOOGLE_CLOUD_LOCATION`) and authenticate with `gcloud auth application-default login`. `opencode models`
  shows what is available.
- A Claude subscription cannot be used through OpenCode; that is Anthropic's policy, not a limit of Atlas.
- The cost shown is OpenCode's own figure, which is zero for a model it has no price for.

**Google ADK** (Gemini; the Agent Development Kit comes with the app, nothing to install):

- ADK is a framework, not a coding agent: it runs the model loop, and Atlas supplies the instructions and
  the file tools. There is no harness configuration to inherit, only the environment.
- **Google Vertex AI** — set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT` and
  `GOOGLE_CLOUD_LOCATION`, and authenticate with `gcloud auth application-default login` or a
  service-account key in `GOOGLE_APPLICATION_CREDENTIALS`.
- **Gemini API** — set `GEMINI_API_KEY` instead.
- Choose the models in Settings. The list holds the Gemini text models the provider reports; on Vertex AI
  each one is also checked with a token count (a call that is not billed), because the listing
  includes models a project cannot call in its location. A model that is missing can be typed in
  (Model → *Custom model id*), and `ATLAS_ADK_MODEL` sets the one used when nothing is chosen. ADK has
  no default model of its own: until one is chosen for the knowledge bases, Settings says so and jobs
  are refused at once, and the same goes for Ask and its questions.
- A call to the model that fails with a rate limit or a short outage is tried again, up to three times
  over about half a minute; the job log says so.
- No cost is shown, because ADK reports token counts without prices; jobs and answers show the tokens
  instead (as they do for every backend). Chat sessions are kept in the Atlas database,
  so a chat goes on after a server restart.
- A conversation has a size limit, 150,000 tokens unless `ATLAS_ADK_CONTEXT_TOKENS` says otherwise
  (0 switches it off). ADK sends the whole conversation with every step, so past the limit the oldest
  file content is taken out of it, down to half the limit: what `read`, `glob` and `grep` returned,
  and the text of pages already written. The calls stay, with a note in place of the content, and
  the agent reads a file again when it needs it; the job log says when this happens.
- This backend has been run against Gemini on Vertex AI with a Flash model: the agent check, chat
  answers and the generation of one small repository. Updates, compositions, large repositories and
  the Gemini API key route have not been tried with it yet.

Settings → *Run agent check* does a one-turn round trip and shows the provider, model and any error,
once for the knowledge bases and once for Ask when the two are set differently.

Settings hold two models: one that writes the knowledge bases (generation, updates and compositions)
and one that answers in Ask, which a chat can override with its own. The two are independent, so the
wikis can be written by a large model while questions go to a faster one, and neither is a fallback
for the other: where none is chosen, the backend's default is used. The lists come from the backend
itself, so they show what this machine's providers offer. A model belongs to its backend: Atlas remembers
both choices per backend, and a chat that was answered by one backend starts a new agent session, without
the earlier questions, when it is continued with another. With Claude Code and Google ADK a model id
that is not listed can be typed in as a custom one. A backend remembers its list; the button next to
the model in Settings asks it again, and when a list is empty, out of date or could not be checked in
full, the reason is shown under it. A job uses the backend and model that were chosen when it started,
whatever is changed in Settings while it runs. An installation from before Ask had a model of its own
starts Ask on the model it was answered with until then.

Next to each model is its effort: how much the model thinks before it answers. Settings hold one for
the knowledge bases and one for Ask, and a chat can pick its own level next to its model. The levels are those of the chosen model, in
the backend's own words, and no level means the model decides:

| Backend | What a level is | Levels |
| --- | --- | --- |
| Claude Code | the effort of the Agent SDK | `low`, `medium`, `high`, `xhigh`, `max`, as Claude Code reports them for each model (older models have no `xhigh`, some have none) |
| OpenCode | a variant of the model | whatever the provider's model takes, from `none` and `minimal` to `xhigh` and `max`; many models have none, and the default model of OpenCode offers none because Atlas does not know which model it is |
| Google ADK | the thinking level of Gemini | `low`, `medium`, `high`; also `minimal` for Flash models from 3 to 3.6 and `xhigh` for the largest Gemini 4 models; Gemini 2.5 gets the three levels as token budgets |

A level belongs to its backend like the model does, and a level the model in use does not take is not
applied: a chat's own level then gives way to the one Settings have for Ask, and when that does not fit either,
the model runs at its own default. A higher level is slower and uses more tokens. The level an answer
was written at is shown under it next to the model. A job shows the same on the Jobs page, with the
agent backend it ran on, and names the level it starts with in its log. Claude Code says which level a model runs at when none is chosen, so an answer at the default
shows that level too; OpenCode and Gemini do not say, and an answer at their default shows none. A
model id typed in by hand has no levels to choose from.

| Variable | Meaning |
| --- | --- |
| `ATLAS_BACKEND` | The agent backend where none is chosen in Settings: `claude` (the default), `opencode` or `adk`. |
| `ATLAS_CLAUDE_PATH` | A specific Claude Code binary instead of the bundled one. |
| `ATLAS_CLAUDE_SETTINGS=none` | Run Claude Code without the user's settings files (provider from the environment only). |
| `ATLAS_OPENCODE_PATH` | The OpenCode executable, when it is not `opencode` on `PATH`. |
| `ATLAS_OPENCODE_WORKDIR` | The empty directory OpenCode sessions start in. It must be outside any git repository; the default is a folder under the OS temp directory. |
| `ATLAS_OPENCODE_CONFIG=none` | Run OpenCode without the user's own configuration (providers from the environment and from `opencode providers login` only). |
| `ATLAS_ADK_MODEL` | The model the Google ADK backend uses, for the knowledge bases and for Ask, where none is chosen in Settings. |
| `ATLAS_ADK_CONTEXT_TOKENS` | How many tokens a Google ADK conversation may reach before its oldest file content is removed (default 150000, 0 for no limit). |

### Repository access

Public repositories need nothing. For private ones add a connection in Settings: a read-only token
(GitHub fine-grained PAT with *Contents: Read* and *Metadata: Read*; GitLab PAT with `read_api` and
`read_repository`). Self-hosted hosts are supported. Tokens are verified, stored encrypted (AES-256-GCM),
never returned to the browser, and handed to git through `GIT_CONFIG_*` environment variables scoped to one
host, so they never land in a clone's config, a URL or a process list. A token goes only to the host its
connection was added for, whichever connection a knowledge base names.

#### Keys and rotation

The key that encrypts the tokens is 32 random bytes and comes from one of three places:

| Source | Where the key is |
| --- | --- |
| `ATLAS_SECRET_KEY` | in the environment, base64 |
| `ATLAS_SECRET_KEY_FILE` | in a file outside the data directory (a mounted secret, another volume) |
| neither | in `data/secret.key`, generated on the first run |

The generated key needs no set-up and protects a database that is copied alone, but a copy of the whole
data directory holds the tokens and their key together; the server says so at start once a token is
stored. To keep the key elsewhere, or to replace a key:

1. Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
2. Make it the key in use (`ATLAS_SECRET_KEY` or `ATLAS_SECRET_KEY_FILE`) and name the key it replaces
   in `ATLAS_SECRET_KEY_PREVIOUS` (or `ATLAS_SECRET_KEY_PREVIOUS_FILE`). A key in `data/secret.key`
   needs no naming: while that file is there it still reads what it encrypted.
3. Restart the server. It reads every token as before and encrypts new ones with the new key.
4. Run `npm run admin -- rotate-key`. It puts every stored token under the key in use and says how
   many it rewrote and which connections it could not read.
5. Remove `ATLAS_SECRET_KEY_PREVIOUS`, and delete `data/secret.key` if the key was moved out of it.

Every stored token names the key it was encrypted with, so a missing key is reported by name instead of
as a failed clone: at start the server lists the connections whose token it cannot read. Those need the
earlier key in `ATLAS_SECRET_KEY_PREVIOUS`, or the token entered again in Settings. A backup holds
neither tokens nor a key, so connections are always entered again after a restore elsewhere.

### Accounts and roles

A fresh installation has no accounts. While it listens on `127.0.0.1`, whoever reaches it is its single
user and may do everything. **Settings → Access → Create an administrator** turns access control on. From
then on:

| Role | May |
| --- | --- |
| Guest (not signed in) | what the administrator allows: nothing, read the knowledge bases, or read and ask |
| Member | read and ask, with chats of their own |
| Editor | also add repositories, compose systems, update and delete knowledge bases, see the jobs |
| Administrator | also the agent and its models, the connections, the accounts |

An administrator makes the other accounts in Settings; each gets a temporary password that its owner
replaces at the first sign-in. There is no email and no self-registration. An account is disabled, never
deleted. A chat belongs to whoever made it, and nobody else opens it. A guest's chats belong to their
browser and are removed a week after the last question; a guest may ask 20 questions an hour per address
(`ATLAS_GUEST_QUESTIONS_PER_HOUR`).

The code of the repositories has a switch of its own in Settings, "Source code in answers": for nobody,
for whoever is signed in (the default; an agent with the MCP token counts as signed in, and so does the
single user of an installation without accounts), or for every reader. It decides whether an answer in
Ask is checked against the clones and whether the MCP endpoint offers its code tools. A page says what
its author chose to say about a repository; the code is all of it, so think before opening it to guests.

On a network address (`ATLAS_HOST`) nothing is served until the first administrator exists. The setup
page asks for a one-time token that the server prints in its log, or set `ATLAS_ADMIN_USER` and
`ATLAS_ADMIN_PASSWORD` before the first start. Guests are off there until an administrator allows them.
Set `ATLAS_SECURE_COOKIES=1` when the app is reached over HTTPS.

```bash
npm run admin -- list             # the accounts
npm run admin -- reset <name>     # a new temporary password, when one is lost
npm run admin -- create <name>    # a new administrator, when nobody can sign in
npm run admin -- rotate-key       # re-encrypt the stored access tokens with the key in use
```

### Behind a reverse proxy, under a path prefix

The web app is built for the path it is served from. By default that is `/`. To serve it under a prefix,
for example `/atlas/` behind nginx, build it with `VITE_BASE`:

```bash
VITE_BASE=/atlas/ npm run build
```

The proxy must strip the prefix (`proxy_pass http://127.0.0.2:4417/;` with the trailing slash), because the
server itself knows nothing about it. Keep these points in mind:

- Pass the browser's `Host` on (`proxy_set_header Host $http_host;`) and do not drop `Origin`: the server
  compares them on every write. Use an `ATLAS_HOST` that is not a loopback address (`127.0.0.2` binds only
  the loopback interface of Linux, yet counts as a network address, so accounts are required).
- Turn buffering off (`proxy_buffering off;`) and give the location long timeouts: chat answers and job
  logs are server-sent events.
- Rewrite the cookie path (`proxy_cookie_path / /atlas/;`) so the session cookie does not reach other apps
  on the same host. Set `ATLAS_SECURE_COOKIES=1` only when the site is served over HTTPS.
- `npm run dev` ignores `VITE_BASE` unless you set it, so development stays on `/`.

Every knowledge base is visible to everyone who may read at all. Visibility per knowledge base, teams and
single sign-on are described in [docs/access-control.md](docs/access-control.md) and not built.

### Backup and restore

```bash
npm run backup                          # into data/backups/atlas-backup-<time>; the server may be running
npm run backup -- /path/to/new-folder   # or into a folder of your choice
npm run restore -- /path/to/backup      # into an empty installation; stop the server first
npm run restore -- /path/to/backup --replace
```

A backup is a folder with everything that cannot be made again: the wikis (`kbs/<kb-id>/`, the Markdown
pages and `kb.json`) and the records of the database as JSON lines (`db/<entity>.ndjson`: knowledge bases,
jobs with their logs, chats, accounts, settings), plus a `manifest.json` with the format version and the SHA-256 of
every wiki file. It is always whole. That is a few megabytes, because what is large can be made again and is
left out: the clones are fetched when a knowledge base is next updated, and the search index is built from
the restored files.

A backup holds no access token and no key. Connections stay with the installation they were added to: after
a restore on another machine, add them again in Settings, and the repositories of their host use them.
It does hold the accounts with the hashes of their passwords, so keep it where the data folder may be kept.

Accounts are restored by one rule: an installation that has accounts keeps them. Its passwords and roles
are not changed by a backup, an account of the backup is the account of the same name, and one that
exists only in the backup comes back disabled until an administrator enables it. An installation without
accounts takes the ones of the backup as they are. Either way nobody is signed in afterwards, and neither
what guests may do nor who may read code is taken from a backup. Clones are not in a backup: after a
restore answers come from the pages alone until an update has cloned a repository again.

Restoring replaces the knowledge bases, jobs, chats and settings of an installation with the ones of the
backup. An installation that has any is replaced only with `--replace`, and is backed up first (into
`data/backups/before-restore-<time>`). Every file is checked against the manifest before anything is
replaced, and every record against what the app can read: a backup may come from another machine, so it is
not taken at its word. A job that was unfinished when the backup was made comes back as failed, so restoring
never starts an agent. A file whose name not every system can store (`aux.md`, or `API.md` beside `api.md`)
is left out of a backup, with a warning. A chat keeps its messages; with Claude Code and OpenCode its agent starts without the memory
of them, because those sessions are kept by the harness, not by Atlas.

Do not copy `data/atlas.db` instead: while the server runs, the newest writes are in `atlas.db-wal` beside
it. The backup does not depend on SQLite: it is read and written through `archive` in `server/db.ts`, so it
would also be the way to another database engine.

## Telemetry

Atlas can report what it is used for as OpenTelemetry metrics: visits and time spent per wiki,
sign-ins, jobs and how long they take, tokens per model, clone times, disk per repository. It is
off until `OTEL_EXPORTER_OTLP_ENDPOINT` is set. `docker compose -f telemetry/docker-compose.yml up -d`
starts Grafana with a dashboard for it on <http://localhost:3300>;
[docs/telemetry.md](docs/telemetry.md) has the metrics and where to send them in production.

## How it works

```mermaid
flowchart LR
  ui["Web UI<br/>React + Vite"] -->|"REST + SSE"| api["API server<br/>Hono on Node"]
  api --> db[("SQLite<br/>jobs, chats, connections")]
  api --> queue["Job queue<br/>in-process"]
  queue --> git["git<br/>blobless clone, diff"]
  queue --> agent["Agent runner<br/>Claude Code, OpenCode or Google ADK"]
  agent -->|"reads"| clone["Repository clone"]
  agent -->|"writes .md"| kbs["Knowledge bases<br/>Markdown on disk"]
  queue --> lint["Mermaid lint<br/>parse and repair loop"]
  api -->|"chat: read-only agent"| kbs
  kbs --> index["Search index and relationship graph<br/>SQLite, derived"]
  others["Other agents<br/>any MCP client"] -->|"MCP: find, search, read, relationships"| api
  hosts["GitHub / GitLab API"] --- api
```

- `server/agent.ts` is the only place the rest of the app talks to the agent through: a prompt and
  directories go in, a stream of events and a final result come out. Behind it, `server/agents/` holds one
  module per backend (`claude.ts`, `opencode.ts`, `adk.ts`), the path rule they all share (`guard.ts`)
  and Atlas's own file tools for a backend that has none (`file-tools.ts`). Adding a harness, or a cloud
  runner, means adding a module that implements the `AgentBackend` interface.
- `server/prompts.ts` defines what a knowledge base is: the page set, the page format, citation and diagram
  rules, and the instructions for composing and for answering.
- `server/jobs.ts` runs generate / update / compose jobs: sync the clone, run the agent into a staging
  folder, validate the interface lists and every Mermaid diagram (the agent repairs what fails to parse),
  then swap the staging folder in. Jobs are stored, so a server that starts again takes over the ones the
  previous process left unfinished.
- `server/chat.ts` answers questions with a read-only agent over the knowledge-base folder and, for an
  asker who may read code, the clones of the repositories in the chat's scope (`server/source.ts` says
  which clones those are). The pages are the map and the code is where details are confirmed: the agent
  decides per question whether it needs more than the map.
- `server/mcp.ts` serves the knowledge bases, and the code behind them, to other agents over MCP, and
  `server/search.ts` keeps the full-text index and the relationship graph behind it. Neither calls the model.

### What a knowledge base is

```
data/kbs/
  CATALOG.md               entry point for agents: systems with the ids of their repositories, then the
                           repositories that belong to no system
  <kb-id>/
    kb.json                provenance: repository, branch, commit, generation time, or composed-from list;
                           for a repository also its provided and consumed interfaces, and what the
                           pages cover of its source (see "Depth and coverage")
    index.md               what this is + every page with a one-line summary
    architecture.md        C4-style context and container/component views
    interfaces.md          what the repository provides and consumes (the input for system-level wikis)
    components/*.md, flows.md, data-model.md, development.md, glossary.md   as the repository warrants
```

That is the layout of a repository knowledge base. A system knowledge base has `kb.json`, `index.md` and
`integration.md`, plus the pages of its architecture template (see below).

`CATALOG.md` is a hierarchy rather than a list of everything. A system has one descriptive line and names
its repositories by id; a repository inside a system has no line of its own, because the system's `index.md`
describes it. With hundreds of repositories the catalog therefore stays short as long as they are grouped
into systems, and systems can be nested.

### Interfaces and the relationship graph

`interfaces.md` describes what crosses the repository boundary twice: as "Provides" and "Consumes" tables
for readers, and as two lists in its frontmatter for machines.

```yaml
provides:
  - kind: package
    name: "@fastify/cors"
consumes:
  - kind: package
    name: "fastify-plugin"
  - kind: http-endpoint
    name: "POST /orders/{id}/cancel"
    note: Called when a payment fails
```

`kind` is one of `package`, `http-endpoint`, `rpc-service`, `topic`, `datastore`, `cli`, `service`,
`other`. The lists hold only what another repository could be on the other side of, named the way that
other side would name it. After the agent finishes, the server parses the lists and sends the agent back
to fix them if they are missing or invalid, the same way it does for diagrams.

The relationship graph is the join of these lists across repositories: a repository that consumes
`package "fastify-plugin"` depends on the one that provides it. Names are normalised before matching
(package versions are dropped, `:id` and `{id}` in endpoint paths are the same, an endpoint written without
a method matches any method), and nothing is inferred: a relationship spelled differently on the two sides
is not in the graph. The graph answers `get_relationships` over MCP, and the matches are handed to the
agent that composes a system knowledge base as its starting inventory.

A wiki written before the lists existed gets them on its next **Update**, even when the repository has no
new commits; only the frontmatter of `interfaces.md` changes then. Until that happens the repository is
reported as "not covered" instead of being shown as having no dependencies.

Every page starts with frontmatter (`title`, `summary`, `order`, `sources`) and cites code as
`path/to/file.ts:42`; the UI turns citations into links to the exact commit. There is no vector index:
an agent navigates catalog → index → page, and uses grep for names. The folder is plain files, so it can be
committed, diffed and read by any other agent. An agent that cannot reach the files uses the MCP endpoint,
where a full-text index stands in for grep.

### Use the knowledge bases from another agent

The server exposes the knowledge bases at `/mcp` (MCP over Streamable HTTP, stateless, read-only, no model calls), so an
agent working in some repository can consult them as if they lived on another machine. For Claude Code:

```bash
claude mcp add --transport http atlas http://127.0.0.1:4417/mcp
```

While the server listens on loopback, which is the default, the endpoint is open to every program on the
machine and closed to web pages. Set `ATLAS_MCP_TOKEN` to make every caller present a secret, and set it
before moving the server to another address with `ATLAS_HOST`: beyond loopback the endpoint refuses every
request until a token exists. A client sends the token as a bearer header:

```bash
claude mcp add --transport http atlas http://atlas.internal:4417/mcp --header "Authorization: Bearer $ATLAS_MCP_TOKEN"
```

Without a token a caller is a guest: once the installation has accounts and guests may not read, the
endpoint is closed until a token is set. The token is one secret for all agents; the web UI and its API
have accounts of their own (see "Accounts and roles").

| Tool | What it returns |
| --- | --- |
| `find_knowledge_base` | The knowledge base for a repository URL (any git remote form), or the ones that best match a few words. |
| `get_overview` | Without an id: systems with their members, and repositories that belong to no system. With an id: provenance, the systems it is part of, page paths and `index.md`. |
| `search` | Ranked page sections for names and keywords, across everything or inside a scope. A system id as scope also covers what the system is composed from. |
| `read_page` | One page as Markdown, or one section of it by heading. |
| `get_relationships` | For a repository: what it depends on and what depends on it. For a system: the relationships between its repositories and across its boundary. For a name (a package, endpoint, topic, data store): every repository that provides or consumes it. |

Listings, overviews and pages name the commit and date a knowledge base was generated from, so the calling
agent can tell when its checkout is newer than the wiki.

A caller who may read code (see "Accounts and roles") gets three tools more, over the clone Atlas keeps of
each repository. They are for an agent that has no checkout of its own: the wikis alone leave out details
that an answer across repositories needs (in the benchmark of `bench/results` a session with the wikis
and no code scored a fifth lower than one with the code), and these let it confirm them.

| Tool | What it returns |
| --- | --- |
| `search_code` | Lines of one repository that match a regular expression, optionally inside a folder or for a glob of file names. |
| `read_file` | A file of one repository with line numbers, 400 lines at a time, or the entries of a folder. A citation on a page (`src/app.ts:42`) is a path and a line to pass here. |
| `find_files` | The files of one repository whose path matches a glob. |

Every result names the commit the code is at, says so when the pages were written from another one, and
marks where repository content begins and ends. The `.git` folder is never served. An agent that works
in checkouts of its own does not need these tools in its context: connect it to `/mcp?code=off` and it
gets the five wiki tools only.

Search is lexical: SQLite FTS5 with BM25 ranking over page sections (split at headings of level 1-3), with
headings weighted above body text. It needs no embedding model, so it works with any model provider. The
index lives in `data/atlas.db`, is rebuilt for a knowledge base whenever it is published, and is brought up
to date at server start; it can always be rebuilt from the Markdown files.

`get_overview` is hierarchical in the same way as `CATALOG.md`, so that an agent never has to read a list of
every repository.

### Architecture templates

A system knowledge base follows one architecture description template, chosen when it is composed and
changeable afterwards (Edit on the system page recomposes it from the same sources):

| Template | Pages |
| --- | --- |
| C4 model (default) | `system-context.md`, `containers.md`, `flows.md`, optional `data.md`, `cross-cutting.md`, `glossary.md` |
| arc42 | one page per arc42 section, `01-introduction-and-goals.md` to `12-glossary.md`; a section the sources cannot ground is left out and named in the index |
| 4+1 views | `logical-view.md`, `process-view.md`, `development-view.md`, `physical-view.md`, `scenarios.md` |

`index.md` and `integration.md` (the contracts between parts) exist in every template, so an agent, or a
larger system composed on top, finds them regardless of the template.

Repository knowledge bases always have the same structure. They are the input every composition and every
chat answer reads, so one predictable layout matters more there than a choice of style, and most template
sections (stakeholders, deployment, quality goals) cannot be derived from a single codebase anyway.

### Depth and coverage

A repository is written at one of two depths, chosen per knowledge base:

| Depth | What is written | Measured on two large repositories (Sonnet) |
| --- | --- | --- |
| Overview (the default) | A handful of pages from a survey of the code: 4-6 for a small library, up to about 15. | 8-10 pages, 10-21 files opened, 3 minutes, $0.50-0.70 |
| Thorough | For a repository that is large by the server's count of its source (at least 200 source files in at least 5 large directories): the agent is given a table of where the source is, there is no ceiling on the number of pages, `architecture.md` ends with a Coverage table, and one more run completes what the count finds: large directories without a page, and pages written with little of their code opened. A small repository is written the same at either depth. | 25-27 pages, 231-381 files opened, about 30 minutes, $13.6-16.1 |

The thorough depth is never a default: it costs twenty to thirty times the usage. It is chosen when one
repository is added by URL, in Edit (for the next regeneration), or with **Update → Deepen** on the page
of a large repository. Deepen is a job of its own: it keeps the pages and sends the agent only what the
count finds missing or unread, and an update from new commits never does that by itself. On
micronaut-core it took an overview of 10 pages to 16 (six new, five revised) in 17 minutes for $8.46;
five pages of the largest modules were still short of the files the check asks for, and Deepen stays
on offer while that is so. A round that runs out of turns publishes what it wrote. Two blind reviews of
four wikis each (Avalonia, micronaut-core) ranked the thorough wiki first and today's overview last; one
reviewer found the thorough wiki heavy to read (about 290 KB).

Every repository wiki keeps a summary of what its pages cover in `kb.json`: the large directories of the
source, which page is about each, and how many of its source files the agent opened. The page of a
knowledge base shows it as names, never as a share: the parts no page describes, and the pages written
mostly from file listings (those also carry a note). The numbers say what was looked at, not how
accurate a page is: across 62 generations the share of files opened mostly restated the size of the
repository, and in one traced case a file counted as opened was 8,568 lines long and read in part. A wiki
written before the summary existed gets one on its next update, from the log of its jobs, without a
model call. The count of files opened is also in the log of every job, for comparing runs.

### What you can tell the agent

Every knowledge base, of a repository or of a system, takes two optional texts of yours:

| Text | What it is for |
| --- | --- |
| What is this repository / system? | Context the sources may not state: who uses it, what it belongs to, what a name stands for. A page that relies on it says that the owner states it, because there is no file to cite. |
| Emphasis | Where the wiki should go deeper, or a page it should add. It never shortens `index.md`, `architecture.md` or `interfaces.md`, which other knowledge bases are built on. |

For a repository they are entered when it is added by URL (one repository at a time), and with Edit on its
page afterwards. Saving them starts nothing: a regeneration applies them to every page, and an update from
new commits applies them only to the pages it revises. For a system they are in the compose dialog and in
Edit, which recomposes.

### Safety of running an agent over untrusted repositories

Repository content is treated as untrusted input. Whatever the backend, the agent gets only tools to read,
find and search files and to write and edit them — no shell, no network tools, no subagents — and one rule
(`server/agents/guard.ts`) decides every path: reads only inside the clone, writes only for `.md` files
inside the job's staging folder. The rule looks at a path twice, as it is written and where it really is
once links are followed, and repositories are cloned with `core.symlinks=false`, so a symbolic link in a
repository arrives as a small text file and cannot lead outside the clone. Nothing an analysed repository
ships is loaded as configuration or as instructions. How that is enforced depends on the harness:

- **Claude Code**: an explicit tool list, a permission callback that sees every call, and no project or
  local settings, so a `CLAUDE.md`, hook or MCP server inside a repository has no effect.
- **OpenCode**: it has no trust prompt and loads configuration, plugins (which are code) and `AGENTS.md`
  from its working directory and the enclosing git repository. Atlas therefore starts its sessions in an
  empty directory outside any repository, where there is nothing to load, and reaches the clone as an
  external directory. The agents Atlas defines deny every tool and then allow reading and searching;
  denied tools are not offered to the model. Access outside the working directory and every edit are set
  to ask, and Atlas answers each question with the path rule. Every session carries those rules once
  more as its own, because OpenCode adds rules of its own after an agent's (an allowance for the
  directory where it keeps truncated tool output of all sessions), and resources of MCP servers the
  user has configured are denied. The server listens on loopback with a random password.
- **Google ADK**: the framework brings no tools and reads no configuration files, so the agent has
  exactly the five file tools Atlas implements. Each one checks its path with the same rule before it
  touches the disk, and a read-only run is not offered the two tools that write. Search patterns come
  from the model, so they are matched under a deadline: one that backtracks without end is stopped
  instead of stalling the server. A run finds out once what a directory holds and answers later
  searches from that list, so a search does not walk the tree again.

Rendered Markdown is sanitised, and images may only be inline data, so a page cannot call out to a
third-party host.

## What a run costs

Measured on the first end-to-end run (two small libraries, `fastify/fastify-plugin` and `fastify/fastify-cors`,
model `claude-fable-5-2`). Cost is the agent's own API-equivalent estimate; on a subscription it is drawn from
plan limits instead.

| Job | Result | Time | Cost estimate |
| --- | --- | --- | --- |
| Generate a repository knowledge base | 7-8 pages, every diagram valid on the first pass | ~4 min | ~$2.2 |
| Incremental update (8 commits, 7 changed files) | pages checked, none needed changes | 32 s | $0.76 |
| Compose a system from two knowledge bases | 7 pages | ~4 min | $2.55 |
| Chat answer with a diagram (6 pages read) | | 30 s | $0.49 |
| Follow-up question in the same chat | | 3 s | |
| Add the interface lists to a wiki written before they existed (no new commits, `claude-opus-5-5`) | frontmatter of `interfaces.md` only | 16-26 s | $0.08-0.12 |

Large repositories cost more, and far more at the thorough depth (see "Depth and coverage"); pick a cheaper model for the knowledge bases in Settings for bulk runs.

The OpenCode backend was run end to end once, on Windows, with a free model from OpenCode's own provider:
a five-page knowledge base for a one-file library (`jonschlinkert/is-number`) in 73 seconds, with valid
interface lists and diagrams on the first pass, and chat answers in 4-16 seconds. That shows the pipeline
works; it says nothing about how the wikis of different models compare.

## Proof-of-concept limits

- Accounts are a username and a password with four fixed roles. There is no single sign-on, no email,
  no teams and no visibility per knowledge base: whoever may read, reads all of them. Limits per address
  count the address of the connection, so behind a reverse proxy all guests are one. Sessions are plain
  HTTP unless a proxy ends TLS in front of the server. The API and the MCP endpoint
  refuse browser cross-origin requests and, while the server listens on loopback, unexpected `Host` headers,
  so another web page cannot reach them through your browser. (Beyond loopback any `Host` is expected, and a
  page whose name was pointed at the server passes that check.) The MCP endpoint also asks for a token once one is set (`ATLAS_MCP_TOKEN`), and a
  server that listens beyond loopback keeps it closed without one. The token is one shared secret, not an
  account per agent, and a program cannot use the API with a token: it signs in as a browser does.
- Backup and restore are commands, not part of the UI, and a restore needs the server stopped. A backup is
  a folder; there is no archive file to upload or download, and no export of a single knowledge base.
- The job queue lives in the server process, and an agent run cannot be handed to another process. After a
  restart the queued jobs are still queued, and a job that was running starts again from the beginning,
  which pays for its agent again. A job is started three times at most; then it fails and can be started by
  hand. To stop a job for good, cancel it before stopping the server.
- The token encryption key is a file next to the data; a deployment would use an OS keychain or a KMS.
- Access is by pasted token. The multi-user version would use a GitHub App and a GitLab OAuth application,
  webhooks for automatic updates, and agents in isolated containers or a managed agent service.
