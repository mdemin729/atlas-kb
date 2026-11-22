import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { BaseLlm, InMemorySessionService, type BaseLlmConnection, type LlmRequest, type LlmResponse } from "@google/adk";
import { createAdkBackend } from "../server/agents/adk.ts";
import type { AgentEvent, AgentRun } from "../server/agents/types.ts";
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

test("a new persisted session whose first run fails is not kept", async () => {
  const created: string[] = [];
  const deleted: string[] = [];
  const proto = InMemorySessionService.prototype;
  const { createSession, deleteSession } = proto;
  proto.createSession = async function (...args) {
    const session = await createSession.apply(this, args);
    created.push(session.id);
    return session;
  };
  proto.deleteSession = async function (request) {
    deleted.push(request.sessionId);
    return deleteSession.call(this, request);
  };
  try {
    model = new Scripted([() => { throw new Error("boom"); }]);
    await assert.rejects(backend.run({ ...chat, prompt: "fails", signal: signal() }), /boom/);
    assert.ok(created.length === 1 && deleted.includes(created[0]), "the caller never learns its id, so it is deleted");

    model = new Scripted([[{ text: "kept" }]]);
    const kept = await backend.run({ ...chat, prompt: "works", signal: signal() });
    assert.ok(kept.sessionId && !deleted.includes(kept.sessionId), "a successful persisted session stays");
    await backend.disposeSession?.(kept.sessionId);
  } finally {
    Object.assign(proto, { createSession, deleteSession });
  }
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
