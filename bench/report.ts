import { mean, median, paired, sd, tCritical, type Paired } from "./stats.ts";
import { CROSS_REPO } from "./types.ts";
import type { ArmId, RunRecord, Score, Task } from "./types.ts";

// Turns the records of a run into a Markdown report: what each arm scored and cost, what the
// knowledge bases changed per task, and how noisy the measurement is.

export interface Row {
  record: RunRecord;
  score: Score | null;
  scrubbed: number;
}

const ARM_ORDER: ArmId[] = ["closed", "clones", "kb", "kb-told", "fetch", "fetch-kb", "fetch-kb-told", "kb-only", "kb-code", "graph", "graph-told", "graph-only", "graph-code", "kb-graph-only", "graph-installed", "graph-installed-strict", "graph-installed-only"];
const ARM_LABEL: Record<ArmId, string> = {
  closed: "Closed-book",
  clones: "Clones",
  kb: "Clones + KB",
  fetch: "Fetch",
  "fetch-kb": "Fetch + KB",
  "kb-told": "Clones + KB, told",
  "fetch-kb-told": "Fetch + KB, told",
  "kb-only": "KB only",
  "kb-code": "KB + code over MCP",
  graph: "Clones + graph",
  "graph-told": "Clones + graph, told",
  "graph-only": "Graph only",
  "graph-code": "KB + code over MCP + graph",
  "kb-graph-only": "KB + graph, no code",
  "graph-installed": "Clones + Graphify installed",
  "graph-installed-strict": "Clones + Graphify installed, strict",
  "graph-installed-only": "Graphify installed, no code",
};

/** The comparisons a report makes, treatment against control, where a run has both arms. */
const COMPARISONS: { treatment: ArmId; control: ArmId; title: string }[] = [
  { treatment: "kb", control: "clones", title: "Clones + KB against clones only" },
  { treatment: "fetch-kb", control: "fetch", title: "Nothing checked out: with the knowledge bases against without" },
  { treatment: "fetch-kb", control: "clones", title: "Nothing checked out but the knowledge bases, against every checkout in place" },
  { treatment: "kb-told", control: "clones", title: "Clones + KB, told to start with the wikis, against clones only" },
  { treatment: "fetch-kb-told", control: "fetch", title: "Nothing checked out: told to start with the wikis, against no knowledge bases" },
  { treatment: "kb-only", control: "clones", title: "The wikis and no code, against the checkouts and no wikis" },
  { treatment: "kb-code", control: "kb-only", title: "The wikis and the code over MCP, against the wikis alone" },
  { treatment: "kb-code", control: "clones", title: "The wikis and the code over MCP, against the checkouts and no wikis" },
  { treatment: "kb-code", control: "fetch-kb-told", title: "The code over MCP against fetched checkouts, both told to start with the wikis" },
  { treatment: "graph", control: "clones", title: "Clones + graph against clones only" },
  { treatment: "graph-told", control: "clones", title: "Clones + graph, told to start with the graph, against clones only" },
  { treatment: "graph-told", control: "kb-told", title: "Clones + graph against clones + KB, both told" },
  { treatment: "graph-only", control: "clones", title: "The graph and no code, against the checkouts" },
  { treatment: "graph-only", control: "kb-only", title: "The graph and no code, against the wikis and no code" },
  { treatment: "graph-code", control: "kb-code", title: "The code over MCP with the graph, against the code over MCP without it" },
  { treatment: "graph-code", control: "clones", title: "The code over MCP with the graph, against the checkouts" },
  { treatment: "kb-graph-only", control: "kb-only", title: "The wikis and the graph and no code, against the wikis alone" },
  { treatment: "kb-graph-only", control: "graph-only", title: "The wikis and the graph and no code, against the graph alone" },
  { treatment: "graph-installed", control: "clones", title: "Graphify as installed, against clones only" },
  { treatment: "graph-installed-strict", control: "clones", title: "Graphify as installed with strict hooks, against clones only" },
  { treatment: "graph-installed-strict", control: "graph-installed", title: "Strict hooks against the hooks that only remind" },
  { treatment: "graph-installed", control: "kb-code", title: "Graphify as installed, against the wikis and the code over MCP" },
  { treatment: "graph-installed-only", control: "graph-only", title: "Graphify as installed and no code, against its MCP server and no code" },
  { treatment: "graph-installed-only", control: "kb-only", title: "Graphify as installed and no code, against the wikis and no code" },
  { treatment: "graph-installed-only", control: "kb-graph-only", title: "Graphify as installed and no code, against the wikis and the graph and no code" },
];

