import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { AgentBackendId } from "../shared/types.ts";
import { runConsumer } from "./consumer.ts";
import { cuts } from "./cuts.ts";
import { judge } from "./judge.ts";
import { emptyDir, graphOnlyDir, loadSuite, loadTasks, runDir, sessionDir } from "./paths.ts";
import { ARMS, taskPrompt } from "./prompt.ts";
import { report, type Row } from "./report.ts";
import { parseAnswer, score } from "./scoring.ts";
import { shuffled } from "./stats.ts";
import { prepareSources, prepareStore, prepareWorkspace, startStore } from "./store.ts";
import type { ArmId, Judgment, RunRecord, Suite } from "./types.ts";

const USAGE = `Usage: npm run bench -- <command> [options]

  prepare   Copy the knowledge bases of a suite into a store and build the workspace of checkouts.
  check     One cheap session with the MCP server attached: shows what a session is given.
  serve     Serve the store until stopped, for runs started side by side to share.
  run       Run tasks in the chosen arms. Runs that are already recorded are skipped.
  judge     Grade the recorded answers. Answers that are already graded are skipped.
  report    Print the report of a run and write it next to the records.
  cuts      Print further cuts of a run (by kind of task, by use of the wiki, by what was fetched) and write them too.

Options:
  --suite <id>            suite in bench/suites (default: pilot)
  --run <name>            name of the run; records go to bench/data/runs/<suite>/<name> (default: default)
  --arms <list>           closed, clones, kb, fetch, fetch-kb, kb-told, fetch-kb-told, kb-only, kb-code,
                          graph, graph-told, graph-only, graph-code, kb-graph-only, graph-installed,
                          graph-installed-strict, graph-installed-only (default: clones,kb)
  --trials <n>            trials per task and arm (default: 1)
  --tasks <list>          task ids (default: all)
  --model <id>            model of the benchmarked sessions (default: the harness's own)
  --effort <level>        effort of the benchmarked sessions (default: the model's own)
  --max-turns <n>         turn limit per session (default: 60)
  --max-calls <n>         step limit per session: the most responses of the model, the answer
                          among them; the prompt says so (default: none)
  --max-budget <usd>      spend limit per session (default: 5)
  --max-total <usd>       stop starting sessions once this much was spent in this invocation
  --judge-backend <id>    claude, opencode or adk; the same judge for every arm of a run
  --judge-model <id>      model of the judge, in that backend's notation
  --redo                  run or judge again what is already recorded
`;

const recordPath = (dir: string, task: string, arm: ArmId, trial: number) => path.join(dir, `${task}__${arm}__t${trial}.json`);
const readJson = <T>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T;
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function loadRecords(dir: string): { file: string; record: RunRecord }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /__t\d+\.json$/.test(name))
    .sort()
    .map((name) => ({ file: path.join(dir, name), record: readJson<RunRecord>(path.join(dir, name)) }));
}

const judgmentPath = (recordFile: string) => recordFile.replace(/\.json$/, ".judge.json");

