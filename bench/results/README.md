# Benchmark results

What the benchmark in `bench/` measured, kept with the code so that every number of the report can be
traced to the session it comes from and worked out again. [REPORT.md](REPORT.md) is the report.

## What is here

- `runs/<suite>/<run>/` — one run of the benchmark:
  - `<task>__<arm>__t<trial>.json` — the record of one session: the model and the version of Claude
    Code it really ran on, its cost, tokens, times, tool calls, the repositories it fetched, and its
    answer as written.
  - `<task>__<arm>__t<trial>.judge.json` — the judge's verdict on every fact and false statement of
    the task for that answer, and the model that judged.
  - `report.md` — the report of the run (`npm run bench -- report`).
  - `cuts.txt` — further cuts of it (`npm run bench -- cuts`).
- `audit/<name>/` — an audit of the pages of one set of wikis (`bench/audit.ts`): per page the
  statements taken from it (`.claims.json`), the verdict of the first verifier on each with the file
  and line it rests on (`.verify.json`) and of the second (`.second.json`). `<name>.severity.json`
  sorts the contradicted ones by weight, and `review-sample.md` is 36 verdicts laid out for a person
  to check against the code, which has not been done.
- `stores/<suite>/` — the knowledge bases the sessions of a suite were served: every wiki page as it
  was generated, and `manifest.json` with the commit each wiki was written from, the hash of every
  page, and the jobs that wrote it (backend, model, effort, cost).

The tasks are in `bench/tasks/`, the suites in `bench/suites/`.

## Runs

| Suite | Run | Sessions on | Judge | What it is |
| --- | --- | --- | --- | --- |
| `pilot` | `pilot1` | Claude Fable 5.2 | Gemini 3.8 Flash | The pilot on five fastify repositories, nine tasks. Run before the benchmark was confined to Opus and Sonnet; kept as the record of why that set was dropped. |
| `pilot` | `pilot1-opus-judge` | the same sessions | Claude Opus 5.5 | The same answers judged again, to see how far the two judges agree. |
| `hmpps` | `main-opus` | Claude Opus 5.5 | Claude Opus 5.5 | The main series: nine repositories named in the task, 36 tasks, eight arms. |
| `hmpps` | `main-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The same on Sonnet, two trials of the four main arms. On 8 December 2026 a ninth arm was added to it, `kb-code` (one trial): the code read through the MCP server. |
| `hmpps-org` | `open-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The open series: forty repositories, none named in the task. |
| `micronaut` | `closed-sonnet`, `closed-opus` | Claude Sonnet 5.5, Claude Opus 5.5 | Claude Opus 5.5 | The 90 tasks of the second corpus answered from memory. A task either model answered at 0.5 or better was dropped; 46 remain. |
| `micronaut` | `main-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | 25 Micronaut repositories named in the task, 46 tasks, five arms, two trials. Wikis written by Sonnet as overviews. On 13 December 2026 five arms with a Graphify graph were added to it (`graph`, `graph-told`, `graph-only`, `graph-code`, `kb-graph-only`), two trials each, and on 14 December 2026 three with Graphify as it installs itself (`graph-installed`, `graph-installed-strict`, `graph-installed-only`), two trials each. |
| `micronaut-open` | `open-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The same wikis and tasks, no repository named, three arms. |
| `micronaut-thorough` | `kbonly-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The `kb-only` arm on the set whose seven large repositories were written thoroughly. |
| `micronaut-opus` | `kbonly-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The `kb-only` arm on wikis written by Opus. |
| `erpnext` | `closed-sonnet`, `closed-opus` | Claude Sonnet 5.5, Claude Opus 5.5 | Claude Opus 5.5 | The 84 candidate tasks about ERPNext answered from memory; 36 were kept (`bench/tasks/erpnext`), the others are in `bench/tasks/erpnext-dropped`. |
| `erpnext` | `main-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | One large repository (ERPNext `v16.63.0`), 36 tasks, four arms (`clones`, `kb-told`, `graph-told`, `graph-installed`), two trials, no step limit. The wiki was written by Sonnet at the thorough depth. |
| `erpnext` | `capped-sonnet` | Claude Sonnet 5.5 | Claude Opus 5.5 | The same with `--max-calls 14`. |
| `erpnext` | `capped-opus` | Claude Opus 5.5 | Claude Opus 5.5 | The same with `--max-calls 14`, one trial. |

Audits, all of 13 December 2026: `sonnet-overview` and `opus-overview` (99 pages of the stores
`micronaut` and `micronaut-opus`, both verifiers on every page) and `sonnet-thorough` (28 pages of
the seven large repositories in `micronaut-thorough`, the second verifier on a fifth of them).

`audit/graphify-edges` is the same audit applied to 370 edges of the Graphify graph instead of
statements of a page (both verifiers on every edge); `audit/graphify-edges.classified.json` sorts
the edges a verifier contradicted into errors of the graph and artefacts of the wording.
`graphify/` has what the build of the graph printed, the output of the single-query
comparison, what naming the communities printed (`label.txt`) and which Graphify commands the
installed arms ran (`installed-commands.json`). `erpnext-extract.txt` and `erpnext-label.txt` are what the build and the naming printed for the ERPNext graph. The graph itself (603 MB) is not kept: `bench/README.md` has the command that builds
it from the checkouts in seven minutes without a model.

## Working the numbers out again

The folder has the layout of the benchmark's own data directory, so the harness reads it when it is
told to:

```bash
ATLAS_BENCH_HOME=bench/results npm run bench -- report --suite hmpps --run main-sonnet
ATLAS_BENCH_HOME=bench/results npm run bench -- cuts --suite hmpps --run main-sonnet
```

Both commands read the records and judgments and call no model. They write `report.md` and
`cuts.txt` back into the run's folder.

The comparison of the three Micronaut sets and the audit tables, also without a model:

```bash
export ATLAS_BENCH_HOME=bench/results
LARGE=micronaut-aws,micronaut-core,micronaut-data,micronaut-mcp,micronaut-openapi,micronaut-security,micronaut-serialization
node bench/compare-stores.ts micronaut/main-sonnet micronaut-thorough/kbonly-sonnet micronaut-opus/kbonly-sonnet --large $LARGE
node bench/audit-summary.ts sonnet-overview opus-overview sonnet-thorough
AUDIT_ONLY=$LARGE node bench/audit-summary.ts sonnet-overview sonnet-thorough   # the same repositories at two depths
node bench/graphify/classify-edges.cjs bench/results/audit/graphify-edges          # the edges of the graph
```

## What is not here

- The transcripts of the sessions (every message and tool call, about 250 MB). They stay in
  `bench/data/runs/` on the machine the benchmark ran on, which git ignores.
- The database of a store. A store is built again from an Atlas data directory by
  `npm run bench -- prepare`; the pages here are the content it served.
- The checkouts. `manifest.json` names the remote and the commit of each repository.
