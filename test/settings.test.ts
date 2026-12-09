import assert from "node:assert/strict";
import { test } from "node:test";
import { agentSelection, notReady } from "../server/agent.ts";
import type { AppSettings } from "../shared/types.ts";
import { chats, db, getSettings, jobs, saveSettings, seedAskSettings } from "../server/db.ts";

// What belongs to one backend stays with it: the models and the efforts chosen in Settings (for the
// knowledge bases and for Ask), and a chat's model, effort and session. Runs against a database in a temporary data directory (see setup.ts).

test("each backend keeps its own model", () => {
  assert.deepEqual(
    getSettings(),
    { backend: "claude", model: "", effort: "", askModel: "", askEffort: "", askModels: [], askModelChoice: "editors", maxConcurrentJobs: 2, guestAccess: "ask", codeAccess: "members" },
    "the defaults of a new installation",
  );
  saveSettings({ model: "opus" });
  assert.equal(saveSettings({ backend: "opencode" }).model, "", "a backend that was never used has no model yet");
  saveSettings({ model: "deepseek/deepseek-flash" });
  assert.equal(saveSettings({ backend: "adk" }).model, "");
  saveSettings({ model: "gemini-test" });
  assert.equal(saveSettings({ backend: "claude" }).model, "opus", "the model last used with this backend comes back");
  assert.equal(saveSettings({ backend: "opencode" }).model, "deepseek/deepseek-flash");
  assert.equal(saveSettings({ backend: "adk" }).model, "gemini-test");
  assert.deepEqual(
    saveSettings({ backend: "claude", model: "haiku" }),
    { backend: "claude", model: "haiku", effort: "", askModel: "", askEffort: "", askModels: [], askModelChoice: "editors", maxConcurrentJobs: 2, guestAccess: "ask", codeAccess: "members" },
    "a model given together with the backend wins",
  );
  assert.deepEqual(agentSelection("kb"), { backend: "claude", model: "haiku", effort: null });
});

test("each backend keeps its own effort, next to its model", () => {
  saveSettings({ backend: "claude", model: "opus", effort: "xhigh" });
  assert.deepEqual(agentSelection("kb"), { backend: "claude", model: "opus", effort: "xhigh" });
  assert.equal(saveSettings({ backend: "opencode" }).effort, "", "a level of Claude Code means nothing to OpenCode");
  saveSettings({ effort: "max" });
  assert.equal(saveSettings({ backend: "adk", effort: "minimal" }).effort, "minimal", "an effort given together with the backend wins");
  assert.equal(saveSettings({ backend: "opencode" }).effort, "max", "the effort last used with this backend comes back");
  assert.deepEqual((({ model, effort }) => ({ model, effort }))(saveSettings({ backend: "claude" })), { model: "opus", effort: "xhigh" });
  assert.equal(saveSettings({ effort: "" }).effort, "", "an empty level is the model's own default");
  assert.equal(agentSelection("kb").effort, null);
  saveSettings({ model: "" });
});

const pairs = ({ model, effort, askModel, askEffort }: AppSettings) => ({ model, effort, askModel, askEffort });

test("the knowledge bases and Ask each have a model and an effort, and neither follows the other", () => {
  saveSettings({ backend: "claude", model: "opus", effort: "xhigh", askModel: "", askEffort: "" });
  assert.deepEqual(agentSelection("ask"), { backend: "claude", model: null, effort: null }, "what writes the knowledge bases is not a fallback for Ask");
  saveSettings({ askModel: "haiku", askEffort: "low" });
  assert.deepEqual(agentSelection("ask"), { backend: "claude", model: "haiku", effort: "low" });
  assert.deepEqual(agentSelection("kb"), { backend: "claude", model: "opus", effort: "xhigh" }, "choosing for Ask leaves the knowledge bases alone");
  saveSettings({ model: "", effort: "" });
  assert.deepEqual(agentSelection("kb"), { backend: "claude", model: null, effort: null }, "and what answers in Ask is not a fallback for them");
  assert.deepEqual(agentSelection("ask"), { backend: "claude", model: "haiku", effort: "low" });

  // Both are in a backend's own words, so both stay with their backend.
  saveSettings({ model: "opus", effort: "xhigh" });
  assert.deepEqual(pairs(saveSettings({ backend: "adk" })), { model: "gemini-test", effort: "minimal", askModel: "", askEffort: "" }, "a backend Ask was never used with has no model for it");
  saveSettings({ askModel: "gemini-ask", askEffort: "high" });
  assert.deepEqual(
    pairs(saveSettings({ backend: "opencode", askModel: "deepseek/ask" })),
    { model: "deepseek/deepseek-flash", effort: "max", askModel: "deepseek/ask", askEffort: "" },
    "a model for Ask given together with the backend wins",
  );
  assert.deepEqual(pairs(saveSettings({ backend: "adk" })), { model: "gemini-test", effort: "minimal", askModel: "gemini-ask", askEffort: "high" });
  assert.deepEqual(pairs(saveSettings({ backend: "claude" })), { model: "opus", effort: "xhigh", askModel: "haiku", askEffort: "low" }, "each backend gets back what was last chosen with it, for both");
  saveSettings({ model: "", effort: "", askModel: "", askEffort: "" });
});

