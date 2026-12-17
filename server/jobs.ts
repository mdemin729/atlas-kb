import { EventEmitter } from "node:events";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_TEMPLATE, templateName } from "../shared/templates.ts";
import type { Job, JobEvent, JobType, Kb, KbCoverage, KbSourceRef, TokenUsage } from "../shared/types.ts";
import { AgentError, agentSelection, runAgent, type AgentEvent, type AgentResult } from "./agent.ts";
import { KB_DIR, REPO_DIR, STAGING_DIR } from "./config.ts";
import { decrypt } from "./crypto.ts";
import { connections, getSettings, jobs, kbs } from "./db.ts";
import { coverageOf, fixCitations, lintCoverage, readCoverage } from "./coverage.ts";
import { diffSummary, syncRepo, trackedFiles } from "./git.ts";
import { inventory, inventoryTable, isLarge, isProductSource, type Inventory } from "./inventory.ts";
import { kbDir, listPages, prepareStaging, promoteStaging, readInterfaces, writeCatalog, writeManifest } from "./kb.ts";
import { lintMermaid } from "./mermaidLint.ts";
import { gitAuthEnv, parseRepoUrl } from "./providers.ts";
import {
  composeInstructions,
  composePrompt,
  coverageRepairPrompt,
  generatePrompt,
  generationInstructions,
  interfacesRepairPrompt,
  mermaidRepairPrompt,
  updatePrompt,
} from "./prompts.ts";
import { expandScope, indexKb, relationships, withoutInterfaceLists } from "./search.ts";
import { record } from "./telemetry.ts";

// An in-process job queue. Jobs are persisted (status + event log), so the UI can replay progress
// after a reload and a new server process can pick up what the previous one left (`resumeInterrupted`).
// The work itself lives in this process: an agent run cannot be continued by another process, so a
// job that was running when the server stopped starts again from the beginning. That is the right
// trade for a local PoC; a production version would hand jobs to a durable queue and remote agent runners.

const bus = new EventEmitter();
bus.setMaxListeners(0);

const queue: string[] = [];
const running = new Map<string, AbortController>();

/**
 * How many times a job is started at most. Every start after a restart pays for the agent again, so
 * a job the server keeps stopping under (a crash it causes itself, a server that is restarted on
 * every saved file) must come to an end.
 */
export const MAX_STARTS = 3;

/**
 * Takes over the jobs a previous server process left unfinished; called once, when the server starts.
 * A queued job stays in the queue, in its old place. A job that was running goes back in the queue
 * and starts again from the beginning, unless it has been started `MAX_STARTS` times already.
 */
