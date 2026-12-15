# Benchmark: are the knowledge bases worth using?

Measures what the Atlas MCP server changes for a coding agent that already has the code: the same
question is answered by a session with local checkouts only and by a session that also has the
knowledge bases, and the answers are compared for quality, cost and time.

Every benchmarked session and every judgment calls a model and costs real usage. Nothing here runs
in `npm test` except the scoring and the statistics (`test/bench.test.ts`).

## Arms

| Arm | Checkouts | Atlas MCP | Purpose |
| --- | --- | --- | --- |
| `closed` | no | no | What the model answers from memory. A task it solves measures nothing. |
| `clones` | yes | no | The control. |
| `kb` | yes | yes | The treatment: the product as shipped, its server instructions included. |
| `fetch` | on request | no | Nothing is checked out; the session fetches the repositories it decides it needs. |
| `fetch-kb` | on request | yes | The same with the knowledge bases: the wiki as the map of what to fetch. |
| `kb-told`, `fetch-kb-told` | as `kb`, `fetch-kb` | yes | One sentence more in the prompt: the wikis exist, start with them. |
| `kb-only` | no | yes | The wikis and no code: how far their content alone carries an answer. |
| `kb-code` | no | yes, with its code tools | The wikis, and the code as the MCP server serves it (`search_code`, `read_file`, `find_files`): what an agent has that is pointed at Atlas and at nothing else. Told to start with the wikis and confirm in the code. |