export async function main(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      suite: { type: "string", default: "pilot" },
      run: { type: "string", default: "default" },
      arms: { type: "string", default: "clones,kb" },
      trials: { type: "string", default: "1" },
      tasks: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      "max-turns": { type: "string", default: "60" },
      "max-calls": { type: "string" },
      "max-budget": { type: "string", default: "5" },
      "max-total": { type: "string" },
      "judge-backend": { type: "string" },
      "judge-model": { type: "string" },
      redo: { type: "boolean", default: false },
    },
  });
  const command = positionals[0];
  if (!command || !["prepare", "check", "serve", "run", "judge", "report", "cuts"].includes(command)) {
    console.log(USAGE);
    process.exitCode = command ? 1 : 0;
    return;
  }
  if (!/^[A-Za-z0-9._-]+$/.test(values.run)) throw new Error(`"${values.run}" is not a run name.`);
  const suite = loadSuite(values.suite);
  const wanted = values.tasks?.split(",").map((id) => id.trim());
  const tasks = loadTasks(suite).filter((task) => !wanted || wanted.includes(task.id));
  const dir = runDir(suite, values.run);

  if (command === "prepare") {
    const manifest = await prepareStore(suite, values.redo);
    const workspace = await prepareWorkspace(suite, manifest, values.redo);
    console.log(`Store: ${manifest.kbs.length} knowledge bases, ${manifest.kbs.reduce((n, kb) => n + Object.keys(kb.pages).length, 0)} pages.`);
    console.log(`Workspace: ${workspace}`);
    return;
  }

  if (command === "check") return check(suite, values.model ?? null);

  if (command === "serve") {
    await prepareStore(suite);
    const store = await startStore(suite, true);
    console.log(`The store of ${suite.id} is served at ${store.mcpUrl}. Stop this process to stop it.`);
    await new Promise(() => {});
  }

  if (command === "run") {
    const arms = values.arms.split(",").map((id) => {
      const arm = ARMS[id.trim() as ArmId];
      if (!arm) throw new Error(`Unknown arm "${id}".`);
      return arm;
    });
    if (tasks.length === 0) throw new Error("No tasks to run.");
    const manifest = await prepareStore(suite);
    const workspace = await prepareWorkspace(suite, manifest);
    mkdirSync(dir, { recursive: true });
    if (arms.some((arm) => arm.code)) await prepareSources(suite, manifest);
    const store = arms.some((arm) => arm.mcp) ? await startStore(suite) : null;
    // The graph is built outside the harness (bench/README.md says how); a run is told where it is.
    const graph = process.env.ATLAS_BENCH_GRAPH ? path.resolve(process.env.ATLAS_BENCH_GRAPH) : undefined;
    if (arms.some((arm) => arm.graph) && !(graph && existsSync(graph))) throw new Error("An arm with a graph needs ATLAS_BENCH_GRAPH, the path of a graph.json built by Graphify.");
    // An installed Graphify keeps its graph in the project: `bench/graphify/place.ts` puts it there.
    for (const arm of arms.filter((candidate) => candidate.installed)) {
      const project = arm.clones ? workspace : graphOnlyDir(suite);
      if (!existsSync(path.join(project, "graphify-out", "graph.json"))) throw new Error(`Arm ${arm.id} needs a graph in ${path.join(project, "graphify-out")}: bench/README.md says how it is placed.`);
    }
    const limit = values["max-total"] ? Number(values["max-total"]) : Infinity;
    let spent = 0;
    try {
      for (let trial = 1; trial <= Number(values.trials); trial++) {
        // Tasks in a new order every trial, and the arms of one task back to back in an order of
        // their own, so that neither the time of day nor a warm cache favours an arm.
        for (const task of shuffled(tasks, `${values.run}:${trial}`)) {
          for (const arm of shuffled(arms, `${values.run}:${trial}:${task.id}`)) {
            const file = recordPath(dir, task.id, arm.id, trial);
            if (!values.redo && existsSync(file) && readJson<RunRecord>(file).status !== "error") continue;
            if (spent >= limit) {
              console.log(`Stopped: $${spent.toFixed(2)} spent, the limit is $${limit}.`);
              return;
            }
            // A session that fetches its checkouts gets a directory of its own, empty at the start.
            const own = arm.fetch ? sessionDir(suite, values.run, path.basename(file, ".json")) : null;
            if (own) {
              rmSync(own, { recursive: true, force: true, maxRetries: 3 });
              mkdirSync(path.join(own, "repos"), { recursive: true });
            }
            const result = await runConsumer({
              arm,
              prompt: taskPrompt(suite, manifest, task, arm, values["max-calls"] ? Number(values["max-calls"]) : undefined),
              cwd: own ?? (arm.clones ? workspace : arm.installed ? graphOnlyDir(suite) : emptyDir(suite)),
              mcpUrl: store?.mcpUrl ?? "",
              graph: arm.graph ? graph : undefined,
              checkouts: arm.fetch ? { names: suite.repos, from: path.join(workspace, "repos") } : undefined,
              // In an open suite every session that has anything to look at can ask which repositories there are.
              listing:
                suite.open && (arm.clones || arm.fetch || arm.mcp || arm.graph || arm.installed)
                  ? [...suite.repos].sort().map((name) => ({ name, description: suite.descriptions?.[name] ?? "" }))
                  : undefined,
              model: values.model ?? null,
              effort: values.effort ?? null,
              maxTurns: Number(values["max-turns"]),
              maxCalls: values["max-calls"] ? Number(values["max-calls"]) : undefined,
              maxBudgetUsd: Number(values["max-budget"]),
              transcript: file.replace(/\.json$/, ".jsonl"),
            });
            const record: RunRecord = {
              suite: suite.id,
              run: values.run,
              task: task.id,
              arm: arm.id,
              trial,
              requestedModel: values.model ?? null,
              requestedEffort: values.effort ?? null,
              ...result,
            };
            writeJson(file, record);
            if (own) rmSync(own, { recursive: true, force: true, maxRetries: 3 });
            spent += record.costUsd ?? 0;
            const calls = Object.entries(record.toolCalls).map(([tool, n]) => `${tool.replace(/^mcp__atlas__/, "kb:").replace(/^mcp__graphify__/, "graph:").replace(/^mcp__workspace__fetch_repository$/, "fetch").replace(/^mcp__workspace__list_repositories$/, "list")}x${n}`).join(" ");
            console.log(
              `${task.id} ${arm.id.padEnd(6)} t${trial} ${record.status.padEnd(10)} $${(record.costUsd ?? 0).toFixed(2)} ${Math.round(record.wallMs / 1000)}s ` +
                `${record.modelCalls} calls ${calls}${record.error ? ` | ${record.error}` : ""}`,
            );
          }
        }
      }
    } finally {
      store?.stop();
    }
    console.log(`Spent $${spent.toFixed(2)} in this invocation.`);
    return;
  }

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const records = loadRecords(dir).filter(({ record }) => byId.has(record.task));
  if (records.length === 0) throw new Error(`No records in ${dir}.`);

  if (command === "judge") {
    const backend = values["judge-backend"] as AgentBackendId | undefined;
    if (!backend) throw new Error("Name the judge: --judge-backend and, unless the backend has a default, --judge-model.");
    mkdirSync(emptyDir(suite), { recursive: true });
    for (const { file, record } of records) {
      const target = judgmentPath(file);
      if (existsSync(target) && !values.redo) continue;
      const task = byId.get(record.task)!;
      const answer = parseAnswer(record.answer);
      const judgment: Judgment = answer.prose
        ? await judge(task, answer.prose, { backend, model: values["judge-model"] ?? null, cwd: emptyDir(suite) }, path.basename(file))
        : // Nothing was written, so nothing was asserted; the judge is not asked.
          { judgeBackend: backend, judgeModel: values["judge-model"] ?? null, verdicts: Object.fromEntries([...task.facts, ...task.distractors].map((s) => [s.id, "absent"])), scrubbed: 0 };
      writeJson(target, judgment);
      const result = score(task, answer, judgment);
      console.log(`${record.task} ${record.arm.padEnd(6)} t${record.trial} score ${result.score.toFixed(2)} recall ${result.recall.toFixed(2)} false ${result.falseClaims}`);
    }
    return;
  }

  const rows: Row[] = records.map(({ file, record }) => {
    const judgment = existsSync(judgmentPath(file)) ? readJson<Judgment>(judgmentPath(file)) : null;
    return { record, score: judgment ? score(byId.get(record.task)!, parseAnswer(record.answer), judgment) : null, scrubbed: judgment?.scrubbed ?? 0 };
  });
  const title = `Benchmark ${suite.id} / ${values.run}`;
  const text = command === "cuts" ? cuts(title, tasks, rows) : report(title, tasks, rows);
  writeFileSync(path.join(dir, command === "cuts" ? "cuts.txt" : "report.md"), text);
  console.log(text);
}

