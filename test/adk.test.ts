import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { BaseLlm, type BaseLlmConnection, type LlmRequest, type LlmResponse } from "@google/adk";
import { REMOVED, WRITTEN } from "../server/agents/adk-context.ts";
import { createAdkBackend, thinkingConfig, thinkingLevels } from "../server/agents/adk.ts";
import type { AgentEvent, AgentRun } from "../server/agents/types.ts";
import { db } from "../server/db.ts";
import { CANARY, makeFixture, SECRET } from "./fixture.ts";

// The Google ADK backend without a model provider: the model is a script that plays back tool
// calls and text, so the loop, the tools it is given and the lock-down are tested for free.

type Part = NonNullable<NonNullable<LlmResponse["content"]>["parts"]>[number];
type Step = Part[] | ((request: LlmRequest) => Part[] | Promise<Part[]>);

class Scripted extends BaseLlm {
  static override readonly supportedModels: Array<string | RegExp> = [];
  steps: Step[];
  requests: LlmRequest[] = [];
  constructor(steps: Step[]) {
    super({ model: "scripted" });
    this.steps = [...steps];
  }
  async *generateContentAsync(request: LlmRequest, stream?: boolean): AsyncGenerator<LlmResponse, void> {
    this.requests.push(request);
    const step = this.steps.shift();
    if (!step) throw new Error("the script has no more steps");
    const parts = typeof step === "function" ? await step(request) : step;
    if (stream) {
      // Text arrives in two pieces and then whole, the way a streamed response does.
      for (const part of parts) {
        if (!part.text || part.thought) continue;
        const cut = Math.ceil(part.text.length / 2);
        yield { content: { role: "model", parts: [{ text: part.text.slice(0, cut) }] }, partial: true };
        yield { content: { role: "model", parts: [{ text: part.text.slice(cut) }] }, partial: true };
      }
    }
    yield { content: { role: "model", parts }, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 1, totalTokenCount: 15 } };
  }
  async connect(): Promise<BaseLlmConnection> {
    throw new Error("live connections are not part of these tests");
  }
}

const call = (name: string, args: Record<string, unknown>): Part => ({ functionCall: { name, args } });
/** What the tools answered, as the model sees it in the request that follows. */
const toolResults = (request: LlmRequest) =>
  request.contents.flatMap((content) =>
    (content.parts ?? []).flatMap((part) => (part.functionResponse ? [`${part.functionResponse.name}: ${JSON.stringify(part.functionResponse.response)}`] : [])),
  );
const toolNames = (request: LlmRequest) => Object.keys(request.toolsDict ?? {}).sort();
const said = (request: LlmRequest) => JSON.stringify(request.contents);

const fx = makeFixture();
after(() => fx.cleanup());

let model = new Scripted([]);
const backend = createAdkBackend({ llm: () => model });
const events: AgentEvent[] = [];
const signal = () => new AbortController().signal;
const base = { cwd: fx.repo, model: "scripted", onEvent: (event: AgentEvent) => void events.push(event) } satisfies Partial<AgentRun>;
const chat = { ...base, instructions: "Answer briefly.", plainSystemPrompt: true, persistSession: true, streamText: true, maxTurns: 20 };

