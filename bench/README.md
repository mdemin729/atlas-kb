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
