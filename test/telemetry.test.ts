import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, mock, test } from "node:test";
import { MetricReader } from "@opentelemetry/sdk-metrics";
import { runAgent, type AgentResult, type AgentRun } from "../server/agent.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { hashPassword, SESSION_COOKIE, startSession } from "../server/auth.ts";
import { REPO_DIR } from "../server/config.ts";
import { db, kbs, saveSettings, users } from "../server/db.ts";
import { app } from "../server/index.ts";
import { BEAT_SECONDS, measureDisk, record, startTelemetry, stopTelemetry, telemetryOn } from "../server/telemetry.ts";

// What the metrics say after things happened, read from a reader in place of an exporter; and that
// nothing is counted, kept or sent until telemetry is switched on. No collector and no model is needed.

class Reader extends MetricReader {
  protected async onShutdown(): Promise<void> {}
  protected async onForceFlush(): Promise<void> {}
}

let reader = new Reader();

/** The current points of a metric: its attributes and its value (a histogram's value is its count and sum). */
async function points(name: string): Promise<{ attributes: Record<string, unknown>; value: any }[]> {
  const { resourceMetrics } = await reader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap((scope) => scope.metrics)
    .filter((metric) => metric.descriptor.name === name)
    .flatMap((metric) => metric.dataPoints as { attributes: Record<string, unknown>; value: unknown }[]);
}

/** The value of the one point of a metric that has these attributes; undefined when there is none. */
async function value(name: string, attributes: Record<string, unknown> = {}): Promise<any> {
  const found = (await points(name)).filter((point) => Object.entries(attributes).every(([key, wanted]) => point.attributes[key] === wanted));
  assert.ok(found.length <= 1, `${name} ${JSON.stringify(attributes)} names ${found.length} points`);
  return found[0]?.value;
}