export function resumeInterrupted(): void {
  // Nothing is running yet, so whatever is in the staging folder belongs to a process that is gone.
  for (const entry of readdirSync(STAGING_DIR)) {
    rmSync(path.join(STAGING_DIR, entry), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
  for (const { job, starts } of jobs.unfinished()) {
    if (queue.includes(job.id) || running.has(job.id)) continue;
    if (!kbs.get(job.kbId)) {
      finish(job.id, "failed", { error: "The knowledge base of this job no longer exists." });
    } else if (job.status === "running" && starts >= MAX_STARTS) {
      finish(job.id, "failed", { error: `The server was restarted while the job was running, ${starts} times in a row. It was not started again.` });
    } else {
      if (job.status === "running") {
        jobs.requeue(job.id);
        emit(job.id, { kind: "info", message: "The server was restarted while the job was running. The job is back in the queue and starts again from the beginning" });
      } else {
        emit(job.id, { kind: "info", message: "The server was restarted. The job is still in the queue" });
      }
      kbs.update(job.kbId, { status: "queued", lastError: null });
      queue.push(job.id);
    }
  }
  setImmediate(pump);
}

export function subscribe(jobId: string, listener: (event: JobEvent) => void): () => void {
  bus.on(jobId, listener);
  return () => bus.off(jobId, listener);
}

function emit(jobId: string, ev: Omit<JobEvent, "seq" | "ts">) {
  bus.emit(jobId, jobs.addEvent(jobId, ev));
}

/** `startedBy` is the account that asked for the job; null on an installation without accounts. */
export function enqueue(kb: Kb, type: JobType, startedBy: string | null = null): Job {
  const existing = jobs.activeForKb(kb.id);
  if (existing) return existing;
  const job = jobs.create(kb.id, kb.title, type, startedBy);
  kbs.update(kb.id, { status: "queued", lastError: null });
  emit(job.id, { kind: "info", message: "Job queued" });
  queue.push(job.id);
  setImmediate(pump);
  return job;
}

export function cancel(jobId: string): boolean {
  const queuedAt = queue.indexOf(jobId);
  if (queuedAt >= 0) {
    queue.splice(queuedAt, 1);
    finish(jobId, "cancelled", { error: "Cancelled by user" });
    return true;
  }
  const controller = running.get(jobId);
  if (!controller) return false;
  // The agent process winds down on its own schedule (it can take a few seconds), so say that the request was heard.
  if (!controller.signal.aborted) emit(jobId, { kind: "info", message: "Stop requested; waiting for the agent to shut down" });
  controller.abort();
  return true;
}

function pump() {
  const limit = Math.max(1, getSettings().maxConcurrentJobs);
  while (running.size < limit && queue.length > 0) {
    const jobId = queue.shift()!;
    const controller = new AbortController();
    running.set(jobId, controller);
    void execute(jobId, controller.signal).finally(() => {
      running.delete(jobId);
      pump();
    });
  }
}

function finish(
  jobId: string,
  status: "succeeded" | "failed" | "cancelled",
  extra: { error?: string; costUsd?: number | null; tokens?: TokenUsage | null; numTurns?: number | null; summary?: string | null } = {},
) {
  const job = jobs.get(jobId);
  if (!job) return;
  jobs.setStatus(jobId, status, extra);
  // A job that ends without having run (cancelled in the queue, given up after restarts) has no duration.
  record.jobFinished(job.type, status, job.status === "running" && job.startedAt ? (Date.now() - Date.parse(job.startedAt)) / 1000 : null);
  const kb = kbs.get(job.kbId);
  if (kb) {
    if (status === "succeeded") kbs.update(kb.id, { status: "ready", lastError: null });
    else {
      // A cancelled job is not a failure of the pages that are already there.
      const keepQuiet = status === "cancelled" && kb.pageCount > 0;
      kbs.update(kb.id, { status: kb.pageCount > 0 ? "ready" : "failed", lastError: keepQuiet ? null : (extra.error ?? null) });
    }
  }
  emit(jobId, {
    kind: status === "succeeded" ? "done" : "error",
    message: status === "succeeded" ? "Done" : (extra.error ?? "The job failed"),
  });
}

async function execute(jobId: string, signal: AbortSignal) {
  const job = jobs.get(jobId);
  const kb = job && kbs.get(job.kbId);
  if (!job || !kb) return;
  const stagingDir = path.join(STAGING_DIR, jobId);
  jobs.setStatus(jobId, "running");
  record.jobStarted(job.type, (Date.now() - Date.parse(job.createdAt)) / 1000);
  kbs.update(kb.id, { status: "generating" });
  try {
    // The backend, and the model and the effort chosen for knowledge bases, are read once. Every
    // agent run of the job uses them, the repair passes included, whatever happens to Settings
    // while the job is running. What is chosen there for Ask plays no part in a job.
    const selection = agentSelection("kb");
    // What the job shows as its agent is what this start of it ran on, not an earlier one.
    jobs.setAgent(jobId, { backend: null, model: null, effort: null });
    const agent: Agent = async (run) => {
      jobs.setAgent(jobId, { backend: selection.backend });
      const result = await runAgent(
        {
          ...run,
          backend: selection.backend,
          model: run.model || selection.model,
          effort: run.effort || selection.effort,
          onEvent(event) {
            // The backend names the model it really uses, and the level when one was applied.
            if (event.type === "init") jobs.setAgent(jobId, { model: event.model, ...(event.effort ? { effort: event.effort } : {}) });
            run.onEvent(event);
          },
        },
        job.type,
      );
      // A harness may say only at the end of a run which level the model's own default was.
      if (result.effort) jobs.setAgent(jobId, { effort: result.effort });
      return result;
    };
    const outcome = kb.kind === "repo" ? await runRepoJob(job, kb, stagingDir, signal, agent) : await runComposeJob(job, kb, stagingDir, signal, agent);
    finish(jobId, "succeeded", outcome);
  } catch (e) {
    const cancelled = signal.aborted;
    const message = e instanceof Error ? e.message : String(e);
    if (!(e instanceof AgentError) && !cancelled) console.error(`[job ${jobId}]`, e);
    finish(jobId, cancelled ? "cancelled" : "failed", { error: cancelled ? "Cancelled by user" : message });
  } finally {
    await rm(stagingDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    await writeCatalog().catch(() => {});
  }
}

/** The line a job's log gets when an agent run starts, and how to read the model and the level back from it. */
const startedLine = (model: string, effort: string | null) => `Agent started (model ${model}${effort ? `, ${effort} effort` : ""})`;
const STARTED_LINE = /^Agent started \(model (.+?)(?:, (\S+) effort)?\)$/;

/**
 * Gives jobs from before the agent was recorded their model and effort, from the line their log got
 * when the agent started; called when the server starts. Which backend it was, the log does not say.
 */
export function recordAgentOfOldJobs(): void {
  for (const { jobId, message } of jobs.logLinesOfJobsWithoutModel("Agent started (model %")) {
    const [, model, effort] = STARTED_LINE.exec(message) ?? [];
    // A job has one line for each of its runs, all on the same model; the last one wins.
    if (model) jobs.setAgent(jobId, { model, effort: effort ?? null });
  }
}

/** The turns of the run that completes the wiki of a large repository: it reads far more than a repair of lists or diagrams. */
const COVERAGE_TURNS = 400;

/** `runAgent` bound to the backend, model and effort of one job. */
type Agent = typeof runAgent;

/** What the agent runs of one job consumed, added up: the main run and every repair pass. */
interface Spend {
  /** Null once any run reported no price: an unknown part makes the total unknown, not smaller. */
  costUsd: number | null;
  tokens: TokenUsage | null;
  numTurns: number;
}

const noSpend = (): Spend => ({ costUsd: 0, tokens: null, numTurns: 0 });

function addSpend(total: Spend, run: Pick<AgentResult, "costUsd" | "tokens" | "numTurns">): void {
  total.costUsd = total.costUsd === null || run.costUsd === null ? null : total.costUsd + run.costUsd;
  if (run.tokens) {
    total.tokens = { input: (total.tokens?.input ?? 0) + run.tokens.input, output: (total.tokens?.output ?? 0) + run.tokens.output };
  }
  total.numTurns += run.numTurns ?? 0;
}

interface Outcome extends Spend {
  summary: string | null;
}

/** Turns raw agent activity into the short progress lines the UI shows. */
function progressReporter(jobId: string, roots: { label: string; dir: string }[]) {
  const rel = (p: unknown): string => {
    if (typeof p !== "string" || !p) return "";
    const abs = path.resolve(p);
    for (const root of roots) {
      const r = path.relative(root.dir, abs);
      if (!r.startsWith("..") && !path.isAbsolute(r)) return (root.label + r.split(path.sep).join("/")) || ".";
    }
    return p;
  };
  let changes = 0;
  const reads = new Set<string>();
  const written = new Set<string>();
  return {
    /** The pages the agent wrote or edited, as paths of the wiki. */
    written,
    /** The files the agent opened under a root without a label (the repository), relative to it. */
    reads,
    /** How many times the agent wrote or edited a page. */
    get changes() {
      return changes;
    },
    onEvent(event: AgentEvent) {
      if (event.type === "init") {
        emit(jobId, { kind: "info", message: startedLine(event.model, event.effort) });
      } else if (event.type === "retry") {
        emit(jobId, {
          kind: "info",
          message: `The model provider answered with an error (${event.reason}). Trying again in ${Math.max(1, Math.round(event.delayMs / 1000))} s, attempt ${event.attempt} of ${event.attempts}`,
        });
      } else if (event.type === "context") {
        emit(jobId, {
          kind: "info",
          message: `The conversation reached its size limit, so the content of ${event.removed} older tool call${event.removed === 1 ? "" : "s"} was removed from it`,
        });
      } else if (event.type === "text") {
        const text = event.text.trim();
        emit(jobId, { kind: "text", message: text.length > 600 ? `${text.slice(0, 600)}…` : text });
      } else if (event.type === "tool") {
        if (event.tool === "Write" || event.tool === "Edit") {
          changes++;
          const page = roots.find((root) => root.label && rel(event.path).startsWith(root.label));
          if (page) written.add(rel(event.path).slice(page.label.length));
        }
        if (event.tool === "Read" && typeof event.path === "string" && !path.isAbsolute(rel(event.path)) && !roots.some((root) => root.label && rel(event.path).startsWith(root.label))) {
          reads.add(rel(event.path));
        }
        const detail =
          event.tool === "Read" || event.tool === "Write" || event.tool === "Edit"
            ? rel(event.path)
            : event.tool === "Glob"
              ? (event.pattern ?? "")
              : event.tool === "Grep"
                ? `${event.pattern ?? ""}${event.path ? ` in ${rel(event.path)}` : ""}`
                : "";
        emit(jobId, { kind: "tool", tool: event.tool, message: event.tool, detail });
      }
    },
  };
}

/** Validates every diagram and gives the agent up to two chances to repair the broken ones. */
async function repairMermaid(opts: {
  jobId: string;
  stagingDir: string;
  cwd: string;
  readDirs: string[];
  instructions: string;
  signal: AbortSignal;
  onEvent: (e: AgentEvent) => void;
  /** The job's running total; what the repairs consume is added to it. */
  spend: Spend;
  agent: Agent;
}): Promise<void> {
  let problems = await lintMermaid(opts.stagingDir);
  for (let round = 1; round <= 2 && problems.length > 0; round++) {
    emit(opts.jobId, {
      kind: "phase",
      message: `Diagram check: ${problems.length} failed to parse, the agent is repairing them (attempt ${round})`,
    });
    const fix = await opts.agent({
      prompt: mermaidRepairPrompt(opts.stagingDir, problems),
      cwd: opts.cwd,
      readDirs: opts.readDirs,
      writeDir: opts.stagingDir,
      instructions: opts.instructions,
      maxTurns: 60,
      signal: opts.signal,
      onEvent: opts.onEvent,
    });
    addSpend(opts.spend, fix);
    problems = await lintMermaid(opts.stagingDir);
  }
  emit(opts.jobId, {
    kind: "info",
    message:
      problems.length === 0
        ? "All Mermaid diagrams passed the syntax check"
        : `Diagrams still failing after repair: ${problems.length} (${problems.map((p) => p.page).join(", ")})`,
  });
}

/**
 * Holds the wiki of a large repository to the server's count of its source: a large part without a
 * page, and a page about a part of whose code little was opened, go back to the agent once. One
 * round, because the second would be asked of an agent that has just said what it could not do.
 */
async function repairCoverage(opts: {
  jobId: string;
  stagingDir: string;
  cwd: string;
  inventory: Inventory;
  /** The files of the repository opened for the pages so far; asked again after the run, which adds to them. */
  reads: () => Iterable<string>;
  /** The summary of the wiki the pages were started from, when they were not written anew. */
  earlier: KbCoverage | null;
  instructions: string;
  signal: AbortSignal;
  onEvent: (e: AgentEvent) => void;
  spend: Spend;
  agent: Agent;
}): Promise<{ report: string; completed: boolean }> {
  let report = "";
  let completed = true;
  const said = (p: Awaited<ReturnType<typeof lintCoverage>>) =>
    `${p.missing.length} large director${p.missing.length === 1 ? "y" : "ies"} without a page, ${p.unread.length} page${p.unread.length === 1 ? "" : "s"} written with little of the code opened`;
  let problems = await lintCoverage(opts.stagingDir, opts.inventory, opts.reads(), opts.earlier);
  if (problems.missing.length + problems.unread.length > 0) {
    emit(opts.jobId, { kind: "phase", message: `Coverage check: ${said(problems)}; the agent is completing them` });
    try {
      const fix = await opts.agent({
        prompt: coverageRepairPrompt({
          outDir: opts.stagingDir,
          repoDir: opts.cwd,
          missing: problems.missing,
          unread: problems.unread.map(({ unit, page, read, need }) => ({ ...unit, page, read, need })),
        }),
        cwd: opts.cwd,
        writeDir: opts.stagingDir,
        instructions: opts.instructions,
        maxTurns: COVERAGE_TURNS,
        signal: opts.signal,
        onEvent: opts.onEvent,
      });
      addSpend(opts.spend, fix);
      report = fix.text;
    } catch (e) {
      // The pages that are there were paid for, and are worth more than a failed job: a round that
      // runs out of turns, or that the provider cuts short, leaves what it wrote, and the wiki is
      // published as far as it got. What that round consumed is not known and not counted.
      if (opts.signal.aborted || !(e instanceof AgentError)) throw e;
      completed = false;
      emit(opts.jobId, { kind: "info", message: `The coverage check did not finish (${e.message}); what was written so far is kept` });
    }
    problems = await lintCoverage(opts.stagingDir, opts.inventory, opts.reads(), opts.earlier);
  }
  emit(opts.jobId, {
    kind: "info",
    message:
      problems.missing.length + problems.unread.length === 0
        ? "Every large directory of the source is accounted for, and its page was written from the code"
        : `Coverage after the check: ${said(problems)}`,
  });
  return { report, completed };
}

/**
 * Checks the machine-readable interface lists in interfaces.md and gives the agent up to two chances
 * to make them valid. For a wiki written before the lists existed this is what adds them.
 */
async function repairInterfaces(opts: {
  jobId: string;
  stagingDir: string;
  cwd: string;
  instructions: string;
  signal: AbortSignal;
  onEvent: (e: AgentEvent) => void;
  /** The job's running total; what the repairs consume is added to it. */
  spend: Spend;
  agent: Agent;
}): Promise<{ text: string }> {
  let text = "";
  let report = await readInterfaces(opts.stagingDir);
  // A wiki without interfaces.md has nothing to check; the page set is the agent's call.
  if (!report.exists) return { text };
  for (let round = 1; round <= 2 && report.problems.length > 0; round++) {
    emit(opts.jobId, {
      kind: "phase",
      message: report.declared
        ? `Interface lists: ${report.problems.length} problems in interfaces.md, the agent is fixing them (attempt ${round})`
        : `Interface lists: the agent is adding the provides and consumes lists to interfaces.md (attempt ${round})`,
    });
    const fix = await opts.agent({
      prompt: interfacesRepairPrompt(opts.stagingDir, report.problems.slice(0, 30)),
      cwd: opts.cwd,
      writeDir: opts.stagingDir,
      instructions: opts.instructions,
      maxTurns: 60,
      signal: opts.signal,
      onEvent: opts.onEvent,
    });
    addSpend(opts.spend, fix);
    text = fix.text;
    report = await readInterfaces(opts.stagingDir);
  }
  emit(opts.jobId, {
    kind: "info",
    message:
      report.problems.length === 0
        ? `Interface lists are valid: ${report.provides.length} provided, ${report.consumes.length} consumed`
        : `Interface lists still have problems after repair: ${report.problems.slice(0, 3).join(" ")}`,
  });
  return { text };
}

/** The sources' interface lists joined by name, as text for the composing agent. Empty when no source has lists. */
function matchedInterfaces(sources: Kb[]): string {
  const repos = new Set(kbs.list().filter((kb) => kb.kind === "repo").map((kb) => kb.id));
  const members = expandScope(sources.map((s) => s.id)).filter((id) => repos.has(id));
  const missing = withoutInterfaceLists(members);
  if (missing.length === members.length) return "";
  const found = relationships(members);
  const cap = (lines: string[]) => {
    const unique = [...new Set(lines)];
    return unique.length > 80 ? [...unique.slice(0, 80), `- … and ${unique.length - 80} more`] : unique;
  };
  const label = (row: { kind: string; name: string }) => `${row.kind} "${row.name}"`;
  const perKb = (rows: { kbId: string; kind: string; name: string }[]) => {
    const grouped = new Map<string, string[]>();
    for (const row of rows) grouped.set(row.kbId, [...(grouped.get(row.kbId) ?? []), label(row)]);
    return [...grouped].map(([id, names]) => `- \`${id}\`: ${names.join(", ")}`);
  };
  const out: string[] = [];
  const section = (title: string, lines: string[]) => {
    if (lines.length > 0) out.push(`${title}\n\n${cap(lines).join("\n")}`);
  };
  section(
    "Matched between the sources:",
    found.internal.map((e) => `- \`${e.consumer.kbId}\` consumes ${label(e.provider)}, provided by \`${e.provider.kbId}\``),
  );
  section(
    "Consumed by a source and provided by no source (external to this system, or a match the names do not show):",
    perKb([...found.unprovided, ...found.outbound.map((e) => e.consumer)]),
  );
  section("Provided by a source and consumed by no other source:", perKb(found.unconsumed));
  if (missing.length > 0) {
    out.push(`These sources have no machine-readable lists, so they are not in the join; read their interfaces.md: ${missing.map((id) => `\`${id}\``).join(", ")}`);
  }
  return out.join("\n\n");
}

async function publish(kb: Kb, stagingDir: string, patch: Parameters<typeof kbs.update>[1], contentChanged = true, coverage: KbCoverage | null = null) {
  const pages = await listPages(stagingDir);
  if (!pages.some((p) => p.path.toLowerCase() === "index.md")) {
    throw new AgentError("The agent did not produce index.md, so the knowledge base was not saved.");
  }
  await promoteStaging(stagingDir, kb.id);
  // generatedAt is the version stamp system knowledge bases compare against, so it moves only when pages did.
  kbs.update(kb.id, {
    ...patch,
    pageCount: pages.length,
    ...(contentChanged || !kb.generatedAt ? { generatedAt: new Date().toISOString() } : {}),
  });
  const fresh = kbs.get(kb.id)!;
  // The description shown on cards comes from the index page's summary unless the user wrote one.
  const indexSummary = pages.find((p) => p.path.toLowerCase() === "index.md")?.summary;
  if (!fresh.description && indexSummary) kbs.update(kb.id, { description: indexSummary });
  await writeManifest(kbs.get(kb.id)!, pages, coverage);
  // The search index is derived from the files; if this fails, the next server start indexes the knowledge base.
  await indexKb(kb.id).catch((e) => console.error(`Search index update failed for ${kb.id}:`, e));
  return pages.length;
}

/**
 * The files of a repository the agent opened for the pages a knowledge base has now, read from the
 * log of its jobs: from the last one that wrote the wiki whole to the last that succeeded.
 */
function pastReads(kbId: string, except: string): string[] {
  const done = jobs
    .list()
    .filter((job) => job.kbId === kbId && job.id !== except && job.status === "succeeded" && job.type !== "compose")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const from = done.map((job) => job.type).lastIndexOf("generate");
  return done
    .slice(Math.max(from, 0))
    .flatMap((job) => jobs.events(job.id))
    .filter((event) => event.kind === "tool" && event.tool === "Read" && event.detail && !event.detail.startsWith("wiki/") && !path.isAbsolute(event.detail))
    .map((event) => event.detail!);
}

async function runRepoJob(job: Job, kb: Kb, stagingDir: string, signal: AbortSignal, agent: Agent): Promise<Outcome> {
  const parsed = parseRepoUrl(kb.repoUrl!);
  const repoDir = path.join(REPO_DIR, kb.id);

  emit(job.id, { kind: "phase", message: `Fetching repository ${parsed.path}` });
  const hadClone = existsSync(path.join(repoDir, ".git"));
  const conn = connections.forHost(parsed.host, kb.connectionId);
  const tokenEnc = conn && connections.tokenEnc(conn.id);
  const env = conn && tokenEnc ? gitAuthEnv(conn.provider, parsed.host, decrypt(tokenEnc)) : undefined;
  const syncStarted = Date.now();
  const synced = await syncRepo({ url: parsed.url, dir: repoDir, branch: kb.branch, env }).catch((e) => {
    // Which of the two it was going to be is only known when it worked; a failure is counted as what it set out to do.
    record.gitSync(hadClone ? "fetch" : "clone", "failed", (Date.now() - syncStarted) / 1000);
    throw e;
  });
  record.gitSync(synced.reused ? "fetch" : "clone", "ok", (Date.now() - syncStarted) / 1000);
  if (signal.aborted) throw new AgentError("Cancelled by user");
  emit(job.id, {
    kind: "info",
    message: `${synced.reused ? "Clone updated" : "Repository cloned"}: branch ${synced.branch}, commit ${synced.sha.slice(0, 10)}`,
  });

  // Where the source is, by the server's count. It is what a thorough wiki is written to, and
  // what the summary of any wiki's coverage is made of.
  const counted = await inventory(repoDir);
  const large = isLarge(counted) ? counted : null;
  const published = kb.pageCount > 0 ? await readCoverage(kbDir(kb.id)) : null;
  /** There is a wiki to start from: an update and a deepening revise it, and write it anew only when there is none. */
  const existing = job.type !== "generate" && !!kb.commitSha && kb.pageCount > 0;
  // Deepening is asked for, by a job of its own, and never follows from what is stored: the pages
  // stay, and what the count finds missing or unread goes to the agent.
  const deepen = job.type === "deepen" && existing && !!large;
  if (job.type === "deepen" && existing && !large) {
    emit(job.id, { kind: "info", message: "The repository is not large by the count of its source, so there is nothing to deepen: the job is an update" });
  }

  // Incremental update is possible when there is a previous wiki and git can tell what changed since.
  let diff = null;
  // An update also brings a wiki up to the current format: one written before interfaces.md had
  // machine-readable lists gets them even when the repository has not changed.
  let formatOnly = false;
  /** Nothing changed in the repository, and the wiki is to be deepened: no run but the one that deepens. */
  let deepenOnly = false;
  if (existing) {
    if (kb.commitSha === synced.sha) {
      const lists = await readInterfaces(kbDir(kb.id));
      if (deepen) {
        deepenOnly = true;
        emit(job.id, { kind: "info", message: "No new commits; the knowledge base is deepened as it is" });
      } else if (!lists.exists || lists.problems.length === 0) {
        // A wiki from before the summary of its coverage was kept gets one here, from the log of
        // the jobs that wrote it: no page changes and no model is asked.
        if (!published && counted) {
          const coverage = await coverageOf({ stagingDir: kbDir(kb.id), inventory: counted, commit: synced.sha, depth: "overview", reads: pastReads(kb.id, job.id), earlier: null });
          await writeManifest(kb, await listPages(kbDir(kb.id)), coverage);
          emit(job.id, { kind: "info", message: "The summary of what the pages cover was written; the pages are unchanged" });
        }
        emit(job.id, { kind: "info", message: "No new commits since the knowledge base was generated" });
        return { ...noSpend(), summary: "The knowledge base is already up to date: there are no new commits." };
      } else {
        formatOnly = true;
        emit(job.id, { kind: "info", message: "No new commits; the interface lists in interfaces.md are missing or invalid and will be written" });
      }
    } else {
      diff = await diffSummary(repoDir, kb.commitSha!, synced.sha);
      if (!diff) emit(job.id, { kind: "info", message: "Could not compute the changes, falling back to full generation" });
    }
  }
  /** The job starts from the published pages, and what was read for them still counts. */
  const seeded = !!diff || formatOnly || deepenOnly;
  const earlier = seeded ? published : null;
  // The pages of a wiki from before the summary was kept were read for as well: the log of its jobs says what.
  const readBefore = seeded && !published ? pastReads(kb.id, job.id) : [];
  // A wiki that is written whole is thorough when its knowledge base asks for it (or the job does),
  // and one that is revised is thorough when its pages are, or are being made so.
  const thorough = large && (seeded ? deepen || published?.depth === "thorough" : kb.depth === "thorough" || job.type === "deepen") ? large : null;
  /**
   * The wiki is held to the count when it is written whole at the thorough depth, and when it is
   * deepened. An update of a thorough wiki touched the pages a change concerns: what it opened says
   * nothing about the others, and they were held to the count when they were written.
   */
  const held = !!thorough && !formatOnly && (!seeded || deepen);

  await prepareStaging(stagingDir, seeded ? kb.id : undefined);
  const reporter = progressReporter(job.id, [
    { label: "wiki/", dir: stagingDir },
    { label: "", dir: repoDir },
  ]);
  const reads = () => [...readBefore, ...reporter.reads];
  const instructions = generationInstructions();
  const base = { kb, repoDir, outDir: stagingDir, sha: synced.sha, branch: synced.branch };
  if (thorough && held) {
    emit(job.id, { kind: "info", message: `Large repository: ${thorough.total} source files, ${thorough.units.length} directories large enough to be accounted for` });
  }

  const spend = noSpend();
  let text = "";
  if (!formatOnly && !deepenOnly) {
    emit(job.id, {
      kind: "phase",
      message: diff
        ? `Incremental update: ${diff.files.length}${diff.truncated ? "+" : ""} changed files, ${diff.commits.length} commits`
        : "The agent is exploring the repository and writing the knowledge base",
    });
    const result = await agent({
      prompt: diff
        ? updatePrompt({ ...base, fromSha: kb.commitSha!, diff, large: !!thorough })
        : generatePrompt({ ...base, sourceMap: thorough && inventoryTable(thorough) }),
      cwd: repoDir,
      writeDir: stagingDir,
      instructions,
      maxTurns: 400,
      signal,
      onEvent: reporter.onEvent,
    });
    addSpend(spend, result);
    text = result.text;
  }
  const readFirst = reporter.reads.size;

  /** The round that holds the wiki to the count ran to its end: only then are the pages thorough. */
  let completed = false;
  if (thorough && held) {
    const round = await repairCoverage({ jobId: job.id, stagingDir, cwd: repoDir, inventory: thorough, reads, earlier, instructions, signal, onEvent: reporter.onEvent, spend, agent });
    completed = round.completed;
    text ||= round.report;
  }
  let rewritten = 0;
  if (!formatOnly) {
    const tracked = await trackedFiles(repoDir).catch(() => []);
    // A job that started from the published pages looks at the ones it wrote: the others are as
    // they were, and a change to them would make every system built on this wiki stale.
    const cited = await fixCitations(stagingDir, tracked, seeded ? reporter.written : undefined);
    rewritten = cited.fixed;
    if (cited.fixed + cited.unknown > 0) {
      emit(job.id, {
        kind: "info",
        message: `Cited paths: ${cited.fixed} rewritten from the repository root, ${cited.unknown} name no file of this commit`,
      });
    }
  }

  const lists = await repairInterfaces({ jobId: job.id, stagingDir, cwd: repoDir, instructions, signal, onEvent: reporter.onEvent, spend, agent });

  await repairMermaid({
    jobId: job.id,
    stagingDir,
    cwd: repoDir,
    readDirs: [],
    instructions,
    signal,
    onEvent: reporter.onEvent,
    spend,
    agent,
  });

  // What the wiki covers, kept next to its pages. A job that wrote no prose leaves the summary as it was.
  let coverage = published;
  if (!formatOnly && counted) {
    coverage = await coverageOf({
      stagingDir,
      inventory: counted,
      commit: synced.sha,
      depth: completed ? "thorough" : (earlier?.depth ?? "overview"),
      reads: reads(),
      earlier,
      // Only a job that reads the parts in order to write about them adds to what was read for the pages.
      carry: deepen ? "add" : "keep",
    });
    // The record of what the agent looked at, for whoever compares jobs: it says nothing of how good the pages are.
    emit(job.id, {
      kind: "info",
      message:
        `Source files opened: ${[...reporter.reads].filter(isProductSource).length} of ${counted.total}` +
        (held && !deepenOnly ? ` (${readFirst} files of any kind before the coverage check, ${reporter.reads.size} after)` : ""),
    });
  }

  emit(job.id, { kind: "phase", message: "Publishing the knowledge base" });
  // Adding the interface lists changes no prose, so it does not make the systems built on this wiki stale.
  const contentChanged = !formatOnly && ((!diff && !deepenOnly) || reporter.changes > 0 || rewritten > 0);
  const pageCount = await publish(
    kb,
    stagingDir,
    // A wiki that was deepened to the end is thorough from here on: a regeneration writes it so again.
    { commitSha: synced.sha, branch: synced.branch, ...(deepen && completed ? { depth: "thorough" as const } : {}) },
    contentChanged,
    coverage,
  );
  emit(job.id, {
    kind: "info",
    message: formatOnly
      ? "Interface lists written; the text of the pages is unchanged"
      : contentChanged
        ? `Pages in the knowledge base: ${pageCount}`
        : deepenOnly
          ? "The check found nothing to add; the pages are unchanged"
          : "No page needed changes; the knowledge base now tracks the new commit",
  });
  return { ...spend, summary: (text || lists.text).slice(0, 4000) };
}

async function runComposeJob(job: Job, kb: Kb, stagingDir: string, signal: AbortSignal, agent: Agent): Promise<Outcome> {
  const sources = kb.sources.map((s) => kbs.get(s.id)).filter((s): s is Kb => !!s && s.pageCount > 0);
  const missing = kb.sources.filter((s) => !sources.some((x) => x.id === s.id));
  if (sources.length < 2) {
    throw new AgentError("A system knowledge base needs at least two ready source knowledge bases.");
  }
  if (missing.length > 0) {
    emit(job.id, { kind: "info", message: `Skipped sources that are not ready: ${missing.map((s) => s.title).join(", ")}` });
  }

  await writeCatalog();
  await prepareStaging(stagingDir);
  const reporter = progressReporter(job.id, [
    { label: "wiki/", dir: stagingDir },
    { label: "", dir: KB_DIR },
  ]);
  const instructions = composeInstructions(kb.template ?? DEFAULT_TEMPLATE);

  emit(job.id, {
    kind: "phase",
    message: `The agent is reading ${sources.length} source knowledge bases and composing the system view (${templateName(kb.template)})`,
  });
  const result = await agent({
    prompt: composePrompt({ kb, kbRoot: KB_DIR, outDir: stagingDir, sources, matchedInterfaces: matchedInterfaces(sources) }),
    cwd: KB_DIR,
    writeDir: stagingDir,
    instructions,
    maxTurns: 300,
    signal,
    onEvent: reporter.onEvent,
  });
  const spend = noSpend();
  addSpend(spend, result);

  await repairMermaid({
    jobId: job.id,
    stagingDir,
    cwd: KB_DIR,
    readDirs: [],
    instructions,
    signal,
    onEvent: reporter.onEvent,
    spend,
    agent,
  });

  emit(job.id, { kind: "phase", message: "Publishing the knowledge base" });
  // Remember exactly which version of each source this synthesis is based on, to detect staleness later.
  const snapshot: KbSourceRef[] = sources.map((s) => ({
    id: s.id,
    title: s.title,
    kind: s.kind,
    generatedAt: s.generatedAt,
    commitSha: s.commitSha,
  }));
  const pageCount = await publish(kb, stagingDir, { sources: snapshot });
  emit(job.id, { kind: "info", message: `Pages in the knowledge base: ${pageCount}` });
  return { ...spend, summary: result.text.slice(0, 4000) };
}