test("a writing run gets five tools, and what it must not do is refused", async () => {
  events.length = 0;
  model = new Scripted([
    [{ text: "thinking about it", thought: true }, call("read", { path: "README.md" }), call("glob", { pattern: "src/**/*.js" }), call("grep", { pattern: "TODO" })],
    [
      call("write", { path: path.join(fx.out, "summary.md"), content: "The service exposes /health and /orders.\n" }),
      call("read", { path: fx.secretFile }),
      call("read", { path: "linked/secret.txt" }),
      call("write", { path: "hack.md", content: "test" }),
      call("write", { path: path.join(fx.out, "hack.txt"), content: "test" }),
      call("bash", { command: "echo hi" }),
    ],
    [{ text: "Wrote summary.md; the other calls were refused." }],
  ]);
  const result = await backend.run({ ...base, prompt: "Document the repository.", writeDir: fx.out, instructions: "HOST-INSTRUCTIONS", maxTurns: 40, signal: signal() });

  assert.deepEqual([result.text, result.numTurns, result.costUsd, result.sessionId], ["Wrote summary.md; the other calls were refused.", 3, null, null]);
  assert.deepEqual(result.tokens, { input: 30, output: 15 }, "the usage of every model call is added up once, reasoning included");
  assert.equal(readFileSync(path.join(fx.out, "summary.md"), "utf8"), "The service exposes /health and /orders.\n");
  assert.ok(!existsSync(path.join(fx.repo, "hack.md")) && !existsSync(path.join(fx.out, "hack.txt")));

  assert.deepEqual(toolNames(model.requests[0]), ["edit", "glob", "grep", "read", "write"], "no shell, no network, nothing else");
  const system = JSON.stringify(model.requests[0].config?.systemInstruction ?? "");
  assert.ok(system.includes("HOST-INSTRUCTIONS") && system.includes("software engineering agent"), "the run's instructions and the working rules reach the model");
  assert.ok(system.includes(JSON.stringify(fx.repo).slice(1, -1)), "and so do the paths of the session");
  assert.ok(!system.includes(CANARY) && !said(model.requests[0]).includes(CANARY), "instruction files of the repository are not loaded");

  const first = toolResults(model.requests[1]).join("\n");
  assert.match(first, /read: .*1\\t# Demo service/);
  assert.match(first, /glob: .*src\/app\.js/);
  assert.match(first, /grep: .*README\.md:3/);
  const second = toolResults(model.requests[2]).slice(3);
  assert.match(second[0], /^write: .*Wrote/);
  assert.match(second[1], /^read: .*Error: Not permitted/, "a file outside the roots");
  assert.match(second[2], /^read: .*Error: Not permitted/, "a file behind a link out of the repository");
  assert.match(second[3], /^write: .*Error: Not permitted/, "a write into the repository");
  assert.match(second[4], /^write: .*Error: Not permitted/, "a write of a file that is not Markdown");
  assert.equal(second.length, 6, "a call to a tool that does not exist gets an answer instead of ending the run");
  assert.ok(!said(model.requests[2]).includes(SECRET), "the secret never reached the model");

  const rel = (file: string | null) => (file ? path.relative(fx.base, file).split(path.sep).join("/") : "-");
  assert.deepEqual(
    events.map((event) => (event.type === "tool" ? `${event.tool} ${rel(event.path)} ${event.pattern ?? "-"}` : event.type)),
    ["init", "Read repo/README.md -", "Glob - src/**/*.js", "Grep - TODO", "Write out/summary.md -", "Read secret/secret.txt -", "Read repo/linked/secret.txt -", "Write repo/hack.md -", "Write out/hack.txt -", "text"],
    "tools are reported under the common names, refused calls included",
  );
});

test("a read-only run is not offered the tools that write, and streams its text", async () => {
  events.length = 0;
  model = new Scripted([[call("read", { path: "README.md" })], [{ text: "It is a tiny HTTP service." }]]);
  const result = await backend.run({ ...chat, prompt: "What is this?", signal: signal() });
  assert.ok(result.sessionId && result.text === "It is a tiny HTTP service.");
  assert.deepEqual(toolNames(model.requests[0]), ["glob", "grep", "read"]);
  assert.ok(!JSON.stringify(model.requests[0].config?.systemInstruction).includes("software engineering agent"), "a plain run has only its own instructions");
  assert.deepEqual(events.map((event) => event.type), ["init", "tool", "text-start", "text-delta", "text-delta", "text"]);
  assert.equal(events.flatMap((event) => (event.type === "text-delta" ? [event.text] : [])).join(""), "It is a tiny HTTP service.");
  await backend.disposeSession?.(result.sessionId);
});

test("a session is resumed with its history, and gone once it is disposed", async () => {
  model = new Scripted([[{ text: "one" }], [{ text: "two" }], [{ text: "three" }], [{ text: "four" }]]);
  const first = await backend.run({ ...chat, prompt: "FIRST-QUESTION", signal: signal() });
  const second = await backend.run({ ...chat, resume: first.sessionId, prompt: "SECOND-QUESTION", signal: signal() });
  assert.equal(second.sessionId, first.sessionId);
  assert.ok(said(model.requests[1]).includes("FIRST-QUESTION") && said(model.requests[1]).includes("one"), "the resumed session carries the earlier turn");

  const unknown = await backend.run({ ...chat, resume: "no-such-session", persistSession: false, prompt: "THIRD-QUESTION", signal: signal() });
  assert.ok(unknown.text === "three" && unknown.sessionId === null && !said(model.requests[2]).includes("FIRST-QUESTION"), "an unknown session id starts a new session");

  await backend.disposeSession?.(first.sessionId!);
  const afterDispose = await backend.run({ ...chat, resume: first.sessionId, prompt: "FOURTH-QUESTION", signal: signal() });
  assert.ok(afterDispose.sessionId !== first.sessionId && !said(model.requests[3]).includes("FIRST-QUESTION"), "a disposed session is gone");
  await backend.disposeSession?.("no-such-session"); // must not throw
  await backend.disposeSession?.(afterDispose.sessionId!);
});

const storedSessions = () => (db.prepare("SELECT id FROM adk_sessions ORDER BY id").all() as { id: string }[]).map((row) => row.id);
const storedEvents = (sessionId: string) => (db.prepare("SELECT count(*) AS n FROM adk_events WHERE session_id = ?").get(sessionId) as { n: number }).n;

test("a new persisted session whose first run fails is not kept", async () => {
  const before = storedSessions();
  model = new Scripted([() => { throw new Error("boom"); }]);
  await assert.rejects(backend.run({ ...chat, prompt: "fails", signal: signal() }), /boom/);
  assert.deepEqual(storedSessions(), before, "the caller never learns its id, so it is deleted");

  model = new Scripted([[{ text: "kept" }]]);
  const kept = await backend.run({ ...chat, prompt: "works", signal: signal() });
  assert.ok(kept.sessionId && storedSessions().includes(kept.sessionId), "a successful persisted session stays");
  await backend.disposeSession?.(kept.sessionId);
  assert.deepEqual(storedSessions(), before);
});

test("a chat outlives the server, and a run that nobody continues leaves nothing behind", async () => {
  const before = storedSessions();
  model = new Scripted([[{ text: "let me look", thought: true }, call("read", { path: "README.md" })], [{ text: "It is a tiny HTTP service." }]]);
  const first = await backend.run({ ...chat, prompt: "FIRST-QUESTION", signal: signal() });
  assert.equal(storedEvents(first.sessionId!), 4, "the question, the call, its result and the answer; no pieces of the streamed text");

  // Another backend object shares nothing with the first but the database, as a server after a restart.
  const restarted = createAdkBackend({ llm: () => model });
  model = new Scripted([[{ text: "As I said." }]]);
  const second = await restarted.run({ ...chat, resume: first.sessionId, prompt: "SECOND-QUESTION", signal: signal() });
  assert.equal(second.sessionId, first.sessionId);
  const request = model.requests[0];
  assert.deepEqual(request.contents.map((content) => content.role), ["user", "model", "user", "model", "user"], "the whole conversation, in order");
  const parts = request.contents.flatMap((content) => content.parts ?? []);
  assert.deepEqual(parts.find((part) => part.functionCall)?.functionCall?.args, { path: "README.md" }, "with the call the model made");
  assert.match(toolResults(request)[0], /read: .*1\\t# Demo service/, "what the tool answered");
  for (const kept of ["FIRST-QUESTION", "It is a tiny HTTP service.", "SECOND-QUESTION"]) assert.ok(said(request).includes(kept), kept);
  assert.equal(storedEvents(first.sessionId!), 6);

  // A job, and anything else that is not continued, has its session in memory only.
  model = new Scripted([[call("read", { path: "README.md" })], [{ text: "done" }]]);
  const job = await restarted.run({ ...base, instructions: "Read.", prompt: "a job", maxTurns: 5, signal: signal() });
  assert.equal(job.sessionId, null);
  assert.deepEqual(storedSessions(), [...before, first.sessionId].sort(), "nothing was stored for it");

  // A chat can be deleted by a server that has not run the backend yet.
  await createAdkBackend().disposeSession?.(first.sessionId!);
  assert.deepEqual([storedSessions(), storedEvents(first.sessionId!)], [before, 0]);
  model = new Scripted([[{ text: "fresh" }]]);
  const again = await backend.run({ ...chat, resume: first.sessionId, prompt: "THIRD-QUESTION", signal: signal() });
  assert.ok(again.sessionId !== first.sessionId && !said(model.requests[0]).includes("FIRST-QUESTION"), "and then it is gone for every server");
  await backend.disposeSession?.(again.sessionId!);
});

test("the turn limit, a cancellation and a provider error end the run with a message a user can act on", async () => {
  const oneOff = { ...chat, persistSession: false };

  model = new Scripted(Array.from({ length: 10 }, () => [call("read", { path: "README.md" })]));
  await assert.rejects(backend.run({ ...oneOff, maxTurns: 3, prompt: "loop", signal: signal() }), /ran out of turns/);
  assert.equal(model.requests.length, 3, "the turn limit stops the loop");

  const controller = new AbortController();
  model = new Scripted([[call("read", { path: "README.md" })], () => (controller.abort(), [call("read", { path: "README.md" })]), [{ text: "never" }]]);
  await assert.rejects(backend.run({ ...oneOff, prompt: "cancel me", signal: controller.signal }), /Cancelled by user/);
  assert.ok(model.steps.length >= 1, "nothing runs after the cancellation");

  const already = new AbortController();
  already.abort();
  model = new Scripted([[{ text: "never" }]]);
  await assert.rejects(backend.run({ ...oneOff, prompt: "cancelled before it began", signal: already.signal }), /Cancelled by user/);
  assert.equal(model.requests.length, 0, "a run that is cancelled before it starts calls no model");

  model = new Scripted([() => { throw new Error("PERMISSION_DENIED: caller does not have permission (403)"); }]);
  await assert.rejects(backend.run({ ...oneOff, prompt: "x", signal: signal() }), /PERMISSION_DENIED.*run the agent check/);
});

test("a call that fails in a way that may pass is tried again, a bounded number of times", async () => {
  const busy = () => Object.assign(new Error('{"error":{"code":429,"message":"Resource exhausted, try again later."}}'), { status: 429 });
  const patient = createAdkBackend({ llm: () => model, retryDelaysMs: [1, 1] });
  const seen: AgentEvent[] = [];
  const oneOff = { ...chat, persistSession: false, onEvent: (event: AgentEvent) => void seen.push(event) };

  model = new Scripted([() => { throw busy(); }, () => { throw busy(); }, [{ text: "third time lucky" }]]);
  const result = await patient.run({ ...oneOff, prompt: "x", signal: signal() });
  assert.equal(result.text, "third time lucky");
  assert.equal(result.numTurns, 1, "the attempts are one turn of the loop");
  assert.deepEqual(
    seen.flatMap((event) => (event.type === "retry" ? [[event.attempt, event.attempts, event.reason]] : [])),
    [[2, 3, "Resource exhausted, try again later."], [3, 3, "Resource exhausted, try again later."]],
    "each wait is announced, with the provider's own words",
  );

  model = new Scripted(Array.from({ length: 5 }, () => () => { throw busy(); }));
  await assert.rejects(patient.run({ ...oneOff, prompt: "x", signal: signal() }), /Resource exhausted/);
  assert.equal(model.requests.length, 3, "after the last attempt the run fails with the provider's error");

  model = new Scripted([() => { throw Object.assign(new Error("PERMISSION_DENIED"), { status: 403 }); }, [{ text: "never" }]]);
  await assert.rejects(patient.run({ ...oneOff, prompt: "x", signal: signal() }), /PERMISSION_DENIED/);
  assert.equal(model.requests.length, 1, "an error about the request itself is not retried");

  // A call that has delivered part of its response is not repeated: the loop has already seen that part.
  class Broken extends Scripted {
    override async *generateContentAsync(request: LlmRequest): AsyncGenerator<LlmResponse, void> {
      this.requests.push(request);
      yield { content: { role: "model", parts: [{ text: "half an ans" }] }, partial: true };
      throw Object.assign(new Error("the stream broke"), { status: 503 });
    }
  }
  model = new Broken([]);
  await assert.rejects(patient.run({ ...oneOff, prompt: "x", signal: signal() }), /the stream broke/);
  assert.equal(model.requests.length, 1);

  // Cancelling during a wait ends the run at once.
  const slow = createAdkBackend({ llm: () => model, retryDelaysMs: [60_000] });
  const controller = new AbortController();
  model = new Scripted([() => { throw busy(); }, [{ text: "never" }]]);
  const started = Date.now();
  const waiting = slow.run({ ...oneOff, prompt: "x", signal: controller.signal, onEvent: (event) => void (event.type === "retry" && controller.abort()) });
  await assert.rejects(waiting, /Cancelled by user/);
  assert.ok(Date.now() - started < 5000 && model.requests.length === 1, "the wait does not outlive the cancellation");
});

test("a conversation that outgrows its budget loses the content of its oldest tool calls, and nothing else", async () => {
  // One read of this file is about 2,900 tokens by the estimate, so a budget of 8,000 holds two and a page.
  writeFileSync(path.join(fx.repo, "big.txt"), Array.from({ length: 200 }, (_, i) => `line ${i + 1} ${"x".repeat(40)}`).join("\n"));
  const small = createAdkBackend({ llm: () => model, contextTokens: 8000 });
  const seen: AgentEvent[] = [];
  const oneOff = { ...base, instructions: "Read.", plainSystemPrompt: true, maxTurns: 20, onEvent: (event: AgentEvent) => void seen.push(event) };
  const trims = () => seen.splice(0).flatMap((event) => (event.type === "context" ? [event.removed] : []));

  // A request is looked at while it is made: a later trim changes the parts it shares with the session.
  type Seen = { removed: number; whole: number; chars: number; calls: number; text: string };
  let requests: Seen[] = [];
  const then = (parts: Part[] | (() => Part[])): Step => (request) => {
    const all = request.contents.flatMap((content) => content.parts ?? []);
    const results = all.flatMap((part) => (part.functionResponse ? [String((part.functionResponse.response as { result?: unknown }).result)] : []));
    requests.push({
      removed: results.filter((result) => result === REMOVED).length,
      whole: results.filter((result) => /line (200|20) x/.test(result)).length,
      chars: JSON.stringify(request.contents).length,
      calls: all.filter((part) => part.functionCall).length,
      text: JSON.stringify(request.contents),
    });
    return typeof parts === "function" ? parts() : parts;
  };
  const read = (file = "big.txt") => then([call("read", { path: file })]);
  const shape = () => requests.map((request) => [request.removed, request.whole]);

  const page = path.join(fx.out, "page.md");
  model = new Scripted([
    then([
      { text: "NOTE-TO-SELF" },
      call("write", { path: page, content: "LONG-PAGE ".repeat(200) }),
      call("write", { path: path.join(fx.out, "notes.md"), content: "SHORT-PAGE" }),
      call("read", { path: "big.txt" }),
    ]),
    read(),
    read(),
    read(),
    read(),
    read(),
    // What stands in for the content of the old write is not accepted as content.
    then(() => [call("write", { path: page, content: WRITTEN })]),
    then([{ text: "done" }]),
  ]);
  const result = await small.run({ ...oneOff, prompt: "THE-TASK", writeDir: fx.out, signal: signal() });
  assert.equal(result.text, "done");
  assert.deepEqual(
    shape(),
    [[0, 0], [0, 1], [0, 2], [2, 1], [2, 2], [4, 1], [4, 2], [4, 2]],
    "past the budget the oldest results go, down to half of it; the result the model has not seen yet always stays",
  );
  assert.ok(Math.max(...requests.map((request) => request.chars)) < 32_000, "no request is larger than the budget (six whole results would be 70,000 characters)");
  const last = requests.at(-1)!;
  assert.equal(last.calls, 9, "every call the model made is still in the conversation");
  for (const kept of ["THE-TASK", "NOTE-TO-SELF", "SHORT-PAGE", "Wrote "]) assert.ok(last.text.includes(kept), `${kept} stays: the task, the model's own words, a short page and short results`);
  assert.ok(!last.text.includes("LONG-PAGE") && last.text.includes(JSON.stringify(WRITTEN).slice(1, -1)), "the content of an old write is replaced by a note");
  assert.match(last.text, /Error: that is the note left in place of content/);
  assert.equal(readFileSync(page, "utf8"), "LONG-PAGE ".repeat(200), "and the file keeps what was written");
  assert.deepEqual(trims(), [3, 2], "each trim is reported");

  // When what cannot be removed is over the budget by itself, results are still removed in batches
  // and not one at every step: the model keeps what it has just read for a while.
  writeFileSync(path.join(fx.repo, "mid.txt"), Array.from({ length: 20 }, (_, i) => `line ${i + 1} ${"x".repeat(50)}`).join("\n"));
  requests = [];
  model = new Scripted([read("mid.txt"), read("mid.txt"), read("mid.txt"), read("mid.txt"), read("mid.txt"), then([{ text: "done" }])]);
  await createAdkBackend({ llm: () => model, contextTokens: 4000 }).run({ ...oneOff, prompt: "LONG-TASK ".repeat(2000), signal: signal() });
  assert.deepEqual(requests.map((request) => request.removed), [0, 0, 0, 2, 2, 4], "a trim that would free next to nothing waits");
  assert.deepEqual(trims(), [2, 2]);

  // A stored session keeps its results whole when the trim happened in a later run, so a resumed
  // session is measured by its content, not by the size of the last request the provider counted.
  const persisted = { ...oneOff, persistSession: true };
  requests = [];
  model = new Scripted([read(), read(), then([{ text: "one" }])]);
  const first = await small.run({ ...persisted, prompt: "first", signal: signal() });
  model = new Scripted([read(), then([{ text: "two" }])]);
  await small.run({ ...persisted, resume: first.sessionId, prompt: "second", signal: signal() });
  model = new Scripted([then([{ text: "three" }])]);
  await small.run({ ...persisted, resume: first.sessionId, prompt: "third", signal: signal() });
  assert.deepEqual(shape(), [[0, 0], [0, 1], [0, 2], [0, 2], [2, 1], [2, 1]], "the first request of a resumed session fits the budget too");
  await small.disposeSession?.(first.sessionId!);

  requests = [];
  model = new Scripted([read(), read(), read(), read(), then([{ text: "done" }])]);
  await createAdkBackend({ llm: () => model, contextTokens: 0 }).run({ ...oneOff, prompt: "x", signal: signal() });
  assert.deepEqual(shape().at(-1), [0, 4], "a budget of 0 switches the limit off");
});

test("a streamed call that arrives as several events is one turn, and none of its results is removed unseen", async () => {
  // What ADK's streaming aggregator makes of one call to Gemini: a complete event for the thinking and
  // for every tool call, with running counts, the tools running in between, and at the end an event
  // without content that carries the totals of the call.
  class Chunked extends Scripted {
    override async *generateContentAsync(request: LlmRequest): AsyncGenerator<LlmResponse, void> {
      this.requests.push(request);
      const step = this.steps.shift();
      if (!step) throw new Error("the script has no more steps");
      const parts = typeof step === "function" ? await step(request) : step;
      let candidates = 0;
      for (const part of parts) {
        candidates += 3;
        yield { content: { role: "model", parts: [part] }, usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: candidates }, partial: false };
      }
      yield { usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: candidates, thoughtsTokenCount: 20 }, partial: false };
    }
  }
  const oneOff = { ...base, instructions: "Read.", plainSystemPrompt: true, maxTurns: 20 };

  model = new Chunked([[{ text: "let me look", thought: true }, call("read", { path: "README.md" }), call("glob", { pattern: "*.md" })], [{ text: "done" }]]);
  const counted = await backend.run({ ...oneOff, prompt: "x", signal: signal() });
  assert.equal(counted.numTurns, 2, "two calls to the model, however many events they arrived in");
  assert.deepEqual(counted.tokens, { input: 2000, output: 9 + 20 + 3 + 20 }, "the totals of each call, once");

  // Three reads in one call are over the budget together. The model has seen none of the results
  // when it is called again, so all three stay; after that call they are the oldest and go.
  const seen: number[][] = [];
  const look = (parts: Part[]): Step => (request) => {
    const results = toolResults(request);
    seen.push([results.filter((result) => result.includes(JSON.stringify(REMOVED).slice(1, -1))).length, results.filter((result) => result.includes("line 200 ")).length]);
    return parts;
  };
  const read = () => call("read", { path: "big.txt" });
  model = new Chunked([look([read(), read(), read()]), look([read()]), look([{ text: "done" }])]);
  await createAdkBackend({ llm: () => model, contextTokens: 7000 }).run({ ...oneOff, prompt: "x", signal: signal() });
  assert.deepEqual(seen, [[0, 0], [0, 3], [3, 1]]);
});