test("a run is refused up front only when the backend has no model to fall back on", () => {
  saveSettings({ backend: "adk", model: "", askModel: "" });
  assert.match(notReady("kb") ?? "", /Google ADK has no default model.*Knowledge bases/);
  assert.match(notReady("ask") ?? "", /Google ADK has no default model.*Ask/);
  assert.equal(notReady("ask", "gemini-of-this-chat"), null, "a chat with a model of its own can be answered");
  saveSettings({ model: "gemini-test" });
  assert.equal(notReady("kb"), null);
  assert.match(notReady("ask") ?? "", /no default model/, "a model for the knowledge bases does not answer questions");
  saveSettings({ model: "", askModel: "gemini-ask" });
  assert.equal(notReady("ask"), null);
  assert.match(notReady("kb") ?? "", /no default model/, "and a model for Ask writes no knowledge base");
  saveSettings({ askModel: "" });
  for (const backend of ["claude", "opencode"] as const) {
    saveSettings({ backend, model: "", askModel: "" });
    for (const purpose of ["kb", "ask"] as const) assert.equal(notReady(purpose), null, `${backend} has a default model of its own`);
  }
});

test("a database from before Ask had its own model starts Ask on the model it was answered with", () => {
  const rows = (entries: Record<string, string>) => {
    db.exec("DELETE FROM settings");
    const insert = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
    for (const [key, value] of Object.entries(entries)) insert.run(key, JSON.stringify(value));
  };
  const stored = (key: string) => {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    return row ? JSON.parse(row.value) : undefined;
  };
  // As an older version left it: Claude Code is active, and its copy under the backend's name is
  // older than the plain key (a copy is written only when another backend is chosen).
  rows({ backend: "claude", model: "sonnet", effort: "", "model.claude": "haiku", "effort.claude": "low", "model.opencode": "provider/flint", "effort.opencode": "medium" });
  seedAskSettings();
  assert.deepEqual(pairs(getSettings()), { model: "sonnet", effort: "", askModel: "sonnet", askEffort: "" }, "the model in use, not the older copy");
  assert.deepEqual([stored("askModel.opencode"), stored("askEffort.opencode")], ["provider/flint", "medium"], "and every other backend's as well");
  assert.deepEqual(pairs(saveSettings({ backend: "opencode" })), { model: "provider/flint", effort: "medium", askModel: "provider/flint", askEffort: "medium" });
  assert.deepEqual(pairs(saveSettings({ backend: "claude" })), { model: "sonnet", effort: "", askModel: "sonnet", askEffort: "" });

  // It is done once: what was chosen for Ask since then is not overwritten at the next start.
  saveSettings({ askModel: "", model: "opus" });
  seedAskSettings();
  assert.deepEqual(pairs(getSettings()), { model: "opus", effort: "", askModel: "", askEffort: "" });

  // A new installation has nothing to carry over, and a model chosen later is not carried over either.
  rows({});
  seedAskSettings();
  saveSettings({ model: "opus" });
  seedAskSettings();
  assert.equal(getSettings().askModel, "");
  rows({});
  seedAskSettings();
});

