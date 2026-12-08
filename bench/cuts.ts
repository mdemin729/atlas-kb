import type { Row } from "./report.ts";
import { mean, paired } from "./stats.ts";
import type { ArmId, Task } from "./types.ts";

// Cuts of a run that the report does not make: each arm by kind of task and by whether the wiki was
// used, the comparisons again on the tasks the model cannot answer from memory, the sessions that
// used the wiki against the control on the same tasks, and what a session that fetches went for.

const f = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "-");
const signed = (x: number) => `${x >= 0 ? "+" : ""}${f(x)}`;
const kbCalls = (row: Row) =>
  Object.entries(row.record.toolCalls)
    .filter(([tool]) => tool.startsWith("mcp__atlas__") && !/__(search_code|read_file|find_files)$/.test(tool))
    .reduce((n, [, count]) => n + count, 0);

const COMPARISONS: [ArmId, ArmId][] = [
  ["kb", "clones"],
  ["fetch-kb", "fetch"],
  ["kb-told", "clones"],
  ["fetch-kb-told", "fetch"],
  ["fetch", "clones"],
  ["kb-only", "clones"],
  ["kb-code", "kb-only"],
  ["kb-code", "clones"],
  ["kb-code", "fetch-kb-told"],
];

export function cuts(title: string, tasks: Task[], rows: Row[]): string {
  const out: string[] = [];
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const cross = (id: string) => ["cross-flow", "impact"].includes(byId.get(id)!.category);
  const arms = [...new Set(rows.map((row) => row.record.arm))];
  const total = rows.reduce((n, row) => n + (row.record.costUsd ?? 0), 0);
  out.push(
    `${title}: ${rows.length} runs, $${total.toFixed(2)}, judged ${rows.filter((row) => row.score).length}, not ok ${rows.filter((row) => row.record.status !== "ok").length}`,
    "",
  );

  const cut = (set: Row[]) => {
    const scored = set.filter((row) => row.score);
    return (
      `n=${set.length} score=${f(mean(scored.map((row) => row.score!.score)))} false=${f(mean(scored.map((row) => row.score!.falseClaims)))} ` +
      `$${f(mean(set.map((row) => row.record.costUsd ?? NaN)))} ${f(mean(set.map((row) => (row.record.durationApiMs ?? NaN) / 1000)))}s ` +
      `fetched=${f(mean(set.map((row) => row.record.fetched?.length ?? 0)))}`
    );
  };
  for (const arm of arms) {
    const of = rows.filter((row) => row.record.arm === arm);
    const used = of.filter((row) => kbCalls(row) > 0);
    out.push(`${arm.padEnd(14)} all ${cut(of)} | cross ${cut(of.filter((row) => cross(row.record.task)))} | single ${cut(of.filter((row) => !cross(row.record.task)))}`);
    if (used.length > 0 && used.length < of.length) out.push(`${"".padEnd(14)} used KB ${cut(used)} | did not ${cut(of.filter((row) => kbCalls(row) === 0))}`);
  }
  out.push("");

  // What a session that fetches went for: how many of the repositories the task needs it fetched,
  // and how many of those it fetched the task needs.
  for (const arm of arms) {
    const of = rows.filter((row) => row.record.arm === arm && row.record.fetched);
    if (!of.some((row) => row.record.fetched!.length > 0)) continue;
    const needed = (row: Row) => byId.get(row.record.task)!.repos;
    const hit = (row: Row) => row.record.fetched!.filter((name) => needed(row).includes(name)).length;
    const recall = mean(of.map((row) => hit(row) / needed(row).length));
    const precision = mean(of.filter((row) => row.record.fetched!.length > 0).map((row) => hit(row) / row.record.fetched!.length));
    const all = of.filter((row) => hit(row) === needed(row).length).length;
    const none = of.filter((row) => row.record.fetched!.length === 0).length;
    out.push(
      `${arm.padEnd(14)} fetched ${f(mean(of.map((row) => row.record.fetched!.length)))} repositories; of the needed ones ${f(recall)}; ` +
        `of the fetched ones needed ${f(precision)}; every needed one in ${all} of ${of.length} runs; nothing fetched in ${none}`,
    );
  }
  out.push("");

  const taskMean = (arm: ArmId, pick: (row: Row) => number) => {
    const cells = new Map<string, number[]>();
    for (const row of rows) if (row.record.arm === arm && row.score) cells.set(row.record.task, [...(cells.get(row.record.task) ?? []), pick(row)]);
    return new Map([...cells].map(([task, values]) => [task, mean(values)]));
  };
  const line = (name: string, score: number[], cost: number[], time: number[]) => {
    const [d, c, t] = [paired(score), paired(cost), paired(time)];
    return (
      `${name}: score ${signed(d.mean)} [${f(d.lo)}, ${f(d.hi)}] p=${d.p.toFixed(3)} n=${d.n}; ` +
      `cost x${f(Math.exp(c.mean))} [x${f(Math.exp(c.lo))}, x${f(Math.exp(c.hi))}]; time x${f(Math.exp(t.mean))} [x${f(Math.exp(t.lo))}, x${f(Math.exp(t.hi))}]`
    );
  };

  // The sessions of an arm that called the wiki, against the control on the same tasks. The session
  // chose whether to call it, so this is not a randomised comparison.
  for (const [treatment, control] of COMPARISONS) {
    const used = rows.filter((row) => row.record.arm === treatment && row.score && kbCalls(row) > 0);
    const all = rows.filter((row) => row.record.arm === treatment && row.score);
    if (used.length === all.length) continue;
    const [score, cost, time] = [taskMean(control, (row) => row.score!.score), taskMean(control, (row) => row.record.costUsd ?? NaN), taskMean(control, (row) => row.record.durationApiMs ?? NaN)];
    const both = used.filter((row) => score.has(row.record.task));
    if (both.length < 2) continue;
    out.push(
      line(
        `${treatment} runs that used the wiki vs ${control}, same tasks`,
        both.map((row) => row.score!.score - score.get(row.record.task)!),
        both.map((row) => Math.log((row.record.costUsd ?? NaN) / cost.get(row.record.task)!)),
        both.map((row) => Math.log((row.record.durationApiMs ?? NaN) / time.get(row.record.task)!)),
      ),
    );
  }
  out.push("");

  // The report's comparisons again, on the tasks the model does not answer from memory.
  const closed = taskMean("closed", (row) => row.score!.score);
  const unknown = (id: string) => (closed.get(id) ?? 0) < 0.6;
  if (closed.size > 0) out.push(`tasks not known from memory (closed-book < 0.6): ${tasks.filter((task) => unknown(task.id)).length} of ${tasks.length}`);
  const groups: [string, (id: string) => boolean][] = [["all", () => true]];
  if (closed.size > 0) groups.push(["unknown", unknown], ["unknown cross", (id) => unknown(id) && cross(id)]);
  for (const [treatment, control] of COMPARISONS) {
    const [t, c] = [taskMean(treatment, (row) => row.score!.score), taskMean(control, (row) => row.score!.score)];
    const [tc, cc] = [taskMean(treatment, (row) => row.record.costUsd ?? NaN), taskMean(control, (row) => row.record.costUsd ?? NaN)];
    const [tt, ct] = [taskMean(treatment, (row) => row.record.durationApiMs ?? NaN), taskMean(control, (row) => row.record.durationApiMs ?? NaN)];
    for (const [name, keep] of groups) {
      const ids = [...t.keys()].filter((id) => c.has(id) && keep(id));
      if (ids.length < 2) continue;
      out.push(
        line(
          `${treatment} vs ${control} [${name}]`,
          ids.map((id) => t.get(id)! - c.get(id)!),
          ids.map((id) => Math.log(tc.get(id)! / cc.get(id)!)),
          ids.map((id) => Math.log(tt.get(id)! / ct.get(id)!)),
        ),
      );
    }
  }
  out.push("");

  const known = rows.filter((row) => row.record.arm === "closed" && row.score && row.score.score >= 0.6).map((row) => `${row.record.task}=${f(row.score!.score)}`);
  if (closed.size > 0) out.push(`closed-book >= 0.6: ${known.join(", ") || "none"}`);
  const tools: Record<string, number> = {};
  for (const row of rows) {
    for (const [tool, count] of Object.entries(row.record.toolCalls)) {
      if (tool.startsWith("mcp__atlas__")) tools[`${row.record.arm}:${tool.slice(12)}`] = (tools[`${row.record.arm}:${tool.slice(12)}`] ?? 0) + count;
    }
  }
  out.push(`KB tool calls: ${JSON.stringify(tools)}`, "");
  return out.join("\n");
}
