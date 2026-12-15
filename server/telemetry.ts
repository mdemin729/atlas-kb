import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { opendir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { Attributes, Counter, DiagLogger, Histogram, Meter, UpDownCounter } from "@opentelemetry/api";
import type { MeterProvider, MetricReader } from "@opentelemetry/sdk-metrics";
import type { TokenUsage } from "../shared/types.ts";
import { DB_PATH, INSTANCE_ID, KB_DIR, REPO_DIR, ROOT, STAGING_DIR } from "./config.ts";
import { activity, stats } from "./db.ts";

// What the installation is used for, as OpenTelemetry metrics: who comes, what they read and ask,
// what the jobs and the agent cost, how much disk the clones take. docs/telemetry.md has the list.
//
// It is off until an OTLP endpoint is named in the environment (the standard OTEL_* variables), and
// then it only sends: where the numbers are kept and shown is not this module's business. The rest
// of the server calls `record.*` whether telemetry is on or not; without it a call does nothing.
//
// Three rules keep it honest and cheap:
//  - An attribute is one of a few known words, or a knowledge base, a model or a backend. Never a
//    user, a path, a question or anything a repository or a visitor wrote: every new value is a
//    time series that is paid for, and a metrics store is no place for who did what.
//  - What is about single visitors (how many there were, how long each read which wiki) is kept
//    in the `activity` table and reaches the metrics only as totals.
//  - The SDK is loaded on first use, as ADK is, so that a server without telemetry does not pay for it.

interface Instruments {
  provider: MeterProvider;
  signIns: Counter;
  visits: Counter;
  usageTime: Counter;
  pageViews: Counter;
  kbsCreated: Counter;
  kbsDeleted: Counter;
  jobsFinished: Counter;
  jobDuration: Histogram;
  jobQueueTime: Histogram;
  gitDuration: Histogram;
  agentRuns: Counter;
  agentDuration: Histogram;
  agentTokens: Counter;
  agentCost: Counter;
  agentTurns: Counter;
  chatsCreated: Counter;
  questions: Counter;
  answerDuration: Histogram;
  answersActive: UpDownCounter;
  mcpCalls: Counter;
}

let on: Instruments | null = null;
let diskTimer: NodeJS.Timeout | null = null;

/** Whether metrics are being collected. The page is told, so that it does not report to a server that keeps nothing. */
export const telemetryOn = (): boolean => on !== null;

const version = (): string => {
  try {
    return (JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as { version?: string }).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
};

const positive = (value: string | undefined, fallback: number): number => {
  const number = Number(value?.trim() || NaN);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

/**
 * The OTEL_* variables are the server's own. An agent backend inherits the environment, and what it
 * reads is untrusted: the headers may hold the token of a telemetry service, and a harness that
 * finds an endpoint there may start reporting to it by itself. So they are taken out once read.
 */
function takeOutOfEnvironment(): void {
  for (const name of Object.keys(process.env)) if (name.startsWith("OTEL_")) delete process.env[name];
}

/** Says once in a while that the metrics cannot be delivered, not with every attempt. */
function quietLogger(): DiagLogger {
  let lastSaid = 0;
  const say = (message: string) => {
    if (Date.now() - lastSaid < 10 * 60_000) return;
    lastSaid = Date.now();
    console.warn(`Telemetry: ${String(message).split("\n")[0].slice(0, 300)}`);
  };
  const nothing = () => {};
  return { error: say, warn: nothing, info: nothing, debug: nothing, verbose: nothing };
}

/**
 * Starts collecting, if the environment names where to send (OTEL_EXPORTER_OTLP_ENDPOINT or
 * OTEL_EXPORTER_OTLP_METRICS_ENDPOINT, over http/protobuf). Returns whether it did. A test passes a
 * reader of its own and reads what was recorded from it.
 */
export async function startTelemetry(options: { reader?: MetricReader; diskMinutes?: number } = {}): Promise<boolean> {
  if (on) return true;
  const env = process.env;
  const endpoint = env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT || env.OTEL_EXPORTER_OTLP_ENDPOINT;
  const wanted = !!endpoint && env.OTEL_SDK_DISABLED !== "true" && env.OTEL_METRICS_EXPORTER !== "none";
  if (!options.reader && !wanted) {
    takeOutOfEnvironment();
    return false;
  }
  const protocol = env.OTEL_EXPORTER_OTLP_METRICS_PROTOCOL || env.OTEL_EXPORTER_OTLP_PROTOCOL;
  if (!options.reader && protocol && protocol !== "http/protobuf") {
    console.warn(`Telemetry: only http/protobuf is spoken; "${protocol}" is ignored. Point the endpoint at an OTLP/HTTP port (4318 by convention).`);
  }
  const [metrics, resources] = await Promise.all([import("@opentelemetry/sdk-metrics"), import("@opentelemetry/resources")]);

  let reader = options.reader;
  if (!reader) {
    const [{ OTLPMetricExporter }, { diag, DiagLogLevel }] = await Promise.all([import("@opentelemetry/exporter-metrics-otlp-proto"), import("@opentelemetry/api")]);
    diag.setLogger(quietLogger(), DiagLogLevel.ERROR);
    const interval = positive(env.OTEL_METRIC_EXPORT_INTERVAL, 60_000);
    reader = new metrics.PeriodicExportingMetricReader({
      // The exporter reads the endpoint, the headers, the compression and the timeout from the environment, here and now.
      exporter: new OTLPMetricExporter(),
      exportIntervalMillis: interval,
      exportTimeoutMillis: Math.min(positive(env.OTEL_METRIC_EXPORT_TIMEOUT, 30_000), interval),
    });
  }
  // The installation is the instance: the same id after a restart, so that a restart continues its series.
  // OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES add to this and win (an environment, a region).
  const resource = resources
    .defaultResource()
    .merge(resources.resourceFromAttributes({ "service.name": "atlas", "service.version": version(), "service.instance.id": INSTANCE_ID }))
    .merge(resources.resourceFromAttributes(resources.envDetector.detect().attributes ?? {}));
  takeOutOfEnvironment();

  const provider = new metrics.MeterProvider({ resource, readers: [reader] });
  const meter = provider.getMeter("atlas", version());
  const seconds = (name: string, description: string, buckets: number[]) =>
    meter.createHistogram(name, { description, unit: "s", advice: { explicitBucketBoundaries: buckets } });

  on = {
    provider,
    signIns: meter.createCounter("atlas.signin.attempts", { description: "Attempts to sign in, by outcome (success, failure, limited)" }),
    visits: meter.createCounter("atlas.visits", { description: "Visits: a visitor's first sign of life after half an hour without one" }),
    usageTime: meter.createCounter("atlas.usage.time", { description: "Time visitors spent with the page in front of them, by area and knowledge base", unit: "s" }),
    pageViews: meter.createCounter("atlas.wiki.page.views", { description: "Wiki pages opened, by knowledge base" }),
    kbsCreated: meter.createCounter("atlas.kb.created", { description: "Knowledge bases added, by kind and depth" }),
    kbsDeleted: meter.createCounter("atlas.kb.deleted", { description: "Knowledge bases deleted, by kind" }),
    jobsFinished: meter.createCounter("atlas.jobs.finished", { description: "Jobs that ended, by type and status" }),
    jobDuration: seconds("atlas.job.duration", "How long a job ran, from its start to its end", [30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 14400]),
    jobQueueTime: seconds("atlas.job.queue.time", "How long a job waited in the queue before it started", [1, 5, 30, 60, 300, 900, 3600]),
    gitDuration: seconds("atlas.git.sync.duration", "How long a clone or a fetch of a repository took", [1, 2, 5, 10, 30, 60, 120, 300, 900]),
    agentRuns: meter.createCounter("atlas.agent.runs", { description: "Agent runs, by what they were for, backend, model and outcome" }),
    agentDuration: seconds("atlas.agent.run.duration", "How long an agent run took", [5, 15, 30, 60, 120, 300, 600, 1800, 3600, 7200]),
    agentTokens: meter.createCounter("atlas.agent.tokens", { description: "Tokens of finished agent runs, by direction (input, output)", unit: "{token}" }),
    agentCost: meter.createCounter("atlas.agent.cost", { description: "API-equivalent cost of finished agent runs, where the backend reports one", unit: "USD" }),
    agentTurns: meter.createCounter("atlas.agent.turns", { description: "Turns of finished agent runs" }),
    chatsCreated: meter.createCounter("atlas.chats.created", { description: "Chats started in Ask, by kind of visitor" }),
    questions: meter.createCounter("atlas.chat.questions", { description: "Questions asked in Ask, by outcome (answered, failed, stopped, dropped)" }),
    answerDuration: seconds("atlas.chat.answer.duration", "How long an answer in Ask took", [5, 10, 20, 30, 60, 120, 300, 600]),
    answersActive: meter.createUpDownCounter("atlas.chat.answers.active", { description: "Answers being written right now" }),
    mcpCalls: meter.createCounter("atlas.mcp.tool.calls", { description: "Tool calls of other agents over MCP, by tool and outcome" }),
  };
  observeState(meter);

  activity.removeBefore(day(-ACTIVITY_DAYS));
  const minutes = options.diskMinutes ?? DISK_MINUTES;
  if (minutes > 0) {
    void measureDisk();
    diskTimer = setInterval(() => void measureDisk(), minutes * 60_000);
    diskTimer.unref();
  }
  if (!options.reader) console.log(`Telemetry: metrics go to ${hostOf(endpoint!)} (OTLP over HTTP)`);
  return true;
}

/** How often the sizes on disk are counted again, in minutes; 0 never counts them. */
const DISK_MINUTES = (() => {
  const minutes = Number(process.env.ATLAS_TELEMETRY_DISK_MINUTES?.trim() || NaN);
  return Number.isFinite(minutes) && minutes >= 0 ? minutes : 15;
})();

/** The host of an endpoint, for the log: a URL may carry a name and a password. */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "the configured endpoint";
  }
}

/** Sends what is still unsent and stops. Never waits longer than a few seconds: it runs while the server is going down. */
export async function stopTelemetry(): Promise<void> {
  const provider = on?.provider;
  on = null;
  if (diskTimer) clearInterval(diskTimer);
  diskTimer = null;
  lastSeen.clear();
  disk = null;
  if (!provider) return;
  await Promise.race([provider.shutdown().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000).unref())]);
}

