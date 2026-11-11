# Atlas — knowledge bases for agents, from many git repositories

A proof of concept: a web app that turns git repositories (GitHub, GitLab) into architecture wikis written
for LLM agents, composes several of them into system-level wikis, and answers questions over all of them.
The writing is done by a coding agent — Claude Code, driven through the Claude Agent SDK — running on the
same machine.

| Stage | What it does |
| --- | --- |
| 1. Repository knowledge bases | Pick repositories by URL or from a GitHub/GitLab connection. For each one the agent clones it, explores the code with read-only tools and writes Markdown pages with Mermaid diagrams. "Update" revises only the pages affected by new commits. |
| 2. System knowledge bases | Select several knowledge bases and compose the level above them (C4 context and container views, integration contracts, end-to-end flows). Systems can be sources for larger systems. |
| 3. Ask | A chat with an agent that reads the wikis and answers in Markdown with diagrams and links to the pages it used. Answers can be copied as Markdown. |

The research behind the design is in [reports/knowledge-bases-from-git-repositories.md](reports/knowledge-bases-from-git-repositories.md);
the source notes it was written from are in [research_notes/](research_notes/knowledge-bases-from-git-repositories/).

## Run it

Requirements: Node.js 22.18+ (uses native TypeScript execution and `node:sqlite`), git, and Claude Code
able to reach a model provider on this machine.

```bash
npm install
npm run build
npm start
```

Then open http://127.0.0.1:4317. For development with hot reload use `npm run dev` (web on :5317, API on :4317).

### Model provider

Atlas does not have its own model credentials. The agent inherits the server's environment and the user's
Claude Code settings, so it uses whatever Claude Code is configured for on the machine:

- **Anthropic subscription or Console login** — run `claude auth login` once.
- **Google Vertex AI** — set `CLAUDE_CODE_USE_VERTEX=1`, `ANTHROPIC_VERTEX_PROJECT_ID`, `CLOUD_ML_REGION` and
  authenticate with `gcloud auth application-default login`. Put the variables in the environment, in `.env`
  next to the app (see [.env.example](.env.example)), or in the `env` block of `~/.claude/settings.json`.
- **API key / Bedrock / Foundry** — the corresponding Claude Code variables work the same way.

Settings → *Run agent check* does a one-turn round trip and shows the provider, model and any error.

The model is chosen in Settings and can be overridden per chat in Ask. Both lists come from Claude Code
itself, so they show what this machine's provider offers; a model id that is not listed can be typed in
as a custom one.

### Repository access

Public repositories need nothing. For private ones add a connection in Settings: a read-only token
(GitHub fine-grained PAT with *Contents: Read* and *Metadata: Read*; GitLab PAT with `read_api` and
`read_repository`). Self-hosted hosts are supported. Tokens are verified, stored encrypted (AES-256-GCM),
never returned to the browser, and handed to git through `GIT_CONFIG_*` environment variables scoped to one
host, so they never land in a clone's config, a URL or a process list.

## How it works

```mermaid
flowchart LR
  ui["Web UI<br/>React + Vite"] -->|"REST + SSE"| api["API server<br/>Hono on Node"]
  api --> db[("SQLite<br/>jobs, chats, connections")]
  api --> queue["Job queue<br/>in-process"]
  queue --> git["git<br/>blobless clone, diff"]
  queue --> agent["Agent runner<br/>Claude Agent SDK"]
  agent -->|"reads"| clone["Repository clone"]
  agent -->|"writes .md"| kbs["Knowledge bases<br/>Markdown on disk"]
  queue --> lint["Mermaid lint<br/>parse and repair loop"]
  api -->|"chat: read-only agent"| kbs
  hosts["GitHub / GitLab API"] --- api
```

- `server/agent.ts` is the only place that talks to the agent: a prompt and directories go in, a stream of
  events and a final result come out. Replacing the local agent with a cloud runner means replacing this module.
- `server/prompts.ts` defines what a knowledge base is: the page set, the page format, citation and diagram
  rules, and the instructions for composing and for answering.
- `server/jobs.ts` runs generate / update / compose jobs: sync the clone, run the agent into a staging
  folder, validate every Mermaid diagram (the agent repairs the ones that fail to parse), then swap the
  staging folder in.
- `server/chat.ts` answers questions with a read-only agent over the knowledge-base folder.

### What a knowledge base is

```
data/kbs/
  CATALOG.md               every knowledge base with a one-line description (entry point for agents)
  <kb-id>/
    kb.json                provenance: repository, branch, commit, generation time, or composed-from list
    index.md               what this is + every page with a one-line summary
    architecture.md        C4-style context and container/component views
    interfaces.md          what the repository provides and consumes (the input for system-level wikis)
    components/*.md, flows.md, data-model.md, development.md, glossary.md   as the repository warrants
```

Every page starts with frontmatter (`title`, `summary`, `order`, `sources`) and cites code as
`path/to/file.ts:42`; the UI turns citations into links to the exact commit. There is no vector index:
an agent navigates catalog → index → page, and uses grep for names. The folder is plain files, so it can be
committed, diffed and read by any other agent.

### Safety of running an agent over untrusted repositories

Repository content is treated as untrusted input. The agent gets only `Read`, `Glob`, `Grep`, `Write` and
`Edit` — no shell, no network tools, no subagents. A permission callback allows reads only inside the clone
and writes only for `.md` files inside the job's staging folder. Project-level Claude configuration
(`CLAUDE.md`, hooks, MCP servers shipped inside an analysed repository) is not loaded. Rendered Markdown is
sanitised, and images may only be inline data, so a page cannot call out to a third-party host.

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

Large repositories will cost more; pick a cheaper model in Settings for bulk runs.

## Proof-of-concept limits

- Single user, bound to `127.0.0.1`, no login.
- The job queue lives in the server process; a restart fails running jobs (they can be started again).
- The token encryption key is a file next to the data; a deployment would use an OS keychain or a KMS.
- Access is by pasted token. The multi-user version would use a GitHub App and a GitLab OAuth application,
  webhooks for automatic updates, and agents in isolated containers or a managed agent service.
