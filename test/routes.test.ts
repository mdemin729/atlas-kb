import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, mock, test } from "node:test";
import type { AgentCheck } from "../shared/types.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { KB_DIR } from "../server/config.ts";
import { getSettings, jobs, kbs, saveSettings } from "../server/db.ts";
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

test("what the user tells the agent about a knowledge base is stored without starting a job, and is bounded", async () => {
  kbs.create({ id: "notes", kind: "repo", title: "notes", repoUrl: "https://git.test/acme/notes", description: "A summary the agent wrote" });

  const saved = await send("PATCH", "/api/kbs/notes", { context: "  The billing backend.  ", focus: "Roles." });
  assert.equal(saved.status, 200);
  const stored = (await saved.json()) as { context: string; focus: string; description: string; activeJobId: string | null };
  assert.deepEqual([stored.context, stored.focus, stored.description, stored.activeJobId], ["The billing backend.", "Roles.", "A summary the agent wrote", null]);

  // One field is changed without the other, and an empty text clears it.
  assert.equal((await send("PATCH", "/api/kbs/notes", { focus: "" })).status, 200);
  assert.deepEqual([kbs.get("notes")!.context, kbs.get("notes")!.focus], ["The billing backend.", null]);

  assert.equal((await send("PATCH", "/api/kbs/notes", { context: "x".repeat(601) })).status, 400);
  assert.equal((await send("PATCH", "/api/kbs/notes", { focus: "x".repeat(1001) })).status, 400);
  assert.equal(kbs.get("notes")!.context, "The billing backend.");
  assert.equal((await send("PATCH", "/api/kbs/nothing", { focus: "Roles." })).status, 404);
  assert.equal((await send("POST", "/api/kbs/repos", { repos: [{ url: "https://git.test/acme/other", context: "x".repeat(601) }] })).status, 400);
  assert.equal(kbs.findByRepoUrl("https://git.test/acme/other"), null);

  // A body that is not JSON changes nothing and is no error of the server.
  assert.equal((await app.request("/api/kbs/notes", { method: "PATCH" })).status, 200);
  assert.equal(kbs.get("notes")!.context, "The billing backend.");

  // While a job is under way a refresh is refused, not answered with that job as if it were new.
  const active = jobs.create("notes", "notes", "update");
  const busy = await send("POST", "/api/kbs/notes/refresh", { mode: "regenerate" });
  assert.equal(busy.status, 409);
  assert.deepEqual(jobs.list().filter((job) => job.kbId === "notes").map((job) => job.id), [active.id]);
  jobs.setStatus(active.id, "cancelled");
});

test("the depth of a repository is one of two words, stored without starting a job, and a system has none", async () => {
  kbs.create({ id: "deep", kind: "repo", title: "deep", repoUrl: "https://git.test/acme/deep" });
  assert.equal(kbs.get("deep")!.depth, "overview", "the cheap depth unless another is asked for");

  const saved = await send("PATCH", "/api/kbs/deep", { depth: "thorough" });
  assert.deepEqual([saved.status, ((await saved.json()) as { depth: string; activeJobId: string | null }).depth, kbs.get("deep")!.activeJobId], [200, "thorough", null]);
  assert.equal((await send("PATCH", "/api/kbs/deep", { depth: "exhaustive" })).status, 400);
  assert.equal((await send("POST", "/api/kbs/repos", { repos: [{ url: "https://git.test/acme/deeper", depth: "all" }] })).status, 400);
  assert.equal(kbs.findByRepoUrl("https://git.test/acme/deeper"), null);
  assert.equal(kbs.get("deep")!.depth, "thorough");

  kbs.create({ id: "deep-system", kind: "system", title: "Deep", sources: [] });
  assert.equal((await send("PATCH", "/api/kbs/deep-system", { depth: "thorough" })).status, 200);
  assert.equal(kbs.get("deep-system")!.depth, "overview", "a system is composed from wikis: it has no depth of its own");
});

test("the coverage summary of a repository is read from its folder, and what is not one is not shown", async () => {
  kbs.create({ id: "covered", kind: "repo", title: "covered", repoUrl: "https://git.test/acme/covered" });
  const dir = path.join(KB_DIR, "covered");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "index.md"), ["---", "title: Covered", "summary: A repository", "---", "", "# Covered", ""].join("\n"));
  kbs.update("covered", { pageCount: 1 });
  const detail = async () => ((await (await app.request("/api/kbs/covered")).json()) as { coverage: unknown }).coverage;

  assert.equal(await detail(), null, "a wiki from before the summary was kept has none");
  const summary = {
    commit: "c0ffee1",
    depth: "overview",
    large: true,
    sourceFiles: 250,
    filesRead: 5,
    units: [{ path: "core", files: 50, read: 5, page: "components/core.md", mentioned: false, fromListing: false }],
  };
  writeFileSync(path.join(dir, "kb.json"), JSON.stringify({ id: "covered", coverage: summary }));
  assert.deepEqual(await detail(), summary);
  // The file can come from a backup: a path that is not one, or a number that is not one, makes it no summary.
  writeFileSync(path.join(dir, "kb.json"), JSON.stringify({ coverage: { ...summary, units: [{ ...summary.units[0], page: "<img src=x onerror=alert(1)>" }] } }));
  assert.equal(await detail(), null);
  writeFileSync(path.join(dir, "kb.json"), JSON.stringify({ coverage: { ...summary, filesRead: "many" } }));
  assert.equal(await detail(), null);
  writeFileSync(path.join(dir, "kb.json"), "not json");
  assert.equal(await detail(), null);
});

test("an edited system shows what the user now says it is, and an empty text is not taken for one never given", async () => {
  for (const id of ["part-a", "part-b"]) {
    kbs.create({ id, kind: "repo", title: id, repoUrl: `https://git.test/acme/${id}` });
    kbs.update(id, { pageCount: 1 });
  }
  const ref = (id: string) => ({ id, title: id, kind: "repo" as const, generatedAt: null, commitSha: null });
  // As a system from before the field existed: the card has a text, and nothing says whose it is.
  kbs.create({ id: "whole", kind: "system", title: "Whole", description: "Billing for ACME", sources: [ref("part-a"), ref("part-b")] });
  assert.equal(kbs.get("whole")!.context, null);
  const edit = async (context: string) => {
    const answer = await send("POST", "/api/kbs/whole/refresh", { context });
    assert.equal(answer.status, 200);
    jobs.setStatus(((await answer.json()) as { id: string }).id, "cancelled");
    return [kbs.get("whole")!.context, kbs.get("whole")!.description];
  };
  assert.deepEqual(await edit("Billing and invoicing for ACME"), ["Billing and invoicing for ACME", "Billing and invoicing for ACME"]);
  assert.deepEqual(await edit(""), ["", ""], "cleared: the card is left to the next index page, and Edit offers nothing old");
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