const num = (value: number, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : "–");
const usd = (value: number) => (Number.isFinite(value) ? `$${value.toFixed(2)}` : "–");
const signed = (value: number, digits = 2) => (Number.isFinite(value) ? `${value >= 0 ? "+" : ""}${value.toFixed(digits)}` : "–");
const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((row) => `| ${row.join(" | ")} |`)].join("\n");

const sum = (counts: Record<string, number>, keep: (tool: string) => boolean) =>
  Object.entries(counts).reduce((total, [tool, n]) => total + (keep(tool) ? n : 0), 0);
/**
 * Calls that consulted the wikis. The server's tools that read code are not such calls (`cuts`
 * counts them), and in a session that used them neither is `find_knowledge_base`: there it is how
 * a code tool gets the id of a repository, and says nothing about a page having been read.
 */
const CODE_TOOLS = ["mcp__atlas__search_code", "mcp__atlas__read_file", "mcp__atlas__find_files"];
/** Calls to the Graphify server. */
export function graphCalls(record: RunRecord): number {
  return sum(record.toolCalls, (tool) => tool.startsWith("mcp__graphify__"));
}

export function kbCalls(record: RunRecord): number {
  const readCode = CODE_TOOLS.some((tool) => record.toolCalls[tool]);
  return sum(record.toolCalls, (tool) => tool.startsWith("mcp__atlas__") && !CODE_TOOLS.includes(tool) && !(readCode && tool === "mcp__atlas__find_knowledge_base"));
}
const fileCalls = (record: RunRecord) => sum(record.toolCalls, (tool) => !tool.startsWith("mcp__"));
const fetchedRepos = (record: RunRecord) => record.fetched?.length ?? 0;

/** Per task, the mean of a measure over the trials of one arm. */
function byTask(rows: Row[], arm: ArmId, measure: (row: Row) => number): Map<string, number> {
  const cells = new Map<string, number[]>();
  for (const row of rows) {
    if (row.record.arm !== arm) continue;
    const value = measure(row);
    if (Number.isFinite(value)) cells.set(row.record.task, [...(cells.get(row.record.task) ?? []), value]);
  }
  return new Map([...cells].map(([task, values]) => [task, mean(values)]));
}

const interval = (p: Paired, digits = 2) => `${signed(p.mean, digits)} [${signed(p.lo, digits)}, ${signed(p.hi, digits)}], p = ${num(p.p, 3)}, n = ${p.n}`;

/** A ratio of treatment to control per task, summarised on the log scale and reported as a ratio. */
function ratio(treatment: Map<string, number>, control: Map<string, number>, tasks: string[]): string {
  const logs = tasks.filter((t) => (treatment.get(t) ?? 0) > 0 && (control.get(t) ?? 0) > 0).map((t) => Math.log(treatment.get(t)! / control.get(t)!));
  const p = paired(logs);
  return `x${num(Math.exp(p.mean))} [x${num(Math.exp(p.lo))}, x${num(Math.exp(p.hi))}], p = ${num(p.p, 3)}, n = ${p.n}`;
}