test("a chat's model and session belong to the backend they were made with", () => {
  saveSettings({ backend: "claude", model: "" });
  const chat = chats.create([], "opus", "claude");
  assert.equal(chats.sessionRef(chat.id), null, "a new chat has no session");
  chats.update(chat.id, { sessionId: "claude-session", backend: "claude" });
  assert.equal(chats.session(chat.id, "claude"), "claude-session");
  assert.equal(chats.session(chat.id, "opencode"), null, "another backend must not resume it");
  assert.deepEqual(chats.sessionRef(chat.id), { backend: "claude", sessionId: "claude-session" });
  assert.equal(chats.get(chat.id)?.model, "opus");

  saveSettings({ backend: "opencode" });
  assert.equal(chats.get(chat.id)?.model, null, "under another backend the chat follows Settings");
  assert.deepEqual(chats.sessionRef(chat.id), { backend: "claude", sessionId: "claude-session" }, "the stored session still names its owner, so that it can be disposed");

  // The first answer under the new backend replaces the session and drops the old model.
  chats.update(chat.id, { sessionId: "opencode-session", backend: "opencode" });
  assert.deepEqual(chats.sessionRef(chat.id), { backend: "opencode", sessionId: "opencode-session" });
  assert.equal(chats.session(chat.id, "claude"), null);
  saveSettings({ backend: "claude" });
  assert.equal(chats.get(chat.id)?.model, null, "the old model does not come back with the old backend");

  // Picking a model for the chat under another backend drops the session of the previous one.
  chats.update(chat.id, { model: "sonnet", backend: "claude" });
  assert.equal(chats.sessionRef(chat.id), null);
  assert.equal(chats.get(chat.id)?.model, "sonnet");
  chats.remove(chat.id);
  assert.equal(chats.get(chat.id), null);
});

test("a chat's effort belongs to its backend as well, and an answer records the one it was written at", () => {
  saveSettings({ backend: "claude", model: "" });
  const chat = chats.create([], "opus", "claude", "high");
  assert.equal(chats.get(chat.id)?.effort, "high");
  assert.equal(chats.create([], null, "claude").effort, null, "a chat without a level follows Settings");
  chats.update(chat.id, { effort: "low", backend: "claude" });
  assert.deepEqual((({ model, effort }) => ({ model, effort }))(chats.get(chat.id)!), { model: "opus", effort: "low" }, "changing the effort leaves the model alone");

  saveSettings({ backend: "adk" });
  assert.equal(chats.get(chat.id)?.effort, null, "under another backend the chat follows Settings");
  chats.update(chat.id, { sessionId: "adk-session", backend: "adk" });
  saveSettings({ backend: "claude" });
  assert.equal(chats.get(chat.id)?.effort, null, "the old level does not come back with the old backend");

  const message = chats.addMessage(chat.id, { role: "assistant", content: "hi", model: "claude-opus", effort: "low" });
  assert.deepEqual([message.model, message.effort], ["claude-opus", "low"]);
  assert.equal(chats.addMessage(chat.id, { role: "assistant", content: "hi" }).effort, null, "an answer at the model's own default has no level");
  chats.remove(chat.id);
});

test("a job stores what it consumed, and an unknown cost stays unknown", () => {
  const priced = jobs.create("kb-1", "One", "generate");
  jobs.setStatus(priced.id, "succeeded", { costUsd: 1.25, tokens: { input: 1000, output: 200 }, numTurns: 7, summary: "done" });
  assert.deepEqual(
    (({ status, costUsd, tokens, numTurns }) => ({ status, costUsd, tokens, numTurns }))(jobs.get(priced.id)!),
    { status: "succeeded", costUsd: 1.25, tokens: { input: 1000, output: 200 }, numTurns: 7 },
  );

  const unpriced = jobs.create("kb-2", "Two", "generate");
  jobs.setStatus(unpriced.id, "succeeded", { costUsd: null, tokens: { input: 5, output: 1 }, numTurns: 1 });
  assert.equal(jobs.get(unpriced.id)!.costUsd, null, "no price is not a price of zero");
  assert.deepEqual(jobs.get(unpriced.id)!.tokens, { input: 5, output: 1 });

  const idle = jobs.create("kb-3", "Three", "update");
  jobs.setStatus(idle.id, "succeeded", { costUsd: 0, numTurns: 0 });
  assert.deepEqual([jobs.get(idle.id)!.costUsd, jobs.get(idle.id)!.tokens], [0, null], "a job that called no model cost nothing and used no tokens");

  const chat = chats.create([], null, "claude");
  const message = chats.addMessage(chat.id, { role: "assistant", content: "hi", costUsd: null, tokens: { input: 12, output: 3 } });
  assert.deepEqual([message.costUsd, message.tokens], [null, { input: 12, output: 3 }]);
  assert.equal(chats.addMessage(chat.id, { role: "user", content: "hi" }).tokens, null);
});