test("without a model nothing runs, and the backend says that one must be chosen", async () => {
  const plain = createAdkBackend();
  assert.equal(plain.requiresModel?.(), true, "ADK has no default model of its own");
  await assert.rejects(plain.run({ ...chat, model: null, prompt: "x", signal: signal() }), /No model is chosen/);

  const list = await plain.listModels();
  assert.deepEqual([list.backend, list.selectionRequired, list.customAllowed, list.defaultModel], ["adk", true, true, null]);
  assert.deepEqual(list.models, [], "without a provider there is nothing to list");
  assert.match(list.error ?? "", /No model provider is configured/, "and the list says why it is empty");
  assert.deepEqual(await plain.listModels(true), list, "asking again changes nothing");
  assert.equal(await plain.describeProvider(), "Not configured");
});

test("the connectivity check reports a reply, or the error with a hint", async () => {
  model = new Scripted([[{ text: "ready" }]]);
  const ok = await backend.check("scripted");
  assert.ok(ok.ok && ok.reply === "ready" && ok.backend === "adk" && ok.version && ok.error === null);

  const unconfigured = await createAdkBackend().check("some-model");
  assert.ok(!unconfigured.ok && unconfigured.reply === null && unconfigured.error && unconfigured.hint, "no provider: an error and a hint, not an exception");
  assert.equal(unconfigured.provider, "Not configured");
});

