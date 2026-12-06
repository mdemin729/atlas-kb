import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import type { AgentResult, AgentRun } from "../server/agent.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { opencodeBackend } from "../server/agents/opencode.ts";
import { answer } from "../server/chat.ts";
import { chats, saveSettings } from "../server/db.ts";

// Which backend, model and effort an answer in Ask is written with. The agent is a script in place
// of a backend's `run`, so no model is called; what is looked at is the run the backend was handed.

/** What the agent does while it answers; it may change Settings on the way, as a user could. */
let during: (run: AgentRun) => void = () => {};
const calls: AgentRun[] = [];

for (const backend of [claudeBackend, opencodeBackend]) {
  mock.method(backend, "run", async (run: AgentRun): Promise<AgentResult> => {
    calls.push(run);
    run.onEvent({ type: "init", sessionId: `${backend.id}-session-${calls.length}`, model: run.model ?? "the-default", effort: null });
    during(run);
    return { sessionId: `${backend.id}-session-${calls.length}`, text: "An answer.", effort: null, costUsd: 0, tokens: null, numTurns: 1, durationMs: 1 };
  });
}
// A session of the scripted agent is nothing a real harness could free.
mock.method(opencodeBackend as Required<typeof opencodeBackend>, "disposeSession", async () => {});

/** Asks a question in the chat and returns the run the backend got for it. */
async function ask(chatId: string): Promise<AgentRun> {
  const before = calls.length;
  await answer(chatId, "How do the services talk to each other?", () => {});
  assert.equal(calls.length, before + 1, "one question is one run");
  const message = chats.messages(chatId).at(-1)!;
  assert.equal(message.error, null);
  return calls.at(-1)!;
}

const chosen = (run: AgentRun) => [run.backend, run.model, run.effort];

// The knowledge bases have a model and an effort of their own in every test; no answer may use them.
beforeEach(() => {
  during = () => {};
  saveSettings({ backend: "claude", model: "model-of-kb", effort: "xhigh", askModel: "model-of-ask", askEffort: "low" });
});

test("an answer is written with the model and effort chosen for Ask, not with the ones that write the knowledge bases", async () => {
  const chat = chats.create([], null, "claude");
  assert.deepEqual(chosen(await ask(chat.id)), ["claude", "model-of-ask", ["low"]]);

  // Nothing chosen for Ask is the backend's default, whatever is chosen for the knowledge bases.
  saveSettings({ askModel: "", askEffort: "" });
  assert.deepEqual(chosen(await ask(chat.id)), ["claude", null, []]);
});

test("a chat's own model and effort come first, and the effort chosen for Ask is the level after its own", async () => {
  const chat = chats.create([], "model-of-chat", "claude", "max");
  assert.deepEqual(chosen(await ask(chat.id)), ["claude", "model-of-chat", ["max", "low"]]);

  chats.update(chat.id, { effort: null, backend: "claude" });
  assert.deepEqual(chosen(await ask(chat.id)), ["claude", "model-of-chat", ["low"]], "without a level of its own, a chat follows the one for Ask");
});

test("an answer keeps the choice it started with, and the next question follows Settings as they are then", async () => {
  const chat = chats.create([], null, "claude");
  during = () => saveSettings({ askModel: "model-chosen-meanwhile", askEffort: "high" });
  const first = await ask(chat.id);
  assert.deepEqual(chosen(first), ["claude", "model-of-ask", ["low"]]);
  assert.equal(first.resume, null, "a new chat has no session to resume");

  during = () => {};
  const second = await ask(chat.id);
  assert.deepEqual(chosen(second), ["claude", "model-chosen-meanwhile", ["high"]]);
  assert.match(second.resume ?? "", /^claude-session-/, "the session goes on under the new model");
});

test("after a change of backend a chat is answered with what the new backend has for Ask, in a new session", async () => {
  const chat = chats.create([], "model-of-chat", "claude", "max");
  await ask(chat.id);
  saveSettings({ backend: "opencode", model: "provider/kb", effort: "max", askModel: "provider/ask", askEffort: "medium" });

  const run = await ask(chat.id);
  assert.deepEqual(chosen(run), ["opencode", "provider/ask", ["medium"]], "the chat's own choices were in the words of the backend before");
  assert.equal(run.resume, null, "and so was its session");

  // Back on the first backend, the chat is that of the second: its old choices do not return.
  saveSettings({ backend: "claude" });
  assert.deepEqual(chosen(await ask(chat.id)), ["claude", "model-of-ask", ["low"]]);
});
