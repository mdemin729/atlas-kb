# Access control: requirements and roadmap

Status: level 1 is built (section 5, steps 1 to 5). Levels 2 to 4 are a proposal. Written in December 2026 from a survey of the code,
of comparable products and of current practice for password sign-in.

## 1. Where Atlas is today

- There is no identity anywhere: no table, column or type has a user, an owner or a team.
- Every `/api` route is behind one check, `pageRefusal`, which keeps another web page out and nothing
  else. A server that listens beyond loopback answers every program that can reach it.
- `/mcp` adds one shared secret (`ATLAS_MCP_TOKEN`).
- Chats are global: anyone can read, continue, stop or delete any chat.
- A chat's scope and a composition's sources are sentences in a prompt. Both agents run over the
  whole `data/kbs` folder, and `CATALOG.md` lists every knowledge base. Search with an empty scope
  means "all", and the relationship graph is queried across all knowledge bases.

The last point decides the shape of the roadmap. Roles are cheap to add. Hiding one knowledge base
from one reader is not: it has to hold in page reads, lists, search, the graph, MCP, the chat agent's
read roots, compositions and old chats at once.

## 2. Principles

1. **One place decides.** A `principal(request)` function says who is asking, and
   `can(principal, action, resource)` plus `visibleKbIds(principal)` say what they may do. Routes, MCP
   tools, chat and jobs only enforce. A check written inline in a route is a bug.
2. **A guest is a principal, not a special case.** No session means the principal `guest`, and the
   same policy function answers for it.
3. **Fixed roles first, grants on containers later.** No custom roles, no per-page permissions, no
   grants to individuals on single objects. Products that started there removed them later.
4. **Filter before the model runs.** What an answer may draw on is fixed from the asker's rights
   before the agent starts, by limiting what the agent can read. A finished answer is never filtered.
5. **Derived content inherits its sources' limits.** A system knowledge base is never readable by
   someone who may not read one of its sources.
6. **Spending is a permission.** Asking, generating and checking a model cost usage; each is an
   action in the policy, and anonymous spending has a switch and a budget.
7. **Local use stays as it is.** An installation with no accounts on loopback works as today.
   Creating the first administrator is what turns access control on.
8. **No auth framework.** Hand-written on `node:crypto` and `hono/cookie`: the libraries that fit
   own their schema and migrations, which Atlas does not have. Single sign-on later becomes another
   way to create the same session.

## 3. Roles

Is a separate role for managing knowledge bases needed? **Yes.** Generating and updating spends
money and uses stored code-host tokens to clone private repositories; that is a different level of
trust from reading, and from holding the tokens and choosing the models. Without it everyone who
should refresh a wiki has to be an administrator. Nearly every comparable product has this middle
rung (Grafana, Outline and BookStack call it Editor). It costs one more value in a column.

| Role | Who | In short |
| --- | --- | --- |
| Guest | nobody signed in | reads and asks, as far as the administrator allows |
| Member | signed in | reads and asks, keeps a private chat history |
| Editor | signed in | also creates, updates, composes and deletes knowledge bases |
| Admin | signed in | also agents, models, connections, users |

The roles are a ladder: each has everything of the one before. When teams arrive (level 3), Editor
stops being a right over every knowledge base and becomes a right over those of one's own teams;
the name and the meaning stay.

### What each role may do (level 1)

| Action | Guest | Member | Editor | Admin |
| --- | --- | --- | --- | --- |
| Read knowledge bases, search, graph | if guests are allowed | yes | yes | yes |
| Ask (own chats only) | if guests may ask, within a limit | yes | yes | yes |
| Answers checked against the code; the code tools of MCP | only if the administrator opens code to every reader | yes, unless switched off | yes, unless switched off | yes, unless switched off |
| Choose the model of a chat | from the list in Settings, if the administrator opens it to everyone | from the list in Settings, if the administrator opens it to whoever is signed in | from the list in Settings | any model |
| Choose the effort of a chat | no, the effort for Ask | no, the effort for Ask | no, the effort for Ask | yes |
| See jobs and their logs | no | no | yes | yes |
| Add repositories, compose, update, edit notes, delete, cancel a job | no | no | yes | yes |
| List connections and the repositories behind one | no | no | yes (no tokens, as now) | yes |
| Add, import or remove a connection | no | no | no | yes |
| See the backend, models and settings in use (the Jobs page, a model picker) | no | no | yes | yes |
| Change settings: backend, models, effort, concurrency; run the model check | no | no | no | yes |
| Storage path and other facts about the server | no | no | no | yes |
| Users: create, role, disable, reset password | no | no | no | yes |
| Change own password, sign out everywhere | – | yes | yes | yes |