export function report(title: string, tasks: Task[], rows: Row[]): string {
  const out: string[] = [`# ${title}`, ""];
  const arms = ARM_ORDER.filter((arm) => rows.some((row) => row.record.arm === arm));
  const models = [...new Set(rows.map((row) => row.record.model).filter(Boolean))].join(", ");
  const versions = [...new Set(rows.map((row) => row.record.harnessVersion).filter(Boolean))].join(", ");
  const judged = rows.filter((row) => row.score).length;
  out.push(`${rows.length} runs over ${new Set(rows.map((r) => r.record.task)).size} tasks; ${judged} judged. Model: ${models || "unknown"}. Claude Code ${versions || "unknown"}.`, "");

  // The two columns about the graph are there only in a run that has an arm with one.
  const withGraph = arms.some((arm) => arm.startsWith("graph"));
  out.push("## Arms", "");
  out.push(
    table(
      ["Arm", "Runs", "Ended ok", "Score", "Recall", "False claims", "Correct", "Repo F1", "File recall", "Cost mean", "Cost median", "API s", "Wall s", "Model calls", "File tool calls", "Repos fetched", "KB calls", "Used KB", ...(withGraph ? ["Graph calls", "Used graph"] : [])],
      arms.map((arm) => {
        const of = rows.filter((row) => row.record.arm === arm);
        const scored = of.filter((row) => row.score);
        const s = (pick: (score: Score) => number) => mean(scored.map((row) => pick(row.score!)));
        const r = (pick: (record: RunRecord) => number) => mean(of.map((row) => pick(row.record)));
        return [
          arm,
          String(of.length),
          String(of.filter((row) => row.record.status === "ok").length),
          num(s((x) => x.score)),
          num(s((x) => x.recall)),
          num(s((x) => x.falseClaims)),
          `${num(100 * s((x) => Number(x.correct)), 0)}%`,
          num(s((x) => x.repoF1)),
          num(s((x) => x.fileRecall)),
          usd(r((x) => x.costUsd ?? NaN)),
          usd(median(of.map((row) => row.record.costUsd ?? NaN).filter(Number.isFinite))),
          num(r((x) => (x.durationApiMs ?? NaN) / 1000), 0),
          num(r((x) => x.wallMs / 1000), 0),
          num(r((x) => x.modelCalls), 1),
          num(r(fileCalls), 1),
          num(r(fetchedRepos), 1),
          num(r(kbCalls), 1),
          `${num(100 * mean(of.map((row) => Number(kbCalls(row.record) > 0))), 0)}%`,
          ...(withGraph ? [num(r(graphCalls), 1), `${num(100 * mean(of.map((row) => Number(graphCalls(row.record) > 0))), 0)}%`] : []),
        ];
      }),
    ),
    "",
  );

  const scoreOf = (arm: ArmId) => byTask(rows, arm, (row) => row.score?.score ?? NaN);
  const costOf = (arm: ArmId) => byTask(rows, arm, (row) => row.record.costUsd ?? NaN);
  const timeOf = (arm: ArmId) => byTask(rows, arm, (row) => row.record.durationApiMs ?? NaN);
  const fetchedOf = (arm: ArmId) => byTask(rows, arm, (row) => fetchedRepos(row.record));
  const scores = new Map(arms.map((arm) => [arm, scoreOf(arm)]));
  const closed = scores.get("closed") ?? new Map<string, number>();
  const working = arms.filter((arm) => arm !== "closed");

  out.push("## Tasks", "", "Score per arm, then cost per arm.", "");
  out.push(
    table(
      ["Task", "Category", ...arms.map((arm) => ARM_LABEL[arm]), ...working.map((arm) => `$ ${ARM_LABEL[arm]}`)],
      tasks
        .filter((task) => rows.some((row) => row.record.task === task.id))
        .map((task) => [
          task.id,
          task.category,
          ...arms.map((arm) => num(scores.get(arm)!.get(task.id) ?? NaN)),
          ...working.map((arm) => usd(costOf(arm).get(task.id) ?? NaN)),
        ]),
    ),
    "",
  );

  const crossRepo = (id: string) => CROSS_REPO.includes(tasks.find((task) => task.id === id)!.category);
  for (const { treatment, control, title } of COMPARISONS) {
    const [t, c] = [scores.get(treatment), scores.get(control)];
    if (!t || !c) continue;
    const both = tasks.map((task) => task.id).filter((id) => t.has(id) && c.has(id));
    if (both.length < 2) continue;
    out.push(`## ${title}`, "", "Per-task means over the trials, then paired over the tasks; 95% intervals.", "");
    const groups: [string, string[]][] = [
      ["All tasks", both],
      ["Cross-repository tasks", both.filter(crossRepo)],
      ["Single-repository tasks", both.filter((id) => !crossRepo(id))],
    ];
    for (const [name, ids] of groups) {
      if (ids.length < 2 || (name !== "All tasks" && ids.length === both.length)) continue;
      out.push(
        `**${name}**`,
        "",
        `- Score difference: ${interval(paired(ids.map((id) => t.get(id)! - c.get(id)!)))}`,
        `- Cost ratio: ${ratio(costOf(treatment), costOf(control), ids)}`,
        `- Model time ratio: ${ratio(timeOf(treatment), timeOf(control), ids)}`,
      );
      const [ft, fc] = [fetchedOf(treatment), fetchedOf(control)];
      if (ids.some((id) => (ft.get(id) ?? 0) > 0) && ids.some((id) => (fc.get(id) ?? 0) > 0)) {
        out.push(`- Repositories fetched, difference: ${interval(paired(ids.map((id) => (ft.get(id) ?? 0) - (fc.get(id) ?? 0))), 1)}`);
      }
      out.push("");
    }

    // How noisy one run is, and how many tasks a benchmark needs for a given effect.
    const cells = new Map<string, number[]>();
    for (const row of rows) {
      if (!row.score || (row.record.arm !== treatment && row.record.arm !== control)) continue;
      const key = `${row.record.task}/${row.record.arm}`;
      cells.set(key, [...(cells.get(key) ?? []), row.score.score]);
    }
    const repeated = [...cells.values()].filter((values) => values.length > 1);
    const between = sd(both.map((id) => t.get(id)! - c.get(id)!));
    out.push("**Noise**", "");
    if (repeated.length > 0) {
      const within = Math.sqrt(mean(repeated.map((values) => sd(values) ** 2)));
      out.push(`- Score of the same task and arm, between trials: SD ${num(within)} (${repeated.length} cells with more than one trial).`);
    }
    out.push(`- Per-task difference between the arms: SD ${num(between)} over ${both.length} tasks.`);
    // Smallest true difference found four times out of five by a two-sided test at 5%.
    const detectable = [16, 32, 48].map((n) => `${n} tasks: ${num(((tCritical(n - 1) + 0.85) * between) / Math.sqrt(n))}`);
    out.push(`- Smallest difference a run would detect at this noise: ${detectable.join("; ")}.`, "");
  }

  const flags: string[] = [];
  for (const task of tasks) if ((closed.get(task.id) ?? 0) >= 0.6) flags.push(`Task ${task.id} scores ${num(closed.get(task.id)!)} closed-book: the model largely knows the answer without the code.`);
  for (const arm of arms) {
    const of = rows.filter((row) => row.record.arm === arm);
    const capped = of.filter((row) => row.record.status === "max_turns" || row.record.status === "max_budget").length;
    const failed = of.filter((row) => row.record.status === "error").length;
    const loose = of.filter((row) => row.score && !row.score.structured).length;
    const leaks = of.filter((row) => row.scrubbed > 0).length;
    const hooked = of.reduce((total, row) => total + (row.record.hookDenials ?? 0), 0);
    const denied = of.reduce((total, row) => total + row.record.denials, 0) - hooked;
    const warm = mean(of.map((row) => row.record.firstCallCacheRead));
    if (capped) flags.push(`${arm}: ${capped} runs hit the turn or budget limit and are scored on what they had written.`);
    if (failed) flags.push(`${arm}: ${failed} runs failed.`);
    if (loose) flags.push(`${arm}: ${loose} answers had no readable JSON block.`);
    if (leaks) flags.push(`${arm}: ${leaks} answers named the wiki or its server; the words were replaced before judging.`);
    if (denied > 0) flags.push(`${arm}: ${denied} tool calls were refused (a path outside the workspace).`);
    if (hooked) flags.push(`${arm}: ${hooked} tool calls were refused by Graphify's strict hook, once per session before its first graph query.`);
    if (of.length) flags.push(`${arm}: the first model call read ${num(warm, 0)} cached tokens on average, written by earlier runs.`);
  }
  out.push("## Notes", "", ...flags.map((flag) => `- ${flag}`), "");
  return out.join("\n");
}