Model, effort, prompt, tools (`Read`, `Glob`, `Grep`; no shell, no subagents) and limits are the
same in every arm. An arm that fetches has one tool more, `fetch_repository`, which stands for
`git clone` at the pinned commit: it copies a checkout from the prepared workspace into the
session's own, initially empty, working directory. The record keeps which repositories were fetched. The prompt does not mention the knowledge bases, except in the two arms that are told: those
measure what the wikis are worth when a session uses them, the others whether it uses them at all. Every arm with the MCP server except `kb-code` connects to `/mcp?code=off`, which serves the five wiki tools
and the instructions as they were before the server could serve code, so that its sessions are
given what the recorded ones were given. For `kb-code` the clones of the suite are copied into the
store (`repos/`, with their `.git` folders: the server offers a clone only when it is the clone of
the knowledge base's repository). No settings file
of the machine is loaded, so no `CLAUDE.md`, memory, hook or other MCP server is in a session; set
`ATLAS_BENCH_SETTINGS=user` on a machine that keeps its model provider in `~/.claude/settings.json`.

### Arms with another tool: a Graphify graph

Five more arms put [Graphify](https://github.com/Graphify-Labs/graphify) where the other arms have
the wikis: a graph of the symbols of the same checkouts (classes, methods, calls, imports,
inheritance), built by tree-sitter without a model, and served by Graphify's own MCP server under
the name `graphify`. It serves no code and no prose.

| Arm | Checkouts | Atlas MCP | Graphify MCP | The arm it mirrors |
| --- | --- | --- | --- | --- |
| `graph` | yes | no | yes | `kb` |
| `graph-told` | yes | no | yes | `kb-told` |
| `graph-only` | no | no | yes | `kb-only` |
| `graph-code` | no | yes, with its code tools | yes | `kb-code`, with the graph as one more way to find the place |
| `kb-graph-only` | no | yes | yes | `kb-only` and `graph-only` together |

The graph is built outside the harness, once, over the workspace `prepare` made, so that its paths
are the `repos/<name>/...` a session sees, and a run is told where it is:

```bash
uv tool install --python 3.12 "graphifyy[mcp,leiden]==0.9.129"   # the PyPI name has two y; pin it
cd <ATLAS_BENCH_WORKDIR>/<suite>/workspace
GRAPHIFY_BACKEND=none graphify extract . --code-only --out <folder outside the workspace>
ATLAS_BENCH_GRAPH=<folder>/graphify-out/graph.json npm run bench -- run --arms graph-only ...
```

`GRAPHIFY_BACKEND=none` keeps Graphify from calling any model. Every session starts a server of its
own over stdio (`ATLAS_BENCH_GRAPH_COMMAND` names the executable when it is not on the path), which
loads the graph at its first call: for a graph of 600 MB that is some twenty seconds of wall time and
none of model time, so compare these arms by model time. The server's HTTP transport would serve
one loaded graph to every session, but on Windows its accept loop ends at the first connection that
is reset. A session is not offered the three tools of the server that call `gh`, and a call that
passes `project_path` (another folder to read a graph from) is refused. Unlike Atlas, the server
gives a session no instructions, only its tool descriptions.

`bench/graphify/` has three scripts that go with these arms and are not part of the harness.
`sample-edges.py` takes call and dispatch edges out of the graph and writes them as the claims
`bench/audit.ts` verifies, `classify-edges.cjs` sorts the edges a verifier contradicted into errors
of the graph and artefacts of the wording, and `retrieval.ts` sends every question once to
`query_graph` and to the wiki search and counts the evidence files each reply names.

### Graphify as it installs itself

The five arms above give a session Graphify's MCP server. Graphify's own way into Claude Code is
another: `graphify claude install` writes a block of instructions into CLAUDE.md and registers hooks
that run before a search or a read, and the agent runs Graphify's command line in a shell. Three
arms reproduce that for a session that loads no settings of the machine and has no shell
(`bench/graphify-installed.ts`):

| Arm | Checkouts | What it has of Graphify | Paired against |
| --- | --- | --- | --- |
| `graph-installed` | yes | the block, the hooks that remind, the command line | `clones`, `kb-code` |
| `graph-installed-strict` | yes | the same, hooks installed with `--strict`: the first search or read is refused once | `clones`, `graph-installed` |
| `graph-installed-only` | no | the block, the command line, the report | `graph-only`, `kb-only`, `kb-graph-only` |

- **The block** is `bench/graphify/always-on.md`, a copy of `always_on/claude-md.md` of Graphify
  0.9.129, appended to the system prompt unchanged. One sentence of the benchmark follows it: there
  is no shell, and a `graphify` command is run by the tool `mcp__graphify__run`.
- **The hooks** are the command the installer registers, `graphify hook-guard search|read`, run by
  the harness before every Grep, Read and Glob with the call on standard input; what it prints goes
  back as the hook's answer. Graphify silences its hooks for a whole project while a query is
  recent, and the sessions of a run share the project, so each call tells the command whether this
  session has made a query (`GRAPHIFY_HOOK_STRICT_TTL`). A record counts the reminders and the
  refusals (`hookNudges`, `hookDenials`).
- **The command line** is one tool that runs `graphify <command>` in the project directory for the
  commands that read the graph (`query`, `explain`, `path`, `affected`, `section`, `def`, `callers`,
  `callees`, `chain`, `importers`, `tests`, `outline`, `god-nodes`, `cycles`) and refuses the rest
  and `--graph`. Every call starts a process that loads the graph: four seconds for a terse lookup
  and twenty for a query on a graph of 600 MB, so compare these arms by model time too.
  `ATLAS_BENCH_RG_DIR` names the folder of a ripgrep for `callers`, which checks itself against it.
- **The graph** has named communities and a report, which the MCP arms did not have, and is in
  `graphify-out/` of the project, where an installed Graphify looks for it:

```bash
cp -r <folder>/graphify-out <labelled>/graphify-out        # the MCP arms keep the graph they ran on
graphify cluster-only <labelled> --no-viz --backend=claude-cli --model=<a Sonnet id>   # calls a model
node bench/graphify/place.ts <suite> <labelled>/graphify-out
npm run bench -- run --arms graph-installed,graph-installed-strict,graph-installed-only ...
node bench/graphify/place.ts <suite> --remove               # the workspace is every other arm's too
```

  `place.ts` links `graph.json` into the workspace and into a directory with nothing else in it (the
  project of the arm without code), and writes an `.ignore` so that a search of the project does not
  read the graph as text: it is one line of hundreds of megabytes. A Read or a Grep aimed at a file
  of `graphify-out/` other than the report is refused by the benchmark for the same reason. No arm
  that is not installed may run while the graph is in the workspace.

Not reproduced: the `/graphify` skill that builds the graph (it is built beforehand), Graphify's
pass over documents with a model, its memory of earlier answers (`save-result`, `reflect`), which
would make the order of the sessions a treatment, and its wiki export.

### One large repository, and a step limit

The suite `erpnext` is one repository, ERPNext at the tag `v16.63.0` (a Python monolith of about a
million lines), and was added to meet Graphify on the ground of its own benchmark: ERPNext, a
fixed agent with at most 14 turns, grep, read and list plus one Graphify tool (its
`BENCHMARKS.md`, 5 July 2026: 82.0% of key facts against 70.8%, six questions; neither the
questions nor the harness are published). `--max-calls 14` gives a run that limit. It counts the
responses of the model, the answer among them: the harness's own turn limit counts every tool
call, so reading three files at once would cost three turns. A response that still asks for a
tool at the limit ends the session, which is recorded as `max_turns` and scored on what it had
written. The prompt of such a run says what the limit is, in every arm (`stepLimit` in
`bench/prompt.ts`); a run without the option gets the prompt it always had.

Arms: `clones`, `kb-told`, `graph-told` and `graph-installed`. The last runs apart from the
others, because its graph is in the workspace while it runs.

Written down on 15 December 2026, before any session of the suite ran:

- **A graph arm, or the wiki arm, wins a setting** (a model, with or without the limit) if its
  score against `clones`, paired by task, is 0.03 or more higher with a 95% interval that
  excludes zero, or its cost is x0.85 or less with an interval below 1 at a score no worse than
  -0.02. The same thresholds as on 14 December.
- **The limit is the explanation** if an arm wins with the limit and not without it. The earlier
  conclusion (an agent with the code gains nothing) then holds for agents that are not cut short,
  and not for those that are.
- **The corpus is the explanation** if an arm wins without the limit too. The conclusion then
  holds for many repositories with telling names, and not for one large one.
- **The objection is answered** if no arm wins in any setting.
- The share of sessions stopped at the limit is reported per arm, and so is the score of the
  sessions that were not stopped: an arm must not win by being stopped less often without that
  being said.
- Whatever the outcome, this is not a reproduction of Graphify's number: the questions, the
  judge, the model (Opus 5.5 and Sonnet 5.5 here, Opus 4.8 there) and the meaning of a turn are
  ours.

## Open suites

A suite with `"open": true` asks the same tasks without saying which repositories they concern. It
holds many more repositories than the tasks need (`hmpps-org`: the nine of `hmpps` and 31 others of
the same organisation), every one with a knowledge base. The prompt names none of them and gives no
commit; a tool, `list_repositories`, returns the name of each with its description on the git host,
as `gh repo list` would; and a task is asked by its `openQuestion`, a wording of the question that
names the product an engineer would name and no repository. Every arm works as before: `clones` has
all the checkouts in place, `fetch` none. A test in `test/bench.test.ts` fails when a prompt of an
open suite contains a repository name.

## Running it

```bash
npm run bench -- prepare                                   # store and workspace of the suite
npm run bench -- check --model haiku                       # one cheap session: what is a session given?
npm run bench -- run --run r1 --arms clones,kb --trials 2 --model <id> --max-total 60
npm run bench -- run --run r1 --arms closed --model <id>   # same run name: adds the closed-book arm
npm run bench -- judge --run r1 --judge-backend claude --judge-model <id>
npm run bench -- report --run r1
npm run bench -- cuts --run r1                             # by kind of task, by use of the wiki, by what was fetched
```

Runs of one suite can go side by side, one per model for example, each under its own `--run`: start
`npm run bench -- serve --suite <id>` first, and every `run` uses that store instead of starting
its own.

`run` and `judge` skip what is already recorded, so an interrupted run goes on where it stopped and a
failed session is tried again. `--max-total` stops starting sessions once that much was spent.

## What is where

- `suites/<id>.json` — the repositories and systems of a suite, the Atlas data directory they are
  taken from, and the port its store is served on.
- `tasks/<suite>/*.json` — a question, a reference answer, the facts a correct answer states (vital
  ones weigh twice), plausible false statements, and the repositories and files it should name.
  Tasks are written from the code alone, by someone who has not read the wikis.
- `data/` (ignored by git) — `stores/<suite>` is a frozen copy of the suite's knowledge bases with a
  manifest (commit, page hashes, the jobs that wrote each one) and nothing else from the source
  database: no jobs, chats, connections or tokens. `runs/<suite>/<run>` holds one record, one
  transcript and one judgment per session, and `report.md`.
- The working directory of the sessions is under the OS temp directory (`ATLAS_BENCH_WORKDIR`):
  the checkouts at the commits the wikis were written from, without git history. It must stay
  outside any git repository, because a harness describes the enclosing repository to the model.

A store is served by an Atlas process of its own (`ATLAS_DATA_DIR`, `ATLAS_PORT`), started and
stopped by `run`. To compare knowledge bases written by different models, generate each set into a
data directory of its own, add a suite per set with its own `source` and `port`, and run the same
tasks against each.

## Comparing sets of wikis, and auditing their pages

Two more tools, outside `npm run bench`:

```bash
# the kb-only arm of the same tasks on several stores, paired by task; calls no model
node bench/compare-stores.ts <suite>/<run> <suite>/<run> [--large <repo,repo>]

# how much of what the pages state the code supports; calls models and costs usage
node --disable-warning=ExperimentalWarning bench/audit.ts <Atlas data dir> <name> \
  --extract <model> --verify <model> [--second <model> --second-every 1] [--pages 2] [--claims 8]
node bench/audit-summary.ts <name>                        # the rates; calls no model
node --disable-warning=ExperimentalWarning bench/audit-severity.ts <name>   # contradicted claims by weight
```

The audit takes `architecture.md`, `interfaces.md` and a seeded sample of the other pages of every
repository knowledge base. One model lists checkable statements of a page without seeing the code;
another, with read access to the clone and nothing else, says of each whether the code supports it,
contradicts it or leaves it undecided, and names the file and line. A second verifier measures how
far a verdict depends on the model that gave it: on the recorded audits two models agreed on the
rate and on few of the single cases, so read a rate as a range. Records go to `data/audit/<name>/`
and a step that is recorded is skipped. An audit of 99 pages with two verifiers cost $35 to $40.

## Scoring

- Without a judge: F1 of the repositories and recall of the evidence files named in the JSON block
  an answer ends with.
- With a judge (`judge.ts`): for each fact and each false statement of the task, in random order and
  unlabelled, whether the answer asserts it, contradicts it or says nothing. The judge sees neither
  the arm nor the code, and words that name the wiki are replaced first. A model of another family
  than the benchmarked one is the safer judge. Where a benchmark is confined to one family, judge
  every arm with the same model: the arms then share whatever bias it has. Judging a run again under
  another name (`--run`, a copy of its folder, `--redo`) shows how far two judges agree.
- The primary measure is `score` = weighted share of facts asserted, less the share of statements
  the answer got wrong (facts contradicted, false statements asserted).
- Cost is the harness's own estimate at list prices. The report also shows how much cached input the
  first model call of a run could read: that part of the cost depends on the order of the runs.

The report pairs the arms per task (means over trials), gives 95% intervals from the t distribution
and an exact sign-flip test, and estimates how many tasks a given difference needs.

## Limits

- One harness (Claude Code through the Agent SDK) and one operating system per run; on Windows
  `Glob` and `Grep` are tools of their own, elsewhere a build may search through a shell.
- The MCP tools are loaded up front (`alwaysLoad`), not behind tool search.
- Fetching a repository is a local copy, faster than a clone, and the task names every repository
  of the suite. An arm that fetches is therefore cheaper than it would be in an organisation with
  hundreds of repositories, where finding the right ones is the hard part.
- Question answering only: no task changes code.
- An open suite is still small: forty repositories, whose names say what they are. The listing
  tool returns all of them in one call, which an organisation with thousands of repositories
  could not offer.
