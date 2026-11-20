# AGENTS.md

Atlas is a proof-of-concept web app that has a local Claude Code agent (through the Claude Agent SDK) write
architecture wikis for git repositories, composes them into system-level wikis, and answers questions over
them. [README.md](README.md) has the overview, the knowledge-base format and how to run it. This file holds
only what you would otherwise get wrong.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Develop (web on :5317, API on :4317, both reload) | `npm run dev` |
| Type-check web and server | `npm run typecheck` |
| Build the web app into `dist/` | `npm run build` |
| Serve API plus the built web app on :4317 | `npm start` |

There is no test suite and no linter. Verify a change with `npm run typecheck` and by using the app.
`npm start` serves `dist/`, so rebuild after a UI change; it does not watch server files, so restart it after
a server change.

## Layout

- `server/` — Hono API on Node. `agent.ts` is the only module that talks to the agent, `prompts.ts` defines
  what a knowledge base is, `jobs.ts` orchestrates generate / update / compose, `chat.ts` answers questions.
  `mcp.ts` serves the wikis to other agents at `/mcp`, `search.ts` is the full-text index and the
  relationship graph behind it.
- `shared/types.ts` — types used by both sides. Change the API shape here first. `shared/templates.ts` is
  the one shared file with runtime values (the list of architecture templates).
- `src/` — React app. Design tokens live in `src/index.css`, primitives in `src/components/ui.tsx`.
- `data/` — runtime state, git-ignored: clones, generated wikis, SQLite database, token encryption key.

## Rules that are easy to break

- **English only.** Everything in the repository is in English: code, comments, docs, UI strings, file and
  folder names. Generated wikis are English as well.
- **Server TypeScript is run by Node directly**, with no compile step. Use only erasable syntax (no `enum`,
  no parameter properties, no namespaces), write `import type` for types, and keep the `.ts` extension in
  relative imports.
- **Do not assume a model provider.** The app must work whether Claude Code uses an Anthropic login, Google
  Vertex AI, Bedrock or an API key. The agent inherits the server environment and user-level Claude Code
  settings; never hard-code credentials, a login flow or a model id.
- **Repository content is untrusted input.** Keep the agent's guardrails in `server/agent.ts` intact: the
  explicit tool list without a shell or network tools, the path check in `canUseTool`, and never loading
  `project` or `local` setting sources. Loosening any of these lets a file in an analysed repository steer
  the agent.
- **Access tokens stay on the server.** They are stored encrypted, never returned by an API response, and
  reach git only through `GIT_CONFIG_*` environment variables — never in a URL, a command line or a clone's
  config.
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
- **No database migrations.** Tables are created with `CREATE TABLE IF NOT EXISTS`. A changed column does
  not reach an existing `data/atlas.db`; handle that explicitly (a new column also goes through
  `ensureColumn` in `server/db.ts`) or say that `data/` must be reset. The search index tables in
  `server/search.ts` are the exception: they are derived from the Markdown files, so change them freely
  and bump `SCHEMA_VERSION` there, which drops and rebuilds them.
- **The MCP endpoint is unauthenticated and its output lands in other agents' contexts.** Keep its tools
  read-only and free of model calls, keep the Origin and Host check in `handleMcp`, and keep tool
  results bounded (snippets, sections, capped lists) rather than returning whole knowledge bases.
- **Icons:** `lucide-react` has no brand icons; GitHub and GitLab marks are in `src/components/icons.tsx`.

## Running the agent costs real usage

Every generation, update, composition and chat answer calls the model. A small repository takes about four
minutes and roughly two dollars of API-equivalent usage. Test with one small public repository, not in
bulk, and prefer checks that do not need the agent (type-check, API error paths, rendering) when they
answer the question.