/**
 * Shows what a session with the MCP server is given, for the price of one short turn: the tools it
 * starts with, whether the server is connected, and what the model says its instructions are.
 */
async function check(suite: Suite, model: string | null) {
  const manifest = await prepareStore(suite);
  const workspace = await prepareWorkspace(suite, manifest);
  const dir = runDir(suite, "check");
  mkdirSync(dir, { recursive: true });
  const store = await startStore(suite);
  try {
    const result = await runConsumer({
      arm: ARMS.kb,
      prompt:
        "Do not call any tool. List: (1) the names of all tools you have, (2) word for word, any instructions an MCP server gave you, " +
        "(3) any project or user instructions (CLAUDE.md, memory, skills) you were given, or 'none'.",
      cwd: workspace,
      mcpUrl: store.mcpUrl,
      model,
      effort: null,
      maxTurns: 2,
      maxBudgetUsd: 1,
      transcript: path.join(dir, "check.jsonl"),
    });
    console.log(`Status: ${result.status}${result.error ? ` (${result.error})` : ""}`);
    console.log(`Model: ${result.model}, Claude Code ${result.harnessVersion}, cost $${(result.costUsd ?? 0).toFixed(3)}`);
    console.log(`Tools: ${result.tools.join(", ")}`);
    console.log(`MCP servers: ${result.mcpServers.map((s) => `${s.name} (${s.status})`).join(", ") || "none"}`);
    console.log(`Skills: ${result.skills}, plugins: ${result.plugins}`);
    console.log(`\n${result.answer}`);
  } finally {
    store.stop();
  }
}