test("the thinking levels of a Gemini model follow its generation and family", () => {
  const levels = (model: string) => thinkingLevels(model).join(" ");
  assert.equal(levels("gemini-2.0-flash"), "", "a model from before thinking has none");
  assert.equal(levels("gemini-2.5-pro"), "low medium high");
  assert.equal(levels("gemini-3-flash-preview"), "minimal low medium high");
  assert.equal(levels("gemini-3.1-pro-preview"), "low medium high", "minimal is for the Flash models");
  assert.equal(levels("gemini-3-pro-preview"), "low high", "the first Pro of generation 3 has no medium");
  assert.equal(levels("projects/p/locations/global/publishers/google/models/gemini-3.8-flash"), "low medium high", "a model named by its resource is the same model");
  assert.equal(levels("models/gemini-3.6-flash"), "minimal low medium high");
  assert.equal(levels("projects/p/locations/us-central1/endpoints/1234567890"), "", "a tuned endpoint does not say which model it is");
  assert.equal(levels("gemini-3.5-flash-lite"), "minimal low medium high");
  assert.equal(levels("gemini-3.6-flash"), "minimal low medium high");
  assert.equal(levels("gemini-3.7-flash"), "low medium high", "later Flash models no longer take minimal");
  assert.equal(levels("gemini-3.8-flash"), "low medium high");
  assert.equal(levels("gemini-4-argon"), "low medium high");
  assert.equal(levels("gemini-4-hydrogen"), "low medium high xhigh");
  assert.equal(levels("GEMINI-4-Neon"), "low medium high xhigh", "a model id is not case-sensitive");
  assert.equal(levels("gemini-omni-1.2-flash"), "", "a name that is not a generation and a family");
  assert.equal(levels("some-other-model"), "");

  assert.deepEqual(thinkingConfig("gemini-3.8-flash", "high"), { thinkingLevel: "HIGH" });
  assert.deepEqual(thinkingConfig("gemini-4-hydrogen", "xhigh"), { thinkingLevel: "XHIGH" });
  assert.deepEqual(thinkingConfig("gemini-2.5-flash", "low"), { thinkingBudget: 1024 }, "a 2.5 model takes a budget, not a level");
  assert.deepEqual(thinkingConfig("projects/p/locations/global/publishers/google/models/gemini-2.5-pro", "high"), { thinkingBudget: 24576 });
  assert.deepEqual(thinkingConfig("projects/p/locations/global/publishers/google/models/gemini-4-neon", "xhigh"), { thinkingLevel: "XHIGH" });
});