Notes on the table:

- Job logs carry file paths and the agent's narration of a repository, so they are not for readers.
- The code of a repository is more than its pages say, so it has a setting of its own, `codeAccess`
  (off, signed in, every reader; action `code.read`). The default opens it to whoever is signed in:
  a Member already reads pages that cite and quote the code, and an answer from the pages alone is
  measurably worse (`bench/results`). This is a judgement as well; an installation whose Members
  must not see source switches it off. Over MCP the installation's token stands for an account.
  A restore never takes the setting from a backup.
- The model picker in Ask is a way to spend more per answer, so what it offers is the
  administrator's choice: a list of models per backend (`askModels`) and who picks from it
  (`askModelChoice`: editors, whoever is signed in, everyone who may ask; action `ask.model`). An
  empty list is no choice, and that is the default: every answer is written by the model for Ask.
  Only who may change Settings picks any model and an effort (`ask.effort`), because they could
  make any model the default anyway. A chat keeps what was chosen in it, and the choice is checked
  again with every question. A restore takes neither setting from a backup. Every answer shows
  what it was written with and what it cost, and a chat the sum, to a guest as well.
- An Editor has to list the repositories of a connection to add them, which shows private
  repository names. That is accepted at level 1 and revisited with teams (section 8).

## 4. Levels

Size is relative: S is days, M one to two weeks, L several weeks, XL a project of its own.

### Level 1 — accounts and fixed roles. Needed. Size M.

Makes it safe to put the demo on a network address and to show it to people who should not change it.

- **L1-1 Accounts.** Username and password; a user has one role and can be disabled, never deleted
  (ownership and history must keep pointing somewhere). Usernames are lowercase and unique.
- **L1-2 Passwords.** `crypto.scrypt` with OWASP parameters, stored as one string that names the
  algorithm and its parameters so that a later login can rehash. Minimum length 10. Unknown
  usernames cost the same time as known ones. No composition rules, no pepper.
- **L1-3 Sessions.** Kept on the server in SQLite; the cookie holds a random token and the database
  only its hash. `HttpOnly`, `SameSite=Lax`, `Secure` when served over HTTPS. Idle expiry 7 days,
  absolute 30. Role and disabled state are read from the user row on every request, so a change
  takes effect at once; a password change, a role change and disabling end the user's sessions.
- **L1-4 Cross-site requests.** `pageRefusal` stays in front of everything including sign-in;
  mutating routes take JSON only; no state changes on GET; no CORS. No CSRF tokens.
- **L1-5 First administrator.** With no users, an installation on loopback works as today and
  Settings offer "Create an administrator". Beyond loopback it serves only a setup screen that asks
  for a one-time token printed in the server log. `ATLAS_ADMIN_USER` and `ATLAS_ADMIN_PASSWORD`
  create the first administrator for unattended installs, with a forced password change.
- **L1-6 User management.** An administrator creates a user with a temporary password shown once
  and a forced change at first sign-in, changes roles, disables, resets passwords. The last enabled
  administrator cannot be demoted or disabled. A command line (`npm run admin -- reset <name>`)
  recovers a locked-out installation.
- **L1-7 Enforcement.** Every route in `server/index.ts` is mapped to an action of the table in
  section 3; 401 for "sign in", 403 for "not yours". `GET /api/kbs/:id/page` goes through the
  knowledge base, not straight to disk.
- **L1-8 Private chats.** A chat belongs to its creator. A guest's chats belong to an anonymous
  browser cookie and expire after 7 days. Nobody lists or opens another's chat. Chats that exist
  when accounts are turned on go to the first administrator.
- **L1-9 Guest access.** One setting: off, read, read and ask. With "ask", a limit of questions and
  of new chats per address per hour (20, `ATLAS_GUEST_QUESTIONS_PER_HOUR`) and a prompt length cap
  (2000 characters). A reader gets a knowledge base without what it is made with: its connection,
  the notes for the agent and the text of an error are for those who may change it.
  The address is the one of the connection, so behind a reverse proxy all guests share one allowance. Default: as today on loopback, off beyond loopback.
- **L1-10 MCP.** Unchanged in form: `ATLAS_MCP_TOKEN` or open on loopback. It serves what a guest
  may read, and with guest access off it serves only a caller with the token.