// ------------------------------------------------------------------ events

type KbRef = { id: string; title: string };
const ofKb = (kb: KbRef): Attributes => ({ kb_id: kb.id, kb: kb.title });

/** What the server reports as it happens. Every function is safe to call with telemetry off. */
export const record = {
  signIn: (outcome: "success" | "failure" | "limited") => on?.signIns.add(1, { outcome }),
  kbCreated: (kind: string, depth: string) => on?.kbsCreated.add(1, { kind, depth }),
  kbDeleted: (kind: string) => on?.kbsDeleted.add(1, { kind }),
  jobStarted: (type: string, queuedSeconds: number) => on?.jobQueueTime.record(Math.max(0, queuedSeconds), { type }),
  /** `ranSeconds` is null for a job that never started (cancelled in the queue, or given up at a restart). */
  jobFinished(type: string, status: string, ranSeconds: number | null) {
    if (!on) return;
    on.jobsFinished.add(1, { type, status });
    if (ranSeconds !== null) on.jobDuration.record(Math.max(0, ranSeconds), { type, status });
    // A job is what changes the clones and the pages: their sizes are counted again now, not at the next round.
    if (diskTimer) void measureDisk();
  },
  gitSync: (operation: "clone" | "fetch", outcome: "ok" | "failed", seconds: number) => on?.gitDuration.record(seconds, { operation, outcome }),
  /**
   * One run of the agent. `use` says what it was for: a job's type, "ask", or "other". Tokens and
   * cost are those of a run that came to an end; a run that failed reports none, though it used some.
   */
  agentRun(run: {
    use: string;
    backend: string;
    model: string | null;
    outcome: "ok" | "failed" | "cancelled";
    seconds: number;
    tokens?: TokenUsage | null;
    costUsd?: number | null;
    turns?: number | null;
  }) {
    if (!on) return;
    const labels = { use: run.use, backend: run.backend, model: run.model || "default" };
    on.agentRuns.add(1, { ...labels, outcome: run.outcome });
    on.agentDuration.record(run.seconds, { ...labels, outcome: run.outcome });
    if (run.tokens) {
      on.agentTokens.add(run.tokens.input, { ...labels, direction: "input" });
      on.agentTokens.add(run.tokens.output, { ...labels, direction: "output" });
    }
    if (run.costUsd) on.agentCost.add(run.costUsd, labels);
    if (run.turns) on.agentTurns.add(run.turns, labels);
  },
  chatCreated: (visitor: VisitorKind) => on?.chatsCreated.add(1, { visitor }),
  answerStarted: () => on?.answersActive.add(1),
  answerEnded(outcome: "answered" | "failed" | "stopped" | "dropped", seconds: number) {
    if (!on) return;
    on.answersActive.add(-1);
    on.questions.add(1, { outcome });
    on.answerDuration.record(seconds, { outcome });
  },
  mcpCall: (tool: string, outcome: "ok" | "error") => on?.mcpCalls.add(1, { tool, outcome }),
};