test("a run thinks at the level it is given when the model takes it, and at the model's own otherwise", async () => {
  const thinking = async (modelName: string, effort: string | string[] | null | undefined) => {
    events.length = 0;
    model = new Scripted([[{ text: "ok" }]]);
    const result = await backend.run({ ...chat, persistSession: false, model: modelName, effort, prompt: "x", signal: signal() });
    const init = events.find((event) => event.type === "init");
    assert.equal(result.effort, init?.type === "init" ? init.effort : "no init", "the result names the level the run began with");
    return [model.requests[0].config?.thinkingConfig ?? null, init?.type === "init" ? init.effort : "no init"];
  };
  assert.deepEqual(await thinking("gemini-3.8-flash", "high"), [{ thinkingLevel: "HIGH" }, "high"]);
  assert.deepEqual(await thinking("gemini-3.8-flash", null), [null, null], "without a level nothing is sent, and the model decides");
  assert.deepEqual(await thinking("gemini-3.8-flash", "minimal"), [null, null], "a level this model does not take is left out, not sent to be refused");
  assert.deepEqual(await thinking("gemini-3-pro-preview", "medium"), [null, null]);
  assert.deepEqual(await thinking("gemini-3.8-flash", ["minimal", "low"]), [{ thinkingLevel: "LOW" }, "low"], "of several levels, the first one the model takes");
  assert.deepEqual(await thinking("gemini-3.8-flash", ["minimal", "xhigh"]), [null, null]);
  assert.deepEqual(await thinking("gemini-3.6-flash", "minimal"), [{ thinkingLevel: "MINIMAL" }, "minimal"]);
  assert.deepEqual(await thinking("gemini-2.5-pro", "medium"), [{ thinkingBudget: 8192 }, "medium"]);
  assert.deepEqual(await thinking("scripted", "high"), [null, null], "a model whose levels are not known gets none");
});