- **L1-11 Sign-in throttling.** Generic error text; a growing delay per account after five failures,
  capped at 15 minutes; a cap per address; no hard lockout; a cap on concurrent hash computations.
- **L1-12 UI.** Sign-in page, the current user and sign-out in the sidebar, navigation and buttons
  by role, a Users section in Settings, 401 handled in the one fetch wrapper, in `streamChat` and in
  the job event stream.
- **L1-13 Backup.** Users are in a backup, sessions never. A restore signs nobody in.

Not at this level: per-knowledge-base visibility, tokens per person, email, self-registration.
Every knowledge base is visible to everyone who may read at all.

### Level 2 — visibility per knowledge base. Wanted soon. Size M to L.

The first level at which "the knowledge bases available to them" means something for a guest.

- **L2-1 Owner and visibility.** A knowledge base has an owner (its creator) and a visibility:
  `public` (guests too), `internal` (anyone signed in), `private` (owner, Editors and Admins until
  teams exist). New ones are `internal`.
- **L2-2 One filter everywhere.** `visibleKbIds(principal)` is applied to lists, detail and pages;
  to search, where an empty scope must stop meaning "all"; to the relationship graph in both
  directions, including the names of providers and consumers; and to every MCP tool.
- **L2-3 Agents read only what the asker may.** A chat run gets as read roots only the folders of
  the knowledge bases in its scope that the asker may read, and a catalog written for that set. A
  compose run gets only its sources. This also turns today's prompt sentence "use only these
  sources" into a fact.
- **L2-4 Compositions.** Composing requires read access to every source. A system knowledge base is
  readable only by those who may read all of its sources, whatever its own visibility says.
- **L2-5 Old chats.** A chat is checked against current rights each time it is continued. An agent
  session that has read a knowledge base the asker has since lost is not resumed: the chat starts a
  new session.
- **L2-6 Personal access tokens.** A user creates named tokens for `/mcp`, shown once, stored
  hashed, revocable, with an optional expiry. A token sees what its owner sees and dies with a
  disabled owner. `ATLAS_MCP_TOKEN` remains as the installation's service token.
- **L2-7 Guest budget.** A daily usage budget for all guests together, and optionally a cheaper Ask
  model for guests.
- **L2-8 Audit log.** Sign-ins and failures, changes to users and roles, tokens created and revoked,
  visibility changes, connections added and removed. Admin only.
- **L2-9 Usage by person.** Jobs and answers record who started them; the Jobs page shows it.

L2-3 is the expensive requirement and the one that must not be skipped: without it, visibility is
a filter on lists while any question can still be answered from a hidden wiki.

### Level 3 — teams. When several teams share one installation. Size L.

- **L3-1 Teams.** A flat list. A user belongs to any number of teams, as member or maintainer.
- **L3-2 Ownership.** A knowledge base belongs to one team. Maintainers of that team create, update
  and delete its knowledge bases; this replaces the Editor's right over everything. Admins keep it.
- **L3-3 Grants.** A knowledge base, or a team for all of its knowledge bases, grants `read` to
  other teams. Grants go to teams, never to individuals. `private` then means "owner team and its
  grants". Rights only add up: there is no deny rule.
- **L3-4 Connections per team.** A connection is either shared by the installation or belongs to a
  team, so one team cannot list or clone another's private repositories through a shared token.
- **L3-5 Team view.** Home, Jobs and usage filtered by team; a budget per team if cost matters.

### Level 4 — organizations and single sign-on. Only on real demand. Size XL.

- OpenID Connect sign-in beside passwords (an `identities` table; sessions do not change), with team
  membership taken from the identity provider's groups.
- Nested groups, or organizations above teams, with inheritance downwards.
- Visibility mirrored from the code host: who can read the repository can read its wiki. This is
  what Sourcegraph, Glean and Onyx do, and it needs a GitHub App or GitLab OAuth application in
  place of personal tokens, and a sync whose lag is itself a known weakness.
- Service accounts, token scopes, the OAuth flow of the MCP specification, custom roles.

At this level the hand-written policy function should be reconsidered, not before: nested
inheritance and "list everything I may see" at scale are what relationship-based engines (OpenFGA,
SpiceDB) are for. One process with one SQLite file, four roles and a flat list of teams does not
need one.

## 5. Order of work

Level 1, each step usable on its own and safe to merge:

1. **Identity core.** Tables `users` and `sessions`, password hashing, sign-in, sign-out, "who am
   I", the setup screen and its token, the recovery command, `principal` and `can` in a new
   `server/policy.ts`. With no users nothing changes. Tests beside `test/access.test.ts`.