// ---------------------------------------------------------------- visitors

export type VisitorKind = "user" | "guest" | "local";
/** The parts of the app a visitor can be in. */
export const AREAS = ["home", "wiki", "ask", "jobs", "settings"] as const;
export type Area = (typeof AREAS)[number];

/** How often the page says that it is still in front of someone, in seconds. */
export const BEAT_SECONDS = 30;
/** A visitor who was silent this long has left; what comes after is a new visit. */
const VISIT_GAP_MS = 30 * 60_000;
/** A visitor or a session counts as active this long after its last sign of life. */
const ACTIVE_MS = 5 * 60_000;
/** How many days of the `activity` table are kept. */
const ACTIVITY_DAYS = 400;
/** Visitors remembered at once; a guest names itself, so the list must have an end. */
const MAX_VISITORS = 10_000;

const lastSeen = new Map<string, { at: number; kind: VisitorKind }>();

const day = (offset = 0): string => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);

/** A guest is the browser it uses: the id the page made up for itself, kept only as a hash. */
export const guestVisitor = (browserId: string): string => `g:${createHash("sha256").update(browserId).digest("hex").slice(0, 16)}`;

/**
 * A sign of life from a page that is in front of someone. The time since the visitor's previous one
 * is theirs, spent where they are now, unless it is longer than two beats: then the page was hidden
 * or closed in between. Counting from the visitor, not from the tab, makes two open tabs one person.
 */
