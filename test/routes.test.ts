import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import type { AgentCheck } from "../shared/types.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { getSettings, saveSettings } from "../server/db.ts";
import { app } from "../server/index.ts";

// The routes Settings are saved and checked through, asked as the browser asks them. A key the
// route does not name is dropped without an error, so what is looked at is what was stored.

const checks: unknown[][] = [];
mock.method(claudeBackend, "check", async (...args: unknown[]): Promise<AgentCheck> => {
  checks.push(args);
  return { ok: true, model: String(args[0]), version: "0" } as AgentCheck;
});

const send = (method: string, url: string, body?: unknown) =>
  app.request(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });

beforeEach(() => {
  checks.length = 0;
  saveSettings({ backend: "claude", model: "model-of-kb", effort: "xhigh", askModel: "", askEffort: "" });
});

test("the settings route stores the model and effort of Ask and leaves the ones of the knowledge bases", async () => {
  const saved = await send("PUT", "/api/settings", { askModel: " model-of-ask ", askEffort: "low" });
  assert.equal(saved.status, 200);
  const expected = { ...getSettings(), model: "model-of-kb", effort: "xhigh", askModel: "model-of-ask", askEffort: "low" };
  assert.deepEqual(await saved.json(), expected);
  assert.deepEqual(await (await send("GET", "/api/settings")).json(), expected);

  const refused = await send("PUT", "/api/settings", { askEffort: "not a level" });
  assert.equal(refused.status, 400);
  assert.equal(getSettings().askEffort, "low");
});

test("the agent check is run for the purpose it names, and for the knowledge bases when it names none", async () => {
  saveSettings({ askModel: "model-of-ask", askEffort: "low" });

  assert.equal((await send("POST", "/api/system/agent-check", { purpose: "ask" })).status, 200);
  assert.equal((await send("POST", "/api/system/agent-check", { purpose: "kb" })).status, 200);
  assert.equal((await app.request("/api/system/agent-check", { method: "POST" })).status, 200);
  assert.deepEqual(checks, [
    ["model-of-ask", "low"],
    ["model-of-kb", "xhigh"],
    ["model-of-kb", "xhigh"],
  ]);

  assert.equal((await send("POST", "/api/system/agent-check", { purpose: "chat" })).status, 400);
  assert.equal(checks.length, 3, "a purpose that does not exist reaches no backend");
});