2. **Enforcement.** The route table of section 3, 401 and 403 in `HttpError`, a case per role in
   `test/routes.test.ts`.
3. **Chats.** Owner column, the guest cookie, expiry, the guest setting and its rate limit.
4. **UI.** Sign-in, current user, navigation by role, Users in Settings, 401 handling.
5. **Backup and documents.** Users in `ARCHIVE` with shapes, the restore cases, README and
   AGENTS.md (a new rule: decide access only through `server/policy.ts`).

Level 2 in this order: owner and visibility columns with the filter on lists and pages; search and
graph; agent read roots and the per-run catalog; the composition rule; chat re-checks; then tokens,
budget and audit log, which are independent of each other.

Two things are worth doing in level 1 because they are cheap now and expensive later: every new
row that someone creates records who (`owner_id` on chats and knowledge bases, `started_by` on
jobs), and no code outside `server/policy.ts` compares a role.

## 6. Data model

Level 1:

- `users(id, username UNIQUE, display_name, role, password_hash, must_change_password,
  disabled_at, created_at, password_changed_at)`
- `sessions(id, token_hash UNIQUE, user_id, created_at, last_seen_at, expires_at)`
- `chats.owner_id`, `chats.guest_id`; `kbs.owner_id`; `jobs.started_by` (through `ensureColumn`)
- settings `guestAccess`, `codeAccess`

Level 2: `kbs.visibility`; `api_tokens(id, user_id, name, prefix, token_hash UNIQUE, created_at,
expires_at, last_used_at, revoked_at)`; `audit_log(id, at, actor_id, action, target, detail)`.

Level 3: `teams`, `team_members(team_id, user_id, role)`, `kbs.team_id`,
`grants(team_id, kb_id or owner_team_id, level)`, `connections.team_id`.

Level 4: `identities(user_id, provider, subject)`, a parent on `teams`.

Nothing is ever keyed on a username or an email, only on `users.id`.

## 7. What this touches in the code

| Area | Change |
| --- | --- |
| `server/access.ts` | stays as the first check; identity comes after it |
| `server/policy.ts` (new) | `principal`, `can`, later `visibleKbIds` |
| `server/index.ts` | each route names its action; `HttpError` gains 401 and 403 |
| `server/db.ts` | new tables, `ensureColumn` for owner columns, `ARCHIVE` entries |
| `server/backup.ts` | shapes for the new records, restore cases |
| `server/chat.ts`, `server/jobs.ts` | level 2: read roots from the asker's rights |
| `server/search.ts`, `server/mcp.ts` | level 2: the filter; an empty scope no longer means all |
| `server/kb.ts` | level 2: a catalog per run instead of one global `CATALOG.md` |
| `src/lib/api.ts`, `src/App.tsx`, Settings | sign-in, current user, role-aware navigation |

## 8. Open decisions

1. **Members and the model picker.** Decided: the administrator lists the models a chat may pick
   and says who picks from the list (section 2). Budgets are still to come (L2-7).
2. **Guests by default.** Proposed: off beyond loopback until the administrator chooses.
3. **Users in a restore.** A backup is read as untrusted input, and a backup that carries an
   administrator is a way in. Built as proposed: a restore into an installation that has users keeps those
   users and maps ownership by username; accounts that exist only in the backup come back disabled.
   A restore into an empty installation takes the accounts as they are.
4. **Editors and private repository names.** At level 1 an Editor can list every repository a
   connection reaches. If that is too much before teams exist, adding repositories from a
   connection becomes an Admin action and Editors only update and compose.
5. **Compositions wider than their sources.** Proposed: never, at level 2. A "publish wider"
   override for an administrator, with a warning that names the narrower sources, can come with
   teams if an overview for everyone turns out to be needed.
6. **Self-registration.** Not proposed at any level before single sign-on.

## 9. Sources

Comparable products: Grafana (roles, anonymous access, teams, folder permissions), GitLab
(visibility levels, groups), Outline, BookStack, Metabase, Sentry, Backstage (one policy function),
Sourcegraph, Glean and Onyx (derived knowledge mirrors source permissions; Onyx removed its
intermediate Curator roles in favour of groups), Confluence (anonymous grants that widen silently).
Practice: OWASP Password Storage and Cross-Site Request Forgery Prevention cheat sheets, the MCP
authorization specification (2025-11-25), OWASP LLM10 Unbounded Consumption.