export function beat(visitor: { id: string; kind: VisitorKind }, where: { area: Area; kb: KbRef | null; view: boolean }): void {
  if (!on) return;
  const now = Date.now();
  const before = lastSeen.get(visitor.id);
  if (!before && lastSeen.size >= MAX_VISITORS) forgetSilent(now);
  if (!before && lastSeen.size >= MAX_VISITORS) return;
  lastSeen.set(visitor.id, { at: now, kind: visitor.kind });
  if (!before || now - before.at > VISIT_GAP_MS) on.visits.add(1, { visitor: visitor.kind });
  const elapsed = before && now - before.at <= 2 * BEAT_SECONDS * 1000 ? (now - before.at) / 1000 : 0;
  const kb = where.area === "wiki" ? where.kb : null;
  const views = kb && where.view ? 1 : 0;
  if (elapsed > 0) on.usageTime.add(elapsed, { area: where.area, ...(kb ? ofKb(kb) : {}) });
  if (views) on.pageViews.add(1, ofKb(kb!));
  activity.add(day(), visitor.id, kb?.id ?? "", elapsed, views);
}

function forgetSilent(now: number): void {
  for (const [id, seen] of lastSeen) if (now - seen.at > VISIT_GAP_MS) lastSeen.delete(id);
}

// ------------------------------------------------------------------- state