const send = (method: string, url: string, body?: unknown, cookie?: string) =>
  app.request(url, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const activityRows = () =>
  (db.prepare("SELECT visitor, kb_id, seconds, views FROM activity ORDER BY visitor, kb_id").all() as { visitor: string; kb_id: string; seconds: number; views: number }[]).map((row) => ({ ...row }));

after(() => stopTelemetry());

test("without telemetry nothing is counted, and the page is told to stay silent", async () => {
  assert.equal(telemetryOn(), false);
  record.signIn("success");
  record.jobFinished("generate", "succeeded", 12);
  const answer = await send("POST", "/api/activity", { visitor: "a-browser-id", area: "home" });
  assert.deepEqual(await answer.json(), { beat: 0 });
  assert.deepEqual(activityRows(), []);
});

test("starting takes the OTEL_ settings out of the environment an agent would inherit", async () => {
  process.env.OTEL_EXPORTER_OTLP_HEADERS = "Authorization=Basic c2VjcmV0";
  process.env.OTEL_RESOURCE_ATTRIBUTES = "deployment.environment.name=test";
  assert.equal(await startTelemetry({ reader, diskMinutes: 0 }), true);
  assert.equal(telemetryOn(), true);
  assert.deepEqual(Object.keys(process.env).filter((name) => name.startsWith("OTEL_")), []);
  const { resourceMetrics } = await reader.collect();
  assert.equal(resourceMetrics.resource.attributes["service.name"], "atlas");
  assert.equal(resourceMetrics.resource.attributes["deployment.environment.name"], "test", "what the environment says of the installation is kept");
});

test("the time a visitor spends is counted per knowledge base, and a visitor is never a label", async () => {
  kbs.create({ id: "billing", kind: "repo", title: "Billing", repoUrl: "https://example.com/acme/billing" });
  // The clock only goes forward from where it is: a gauge keeps the latest of what it was told, by its time.
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  try {
    // Without accounts whoever reaches the server is its one user.
    const beatOf = (body: object) => send("POST", "/api/activity", body);
    assert.deepEqual(await (await beatOf({ area: "wiki", kb: "billing", view: true })).json(), { beat: BEAT_SECONDS });
    mock.timers.tick(30_000);
    await beatOf({ area: "wiki", kb: "billing" });
    mock.timers.tick(20_000);
    // A knowledge base that does not exist is nothing to count under: what a page sends is not a label.
    await beatOf({ area: "wiki", kb: "made-up-by-the-page", view: true });
    // The tab was hidden for ten minutes: that time is nobody's.
    mock.timers.tick(600_000);
    await beatOf({ area: "ask" });
    mock.timers.tick(10_000);
    await beatOf({ area: "ask" });

    assert.equal(await value("atlas.visits", { visitor: "local" }), 1, "ten silent minutes do not end a visit");
    assert.equal(await value("atlas.usage.time", { area: "wiki", kb: "Billing", kb_id: "billing" }), 30);
    assert.equal(await value("atlas.usage.time", { area: "ask" }), 10);
    assert.equal(await value("atlas.wiki.page.views", { kb_id: "billing" }), 1);
    const labels = (await points("atlas.usage.time")).flatMap((point) => Object.values(point.attributes));
    assert.ok(!labels.includes("made-up-by-the-page"));
    assert.deepEqual(activityRows(), [
      { visitor: "local", kb_id: "", seconds: 30, views: 0 },
      { visitor: "local", kb_id: "billing", seconds: 30, views: 1 },
    ]);
    assert.equal(await value("atlas.visitors.active", { visitor: "local" }), 1);
    assert.equal(await value("atlas.visitors.unique", { window: "1d" }), 1);

    // After half an hour of silence the same visitor comes for a second visit.
    mock.timers.tick(31 * 60_000);
    await beatOf({ area: "home" });
    assert.equal(await value("atlas.visits", { visitor: "local" }), 2);
    assert.equal(await value("atlas.visitors.active", { visitor: "local" }), 1);
  } finally {
    mock.timers.reset();
    // The clock went back, and a gauge would keep what it was told in that future: the tests after this one count anew.
    await stopTelemetry();
    reader = new Reader();
    await startTelemetry({ reader, diskMinutes: 0 });
  }
});

test("accounts and guests are told apart, and a guest is the browser it names", async () => {
  const user = users.create({ username: "reader", role: "member", passwordHash: await hashPassword("a-password-of-the-test"), mustChangePassword: false });
  saveSettings({ guestAccess: "read" });
  const cookie = `${SESSION_COOKIE}=${startSession(user.id)}`;
  await send("POST", "/api/activity", { area: "home" }, cookie);
  await send("POST", "/api/activity", { area: "home", visitor: "browser-one" });
  await send("POST", "/api/activity", { area: "home", visitor: "browser-one" });
  await send("POST", "/api/activity", { area: "home", visitor: "browser-two" });
  // A guest that names no browser cannot be told from another, and is not counted.
  await send("POST", "/api/activity", { area: "home" });

  assert.equal(await value("atlas.visits", { visitor: "user" }), 1);
  assert.equal(await value("atlas.visits", { visitor: "guest" }), 2);
  const visitors = activityRows().map((row) => row.visitor);
  assert.ok(visitors.includes(`u:${user.id}`));
  assert.ok(!visitors.some((visitor) => visitor.includes("browser-")), "only a hash of what a browser calls itself is kept");
  assert.equal(await value("atlas.sessions", { state: "open" }), 1);
  assert.equal(await value("atlas.accounts", { role: "member", state: "enabled" }), 1);

  assert.equal((await send("POST", "/api/auth/login", { username: "reader", password: "a-password-of-the-test" })).status, 200);
  assert.equal((await send("POST", "/api/auth/login", { username: "reader", password: "not-the-password" })).status, 401);
  assert.equal(await value("atlas.signin.attempts", { outcome: "success" }), 1);
  assert.equal(await value("atlas.signin.attempts", { outcome: "failure" }), 1);
});

test("an agent run is counted with what it was for, its model and what it used", async () => {
  const run = (use: string, script: (run: AgentRun) => AgentResult) => {
    const scripted = mock.method(claudeBackend, "run", async (given: AgentRun) => script(given));
    return runAgent({ prompt: "", cwd: ".", instructions: "", backend: "claude", signal: new AbortController().signal, onEvent() {} }, use).finally(() => scripted.mock.restore());
  };
  const result = { sessionId: null, text: "", effort: null, costUsd: 0.5, tokens: { input: 1000, output: 200 }, numTurns: 3, durationMs: 1 };
  await run("generate", (given) => {
    given.onEvent({ type: "init", sessionId: "s", model: "the-model", effort: null });
    return result;
  });
  await assert.rejects(
    run("generate", () => {
      throw new Error("The provider failed.");
    }),
  );

  const labels = { use: "generate", backend: "claude", model: "the-model" };
  assert.equal(await value("atlas.agent.tokens", { ...labels, direction: "input" }), 1000);
  assert.equal(await value("atlas.agent.tokens", { ...labels, direction: "output" }), 200);
  assert.equal(await value("atlas.agent.cost", labels), 0.5);
  assert.equal(await value("atlas.agent.turns", labels), 3);
  assert.equal(await value("atlas.agent.runs", { ...labels, outcome: "ok" }), 1);
  assert.equal(await value("atlas.agent.runs", { use: "generate", model: "default", outcome: "failed" }), 1, "a run that never started has no model to name");
});

test("jobs, questions and tool calls are counted by a few known words", async () => {
  record.jobStarted("generate", 4);
  record.jobFinished("generate", "succeeded", 240);
  record.jobFinished("update", "cancelled", null);
  record.gitSync("clone", "ok", 12);
  record.answerStarted();
  assert.equal(await value("atlas.chat.answers.active"), 1);
  record.answerEnded("answered", 20);
  record.mcpCall("search", "ok");

  assert.equal(await value("atlas.jobs.finished", { type: "generate", status: "succeeded" }), 1);
  assert.equal(await value("atlas.jobs.finished", { type: "update", status: "cancelled" }), 1);
  assert.equal((await value("atlas.job.duration", { type: "generate" })).sum, 240);
  assert.equal(await value("atlas.job.duration", { type: "update" }), undefined, "a job that never ran has no duration");
  assert.equal((await value("atlas.git.sync.duration", { operation: "clone", outcome: "ok" })).count, 1);
  assert.equal(await value("atlas.chat.answers.active"), 0);
  assert.equal(await value("atlas.chat.questions", { outcome: "answered" }), 1);
  assert.equal(await value("atlas.mcp.tool.calls", { tool: "search", outcome: "ok" }), 1);
  assert.equal(await value("atlas.kbs", { kind: "repo", status: "empty" }), 1);
});

test("the size of a clone is counted for the knowledge base it belongs to", async () => {
  mkdirSync(path.join(REPO_DIR, "billing", "src"), { recursive: true });
  writeFileSync(path.join(REPO_DIR, "billing", "src", "a.txt"), "x".repeat(1000));
  writeFileSync(path.join(REPO_DIR, "billing", "b.txt"), "x".repeat(24));
  // A folder no knowledge base owns is part of the total, and has no series of its own.
  mkdirSync(path.join(REPO_DIR, "left-behind"), { recursive: true });
  writeFileSync(path.join(REPO_DIR, "left-behind", "c.txt"), "x".repeat(500));
  await measureDisk();
  assert.equal(await value("atlas.kb.disk.usage", { kb_id: "billing", part: "clone" }), 1024);
  assert.equal(await value("atlas.kb.disk.usage", { kb_id: "left-behind" }), undefined);
  assert.equal(await value("atlas.disk.usage", { part: "clones" }), 1524);
  assert.ok((await value("atlas.disk.usage", { part: "database" })) > 0);
});

test("the metrics are sent as OTLP to the endpoint of the environment, with its headers", async () => {
  await stopTelemetry();
  reader = new Reader();
  const requests: { url: string; authorization: string | undefined; type: string | undefined; bytes: number }[] = [];
  const collector = createServer((request, response) => {
    let bytes = 0;
    request.on("data", (chunk: Buffer) => (bytes += chunk.length));
    request.on("end", () => {
      requests.push({ url: request.url ?? "", authorization: request.headers.authorization, type: request.headers["content-type"], bytes });
      response.writeHead(200, { "Content-Type": "application/x-protobuf" }).end();
    });
  });
  await new Promise<void>((resolve) => collector.listen(0, "127.0.0.1", resolve));
  const log = mock.method(console, "log", () => {});
  try {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = `http://127.0.0.1:${(collector.address() as AddressInfo).port}`;
    process.env.OTEL_EXPORTER_OTLP_HEADERS = "Authorization=Basic c2VjcmV0";
    assert.equal(await startTelemetry({ diskMinutes: 0 }), true);
    assert.deepEqual(Object.keys(process.env).filter((name) => name.startsWith("OTEL_")), []);
    record.signIn("success");
    // Stopping sends what was not sent yet.
    await stopTelemetry();
    assert.ok(requests.length >= 1);
    assert.equal(requests[0].url, "/v1/metrics");
    assert.equal(requests[0].authorization, "Basic c2VjcmV0", "the header was read before it was taken out of the environment");
    assert.equal(requests[0].type, "application/x-protobuf");
    assert.ok(requests[0].bytes > 0);
    assert.ok(!log.mock.calls.some((call) => String(call.arguments[0]).includes("c2VjcmV0")), "the log names the host, never a header");
  } finally {
    log.mock.restore();
    await new Promise((resolve) => collector.close(resolve));
  }
});

test("without an endpoint telemetry does not start", async () => {
  assert.equal(await startTelemetry(), false);
  assert.equal(telemetryOn(), false);
});
