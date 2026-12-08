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

## Working the numbers out again

The folder has the layout of the benchmark's own data directory, so the harness reads it when it is
told to:

```bash
ATLAS_BENCH_HOME=bench/results npm run bench -- report --suite hmpps --run main-sonnet
ATLAS_BENCH_HOME=bench/results npm run bench -- cuts --suite hmpps --run main-sonnet
```

Both commands read the records and judgments and call no model. They write `report.md` and
`cuts.txt` back into the run's folder.

## What is not here

- The transcripts of the sessions (every message and tool call, about 160 MB). They stay in
  `bench/data/runs/` on the machine the benchmark ran on, which git ignores.
- The database of a store. A store is built again from an Atlas data directory by
  `npm run bench -- prepare`; the pages here are the content it served.
- The checkouts. `manifest.json` names the remote and the commit of each repository.