/** Gauges that are read when the metrics are sent: counts of the database, visitors, and the sizes last measured. */
function observeState(meter: Meter): void {
  const gauge = (name: string, description: string, unit: string | undefined, read: (observe: (value: number, attributes?: Attributes) => void) => void) =>
    meter.createObservableGauge(name, { description, unit }).addCallback((result) => {
      try {
        read((value, attributes) => result.observe(value, attributes));
      } catch {
        // A gauge that cannot be read is left out of this round; the others are still sent.
      }
    });

  gauge("atlas.accounts", "Accounts, by role and whether they may sign in", undefined, (observe) => {
    for (const row of stats.accounts()) observe(row.n, { role: row.role, state: row.state });
  });
  gauge("atlas.sessions", "Browsers that are signed in: all of them (open), and those that asked for something in the last five minutes (active)", undefined, (observe) => {
    const sessions = stats.sessions(new Date(Date.now() - ACTIVE_MS).toISOString());
    observe(sessions.open, { state: "open" });
    observe(sessions.active, { state: "active" });
  });
  gauge("atlas.visitors.active", "Visitors with the page in front of them in the last five minutes, by kind", undefined, (observe) => {
    const now = Date.now();
    forgetSilent(now);
    const active: Record<VisitorKind, number> = { user: 0, guest: 0, local: 0 };
    for (const seen of lastSeen.values()) if (now - seen.at <= ACTIVE_MS) active[seen.kind]++;
    for (const kind of Object.keys(active) as VisitorKind[]) observe(active[kind], { visitor: kind });
  });
  gauge("atlas.visitors.unique", "Different visitors seen today (1d), in the last 7 and in the last 30 days, by UTC date", undefined, (observe) => {
    observe(activity.visitorsSince(day()), { window: "1d" });
    observe(activity.visitorsSince(day(-6)), { window: "7d" });
    observe(activity.visitorsSince(day(-29)), { window: "30d" });
  });
  gauge("atlas.kbs", "Knowledge bases, by kind and status", undefined, (observe) => {
    for (const row of stats.kbs()) observe(row.n, { kind: row.kind, status: row.status });
  });
  gauge("atlas.kb.pages", "Pages of a knowledge base", undefined, (observe) => {
    for (const kb of stats.kbPages()) observe(kb.pages, { ...ofKb(kb), kind: kb.kind });
  });
  gauge("atlas.jobs.active", "Jobs waiting in the queue or running, by type", undefined, (observe) => {
    for (const row of stats.jobs()) observe(row.n, { type: row.type, status: row.status });
  });
  gauge("atlas.kb.disk.usage", "Bytes on disk of a knowledge base: the clone of its repository, and its pages", "By", (observe) => {
    if (!disk) return;
    const titles = new Map(stats.kbPages().map((kb) => [kb.id, kb.title]));
    for (const [part, sizes] of [["clone", disk.clones], ["wiki", disk.wikis]] as const) {
      for (const [id, bytes] of sizes) if (titles.has(id)) observe(bytes, { kb_id: id, kb: titles.get(id)!, part });
    }
  });
  gauge("atlas.disk.usage", "Bytes on disk of the data directory, by part (clones, wikis, staging, database)", "By", (observe) => {
    if (!disk) return;
    const sum = (sizes: Map<string, number>) => [...sizes.values()].reduce((total, bytes) => total + bytes, 0);
    observe(sum(disk.clones), { part: "clones" });
    observe(sum(disk.wikis), { part: "wikis" });
    observe(disk.staging, { part: "staging" });
    observe(disk.database, { part: "database" });
  });
}

// -------------------------------------------------------------------- disk

interface DiskUsage {
  /** Bytes per folder of data/repos and data/kbs, by the name of the folder (a knowledge base id). */
  clones: Map<string, number>;
  wikis: Map<string, number>;
  staging: number;
  database: number;
}

let disk: DiskUsage | null = null;
let measuring: Promise<void> | null = null;
let measureAgain = false;

/** The size of the files under a folder. Links are not followed, and what cannot be read counts as nothing. */
async function folderSize(dir: string): Promise<number> {
  let total = 0;
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    try {
      for await (const entry of await opendir(current)) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) pending.push(full);
        else if (entry.isFile()) total += (await stat(full).catch(() => null))?.size ?? 0;
      }
    } catch {
      // The folder went away while it was read (a job replaced a clone, a knowledge base was deleted).
    }
  }
  return total;
}

async function sizesIn(dir: string): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    sizes.set(entry.name, entry.isDirectory() ? await folderSize(path.join(dir, entry.name)) : ((await stat(path.join(dir, entry.name)).catch(() => null))?.size ?? 0));
  }
  return sizes;
}

/**
 * Counts the bytes under the data directory. It walks every file of every clone, so it runs in the
 * background, one walk at a time: asked for while one is under way, it runs once more after it.
 */
export function measureDisk(): Promise<void> {
  if (measuring) {
    measureAgain = true;
    return measuring;
  }
  measuring = (async () => {
    do {
      measureAgain = false;
      const fileSize = async (file: string) => (await stat(file).catch(() => null))?.size ?? 0;
      const measured: DiskUsage = {
        clones: await sizesIn(REPO_DIR),
        wikis: await sizesIn(KB_DIR),
        staging: await folderSize(STAGING_DIR),
        database: (await Promise.all([DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`].map(fileSize))).reduce((total, bytes) => total + bytes, 0),
      };
      if (on) disk = measured;
    } while (measureAgain && on);
  })().finally(() => {
    measuring = null;
  });
  return measuring;
}
