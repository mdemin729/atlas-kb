// The `kb-only` arm of one set of tasks answered from several stores, paired by task. Calls no model.
//   node bench/compare-stores.ts <suite>/<run> <suite>/<run> [...] [--large <repo,repo,...>]
// The first run is the one the others are compared with, and its tasks are the set: a task counts
// when the first run has a judged `kb-only` session of it. `--large` names the repositories whose
// wikis differ between the stores, and adds the cuts by them.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadSuite, loadTasks, runDir } from "./paths.ts";
import { parseAnswer, score } from "./scoring.ts";
import { mean, paired } from "./stats.ts";
import type { Task } from "./types.ts";

const { values, positionals } = parseArgs({ options: { large: { type: "string", default: "" } }, allowPositionals: true });
if (positionals.length < 2) {
  console.error("Usage: node bench/compare-stores.ts <suite>/<run> <suite>/<run> [...] [--large <repo,...>]");
  process.exit(1);
}
const large = values.large.split(",").filter(Boolean);

type Cell = { score: number; falseClaims: number; cost: number };

/** The mean of the judged `kb-only` sessions of every task in one run. */
function cells(spec: string, tasks: Task[]): Map<string, Cell> {
  const [suiteId, run] = spec.split("/");
  const dir = runDir(loadSuite(suiteId), run);
  const out = new Map<string, Cell>();
  for (const task of tasks) {
    const scored: Cell[] = [];
    for (let trial = 1; ; trial++) {
      const file = path.join(dir, `${task.id}__kb-only__t${trial}.json`);
      const judged = file.replace(/\.json$/, ".judge.json");
      if (!existsSync(file)) break;
      if (!existsSync(judged)) continue;
      const record = JSON.parse(readFileSync(file, "utf8"));
      const s = score(task, parseAnswer(record.answer), JSON.parse(readFileSync(judged, "utf8")));
      scored.push({ score: s.score, falseClaims: s.falseClaims, cost: record.costUsd ?? 0 });
    }
    if (scored.length) {
      out.set(task.id, {
        score: mean(scored.map((c) => c.score)),
        falseClaims: mean(scored.map((c) => c.falseClaims)),
        cost: mean(scored.map((c) => c.cost)),
      });
    }
  }
  return out;
}

const all = loadTasks(loadSuite(positionals[0].split("/")[0]));
const base = cells(positionals[0], all);
const tasks = all.filter((task) => base.has(task.id));
const runs = positionals.map((spec, i) => ({ spec, cells: i === 0 ? base : cells(spec, tasks) }));

const cuts: [string, (task: Task) => boolean][] = [["all tasks", () => true]];
if (large.length) {
  cuts.push(
    ["only large repositories", (task) => task.repos.every((repo) => large.includes(repo))],
    ["a large repository among others", (task) => task.repos.some((repo) => large.includes(repo)) && !task.repos.every((repo) => large.includes(repo))],
    ["no large repository", (task) => !task.repos.some((repo) => large.includes(repo))],
  );
}

const f = (x: number) => x.toFixed(2);
const signed = (x: number) => (x >= 0 ? "+" : "") + f(x);
for (const [name, pick] of cuts) {
  const set = tasks.filter(pick);
  console.log(`\n${name} (${set.length})`);
  for (const run of runs) {
    const found = set.map((task) => run.cells.get(task.id)).filter((cell) => cell !== undefined);
    console.log(
      `  ${run.spec.padEnd(36)} n=${found.length}  score ${f(mean(found.map((c) => c.score)))}  false claims ${f(mean(found.map((c) => c.falseClaims)))}` +
        `  $${f(mean(found.map((c) => c.cost)))}  at zero ${found.filter((c) => c.score === 0).length}`,
    );
  }
  for (const run of runs.slice(1)) {
    const diffs = set.filter((task) => run.cells.has(task.id)).map((task) => run.cells.get(task.id)!.score - base.get(task.id)!.score);
    if (diffs.length < 2) continue;
    const p = paired(diffs);
    console.log(`  ${run.spec} - ${runs[0].spec}: ${signed(p.mean)} [${signed(p.lo)}, ${signed(p.hi)}], p=${p.p.toFixed(3)}, n=${p.n}`);
  }
}
