import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, mock, test } from "node:test";
import { pathToFileURL } from "node:url";
import { DEFAULT_TEMPLATE } from "../shared/templates.ts";
import type { Job, Kb } from "../shared/types.ts";
import { AgentError, type AgentResult, type AgentRun } from "../server/agent.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { opencodeBackend } from "../server/agents/opencode.ts";
import { KB_DIR, REPO_DIR, STAGING_DIR } from "../server/config.ts";
import { connections, jobs, kbs, saveSettings } from "../server/db.ts";
import { diffSummary } from "../server/git.ts";
import { cancel, enqueue, MAX_STARTS, recordAgentOfOldJobs, resumeInterrupted } from "../server/jobs.ts";

// The job pipeline from the queue to the published wiki, with everything real except the agent:
// git clones a repository (from a folder on this machine), the pages are checked, repaired, published
// and indexed. The agent is a script that writes the pages a test asks for, so no model is called.

// ------------------------------------------------------------------ git

const remotes = mkdtempSync(path.join(os.tmpdir(), "atlas-remotes-"));
const trees = mkdtempSync(path.join(os.tmpdir(), "atlas-trees-"));
after(() => {
  for (const dir of [remotes, trees]) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

// A clone of https://git.test/… comes from a folder on this machine, and nothing of the settings of
// whoever runs the tests (a URL rewrite of their own, a credential helper) takes part.
const emptyConfig = path.join(trees, "gitconfig");
writeFileSync(emptyConfig, "");
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: emptyConfig,
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: `url.${pathToFileURL(remotes).href}/.insteadOf`,
  GIT_CONFIG_VALUE_0: "https://git.test/",
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@git.test", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

/** A repository that can be cloned as https://git.test/acme/<name>; `commit` adds a commit and returns its hash. */
function makeRemote(name: string) {
  const bare = path.join(remotes, "acme", `${name}.git`);
  const tree = path.join(trees, name);
  mkdirSync(bare, { recursive: true });
  mkdirSync(tree, { recursive: true });
  git(bare, "init", "-q", "--bare", "-b", "main");
  // As on a hosting service: a clone may leave file contents for later.
  git(bare, "config", "uploadpack.allowFilter", "true");
  git(tree, "init", "-q", "-b", "main");
  git(tree, "remote", "add", "origin", bare);
  const commit = (files: Record<string, string>, message: string): string => {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
      writeFileSync(path.join(tree, file), content);
    }
    git(tree, "add", "-A");
    git(tree, "commit", "-q", "-m", message);
    git(tree, "push", "-q", "origin", "main");
    return git(tree, "rev-parse", "HEAD");
  };
  return { url: `https://git.test/acme/${name}`, commit };
}

// ------------------------------------------------------------ the agent

/** What the agent does in one run: it gets the run and says what the run reports at its end. */
type Step = (run: AgentRun) => Partial<AgentResult> | void | Promise<Partial<AgentResult> | void>;

/** The runs still to come, in order, and every run that was asked for. */
const script: Step[] = [];
const calls: AgentRun[] = [];

mock.method(claudeBackend, "run", async (run: AgentRun): Promise<AgentResult> => {
  calls.push(run);
  const step = script.shift();
  if (!step) throw new Error("The agent was called more often than the test expects");
  run.onEvent({ type: "init", sessionId: `session-${calls.length}`, model: run.model ?? "the-default", effort: typeof run.effort === "string" ? run.effort : null });
  const result = await step(run);
  return { sessionId: null, text: "", effort: null, costUsd: 0, tokens: null, numTurns: 1, durationMs: 1, ...result };
});
mock.method(opencodeBackend, "run", async () => {
  throw new Error("A job went to a backend it did not start with");
});

const page = (title: string, summary: string, body = "Text.") => `---\ntitle: ${title}\nsummary: ${summary}\n---\n\n# ${title}\n\n${body}\n`;

const interfaces = (provides: string, consumes: string) =>
  `---\ntitle: Interfaces\nsummary: What the repository provides and consumes\nprovides:\n${provides}\nconsumes:\n${consumes}\n---\n\n# Interfaces\n`;

const ORDERS_API = interfaces("  - kind: http-endpoint\n    name: GET /orders\n    note: lists orders", "  - kind: package\n    name: fastify");

const BROKEN_DIAGRAM = "```mermaid\nflowchart TD\n  A[Start --> B\n```";
const VALID_DIAGRAM = "```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```";

/** Writes a page as the agent would: into the folder it may write to, with the event a backend reports. */
function write(run: AgentRun, file: string, content: string, tool: "Write" | "Edit" = "Write") {
  const full = path.join(run.writeDir!, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
  run.onEvent({ type: "tool", tool, path: full, pattern: null });
}

/** A run that writes a small, valid wiki of three pages. */
const wiki =
  (lists = ORDERS_API, result: Partial<AgentResult> = {}): Step =>
  (run) => {
    run.onEvent({ type: "tool", tool: "Read", path: path.join(run.cwd, "README.md"), pattern: null });
    write(run, "index.md", page("Orders", "The service that takes orders"));
    write(run, "architecture.md", page("Architecture", "How it is built", VALID_DIAGRAM));
    write(run, "interfaces.md", lists);
    run.onEvent({ type: "text", text: "The wiki is written." });
    return { text: "Wrote three pages.", ...result };
  };

/** A run that waits until it is released, and ends as a real one does when its job is cancelled. */
function held(then: Step = wiki()) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const step: Step = (run) =>
    new Promise((resolve, reject) => {
      run.signal.addEventListener("abort", () => reject(new AgentError("Cancelled by user")), { once: true });
      void gate.then(() => resolve(then(run)));
    });
  return { step, release };
}

// ---------------------------------------------------------------- helpers

async function until(what: () => boolean, label: string, ms = 30_000) {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) assert.fail(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** Waits for a job to end and for what it leaves behind to be tidied up. */
async function ended(job: Job): Promise<Job> {
  await until(() => !["queued", "running"].includes(jobs.get(job.id)!.status), `the end of job ${job.id}`);
  await until(() => !existsSync(path.join(STAGING_DIR, job.id)), "the staging folder to be removed");
  return jobs.get(job.id)!;
}

const log = (job: Job) => jobs.events(job.id).map((event) => (event.kind === "tool" ? `${event.tool} ${event.detail}` : event.message));

const repoKb = (id: string, url = `https://git.test/acme/${id}`) => kbs.create({ id, kind: "repo", title: id, repoUrl: url, provider: "git" });

const kb = (id: string): Kb => kbs.get(id)!;

/** A repository with one commit and its knowledge base, generated by the scripted agent. */
async function generated(id: string, lists = ORDERS_API) {
  const remote = makeRemote(id);
  const sha = remote.commit({ "README.md": `# ${id}\n`, "src/app.js": "export const routes = ['/orders'];\n" }, "First commit");
  script.push(wiki(lists));
  const job = await ended(enqueue(repoKb(id), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  return { remote, sha };
}

// Every test starts from the same Settings and an empty script, whatever the one before it left.
// Ask has a model and an effort of its own there, and no job may run on them.
beforeEach(() => {
  script.length = 0;
  saveSettings({ backend: "claude", model: "model-a", effort: "high", askModel: "model-of-ask", askEffort: "low", maxConcurrentJobs: 2 });
});

// ------------------------------------------------------------------ tests

test("a generation clones the repository, runs the agent in the clone and publishes what it wrote", async () => {
  const remote = makeRemote("orders");
  const sha = remote.commit({ "README.md": "# Orders\n", "src/app.js": "export const routes = ['/orders'];\n" }, "First commit");
  script.push(wiki(ORDERS_API, { costUsd: 0.5, tokens: { input: 1000, output: 200 }, numTurns: 7 }));

  const queued = enqueue(repoKb("orders"), "generate");
  assert.equal(queued.status, "queued");
  assert.deepEqual([kb("orders").status, kb("orders").activeJobId], ["queued", queued.id]);
  const job = await ended(queued);

  const [run] = calls.slice(-1);
  assert.equal(run.cwd, path.join(REPO_DIR, "orders"), "the agent works in the clone");
  assert.ok(existsSync(path.join(run.cwd, "src", "app.js")), "and the clone has the files");
  assert.equal(run.writeDir, path.join(STAGING_DIR, job.id), "it writes into the staging folder of its job");
  assert.deepEqual([run.backend, run.model, run.effort, run.maxTurns], ["claude", "model-a", "high", 400]);
  assert.match(run.prompt, new RegExp(sha));

  assert.deepEqual(
    (({ status, error, costUsd, tokens, numTurns, summary }) => ({ status, error, costUsd, tokens, numTurns, summary }))(job),
    { status: "succeeded", error: null, costUsd: 0.5, tokens: { input: 1000, output: 200 }, numTurns: 7, summary: "Wrote three pages." },
  );
  assert.deepEqual([job.backend, job.model, job.effort], ["claude", "model-a", "high"], "the job says which agent it ran on");
  const published = kb("orders");
  assert.deepEqual(
    (({ status, pageCount, commitSha, branch, description, lastError, activeJobId }) => ({ status, pageCount, commitSha, branch, description, lastError, activeJobId }))(published),
    { status: "ready", pageCount: 3, commitSha: sha, branch: "main", description: "The service that takes orders", lastError: null, activeJobId: null },
  );
  assert.ok(published.generatedAt);

  const folder = path.join(KB_DIR, "orders");
  assert.match(readFileSync(path.join(folder, "index.md"), "utf8"), /# Orders/);
  const manifest = JSON.parse(readFileSync(path.join(folder, "kb.json"), "utf8"));
  assert.deepEqual(manifest.repository, { url: remote.url, branch: "main", commit: sha });
  assert.deepEqual(manifest.interfaces.provides, [{ kind: "http-endpoint", name: "GET /orders", note: "lists orders" }]);
  assert.equal(manifest.pages.length, 3);
  await until(() => existsSync(path.join(KB_DIR, "CATALOG.md")) && readFileSync(path.join(KB_DIR, "CATALOG.md"), "utf8").includes("orders/index.md"), "the catalog");

  assert.deepEqual(log(job), [
    "Job queued",
    "Fetching repository acme/orders",
    `Repository cloned: branch main, commit ${sha.slice(0, 10)}`,
    "The agent is exploring the repository and writing the knowledge base",
    "Agent started (model model-a, high effort)",
    "Read README.md",
    "Write wiki/index.md",
    "Write wiki/architecture.md",
    "Write wiki/interfaces.md",
    "The wiki is written.",
    "Interface lists are valid: 1 provided, 1 consumed",
    "All Mermaid diagrams passed the syntax check",
    "Source files opened: 0 of 1",
    "Publishing the knowledge base",
    "Pages in the knowledge base: 3",
    "Done",
  ]);
});

test("a clone of another repository is replaced, not fetched under the name of this one", async () => {
  await generated("payments");
  const ledger = makeRemote("ledger");
  const sha = ledger.commit({ "README.md": "# Ledger\n", "src/ledger.js": "export const entries = [];\n" }, "First commit");
  // As a restored backup can leave it: the record of one repository beside the clone of another under its id.
  cpSync(path.join(REPO_DIR, "payments"), path.join(REPO_DIR, "ledger"), { recursive: true });

  script.push(wiki());
  const job = await ended(enqueue(repoKb("ledger"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.equal(kb("ledger").commitSha, sha);
  assert.ok(existsSync(path.join(REPO_DIR, "ledger", "src", "ledger.js")), "the agent reads the repository the knowledge base names");
  assert.equal(existsSync(path.join(REPO_DIR, "ledger", "src", "app.js")), false);
});

test("a knowledge base gets no token of a connection that was made for another host", async () => {
  // Not something that can be decrypted: a job that reaches for this token fails.
  const stored = (host: string) => connections.create({ provider: "github", host, label: host, username: "someone", tokenEnc: "not-an-encrypted-token", tokenHint: "oken" });
  const remote = makeRemote("vault");
  remote.commit({ "README.md": "# Vault\n" }, "First commit");

  const foreign = stored("other.test");
  kbs.create({ id: "vault", kind: "repo", title: "vault", repoUrl: remote.url, provider: "git", connectionId: foreign.id });
  script.push(wiki());
  const job = await ended(enqueue(kb("vault"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");

  // And the job does reach for the token of a connection that is for its host.
  const own = stored("git.test");
  try {
    const failed = await ended(enqueue(kb("vault"), "generate"));
    assert.equal(failed.status, "failed");
  } finally {
    connections.remove(own.id);
    connections.remove(foreign.id);
  }
});

test("what is not a commit hash is never handed to git as one", async () => {
  const { sha } = await generated("audit");
  const victim = path.join(trees, "victim.txt");
  writeFileSync(victim, "still here");
  const clone = path.join(REPO_DIR, "audit");

  assert.equal(await diffSummary(clone, `--output=${victim}`, sha), null);
  assert.equal(await diffSummary(clone, sha, `--output=${victim}`), null);
  assert.equal(await diffSummary(clone, "HEAD", sha), null);
  assert.equal(readFileSync(victim, "utf8"), "still here");
  assert.deepEqual(await diffSummary(clone, sha, sha.slice(0, 10)), { files: [], commits: [], truncated: false });
});

test("an update calls no model without new commits, and with them hands the agent the old pages and the changes", async () => {
  const { remote, sha } = await generated("billing");
  const first = kb("billing").generatedAt;
  const before = calls.length;

  const idle = await ended(enqueue(kb("billing"), "update"));
  assert.equal(calls.length, before, "nothing changed, so nothing is asked");
  assert.deepEqual([idle.status, idle.costUsd, idle.tokens, idle.numTurns], ["succeeded", 0, null, 0]);
  assert.match(idle.summary ?? "", /already up to date/);
  assert.deepEqual([idle.backend, idle.model, idle.effort], [null, null, null], "and the job names no agent");
  assert.deepEqual([kb("billing").commitSha, kb("billing").generatedAt], [sha, first]);

  // A commit the agent answers with an edit: the wiki is a new version.
  const second = remote.commit({ "src/app.js": "export const routes = ['/orders', '/invoices'];\n" }, "Add the invoices route");
  const seen = { oldPages: false, manifest: true };
  script.push((run) => {
    seen.oldPages = existsSync(path.join(run.writeDir!, "index.md")) && existsSync(path.join(run.writeDir!, "interfaces.md"));
    seen.manifest = existsSync(path.join(run.writeDir!, "kb.json"));
    write(run, "architecture.md", page("Architecture", "How it is built, with invoices"), "Edit");
  });
  const edited = await ended(enqueue(kb("billing"), "update"));
  assert.equal(edited.status, "succeeded", edited.error ?? "");
  assert.deepEqual(seen, { oldPages: true, manifest: false }, "the staging folder starts as a copy of the pages, without the manifest");
  const prompt = calls.at(-1)!.prompt;
  for (const expected of ["src/app.js", "Add the invoices route", sha, second]) assert.ok(prompt.includes(expected), `the prompt names ${expected}`);
  assert.ok(log(edited).includes("Incremental update: 1 changed files, 1 commits"));
  assert.ok(log(edited).includes("Pages in the knowledge base: 3"));
  assert.equal(kb("billing").commitSha, second);
  const afterEdit = kb("billing").generatedAt;
  assert.notEqual(afterEdit, first, "pages changed, so the version stamp moved");
  assert.match(readFileSync(path.join(KB_DIR, "billing", "architecture.md"), "utf8"), /with invoices/);

  // A commit that needs no change to any page: the wiki follows the commit and keeps its version.
  const third = remote.commit({ "docs/notes.txt": "nothing a page is about\n" }, "Add notes");
  script.push(() => {});
  const untouched = await ended(enqueue(kb("billing"), "update"));
  assert.ok(log(untouched).includes("No page needed changes; the knowledge base now tracks the new commit"));
  assert.deepEqual([kb("billing").commitSha, kb("billing").generatedAt, kb("billing").pageCount], [third, afterEdit, 3]);
});

test("an update brings a wiki from before the interface lists up to the current format", async () => {
  const { sha } = await generated("legacy");
  const stamp = kb("legacy").generatedAt;
  // As an older version wrote the page: tables in the text, no lists in the frontmatter.
  writeFileSync(path.join(KB_DIR, "legacy", "interfaces.md"), page("Interfaces", "What it provides and consumes", "| Provides |\n| --- |\n| GET /orders |"));
  script.push((run) => {
    write(run, "interfaces.md", ORDERS_API, "Edit");
    return { text: "Added the lists.", costUsd: 0.1 };
  });

  const job = await ended(enqueue(kb("legacy"), "update"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  const run = calls.at(-1)!;
  assert.match(run.prompt, /provides/);
  assert.equal(run.maxTurns, 60);
  assert.deepEqual(
    log(job).filter((line) => /interface|commits/i.test(line)),
    [
      "No new commits; the interface lists in interfaces.md are missing or invalid and will be written",
      "Interface lists: the agent is adding the provides and consumes lists to interfaces.md (attempt 1)",
      "Edit wiki/interfaces.md",
      "Interface lists are valid: 1 provided, 1 consumed",
      "Interface lists written; the text of the pages is unchanged",
    ],
  );
  assert.deepEqual([job.costUsd, job.summary], [0.1, "Added the lists."]);
  assert.deepEqual([kb("legacy").commitSha, kb("legacy").generatedAt], [sha, stamp], "adding the lists is not a new version of the text");
  assert.equal(JSON.parse(readFileSync(path.join(KB_DIR, "legacy", "kb.json"), "utf8")).interfaces.consumes[0].name, "fastify");
});

test("a job that fails publishes nothing and leaves the pages that were there", async () => {
  // No index.md: the knowledge base would have no entry page.
  makeRemote("empty").commit({ "README.md": "# Empty\n" }, "First commit");
  script.push((run) => write(run, "notes.md", page("Notes", "Only notes")));
  const noIndex = await ended(enqueue(repoKb("empty"), "generate"));
  assert.equal(noIndex.status, "failed");
  assert.match(noIndex.error ?? "", /did not produce index\.md/);
  assert.deepEqual([kb("empty").status, kb("empty").pageCount, kb("empty").lastError], ["failed", 0, noIndex.error]);
  assert.ok(!existsSync(path.join(KB_DIR, "empty")));
  assert.equal(log(noIndex).at(-1), noIndex.error);

  // The agent gives up half-way through a regeneration: the wiki from before stays, with the reason.
  await generated("steady");
  const stamp = kb("steady").generatedAt;
  script.push((run) => {
    write(run, "index.md", page("Half", "A wiki that was never finished"));
    throw new AgentError("The agent ran out of turns before finishing.");
  });
  const gaveUp = await ended(enqueue(kb("steady"), "generate"));
  assert.deepEqual([gaveUp.status, gaveUp.error], ["failed", "The agent ran out of turns before finishing."]);
  assert.deepEqual(
    [kb("steady").status, kb("steady").pageCount, kb("steady").generatedAt, kb("steady").lastError],
    ["ready", 3, stamp, "The agent ran out of turns before finishing."],
  );
  assert.match(readFileSync(path.join(KB_DIR, "steady", "index.md"), "utf8"), /# Orders/);

  // A repository that cannot be fetched fails before the agent is asked anything.
  const before = calls.length;
  const errors = mock.method(console, "error", () => {});
  const unreachable = await ended(enqueue(repoKb("nowhere"), "generate"));
  errors.mock.restore();
  assert.equal(unreachable.status, "failed");
  assert.ok(unreachable.error);
  assert.equal(calls.length, before);
  assert.equal(kb("nowhere").status, "failed");
});

test("broken diagrams and invalid interface lists go back to the agent, on the backend, model and effort the job started with", async () => {
  makeRemote("repairs").commit({ "README.md": "# Repairs\n" }, "First commit");
  const before = calls.length;
  script.push(
    (run) => {
      write(run, "index.md", page("Repairs", "A wiki that needs two repairs", BROKEN_DIAGRAM));
      write(run, "interfaces.md", interfaces("  - kind: queue\n    name: orders.created", "  []"));
      // Settings change while the job is running: the passes that follow must not notice.
      saveSettings({ backend: "opencode", model: "other/model", effort: "max", askModel: "other/ask", askEffort: "min" });
      return { text: "Wrote the wiki.", costUsd: 1, tokens: { input: 1000, output: 100 }, numTurns: 10 };
    },
    (run) => {
      write(run, "interfaces.md", interfaces("  - kind: topic\n    name: orders.created", "  []"), "Edit");
      return { costUsd: 0.25, tokens: { input: 200, output: 20 }, numTurns: 2 };
    },
    (run) => {
      write(run, "index.md", page("Repairs", "A wiki that needed two repairs", VALID_DIAGRAM), "Edit");
      return { costUsd: 0.25, tokens: { input: 50, output: 5 }, numTurns: 1 };
    },
  );
  const job = await ended(enqueue(repoKb("repairs"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");

  const [main, lists, diagram] = calls.slice(before);
  assert.equal(calls.length - before, 3);
  for (const run of [main, lists, diagram]) {
    assert.deepEqual([run.backend, run.model, run.effort], ["claude", "model-a", "high"]);
    assert.equal(run.writeDir, main.writeDir);
  }
  assert.match(lists.prompt, /kind "queue"/, "the agent is told what is wrong with the lists");
  assert.ok(diagram.prompt.includes("A[Start --> B"), "and which diagram does not parse");
  assert.deepEqual([lists.maxTurns, diagram.maxTurns], [60, 60]);
  assert.deepEqual(
    log(job).filter((line) => /^(Interface lists|Diagram|All Mermaid)/.test(line)),
    [
      "Interface lists: 1 problems in interfaces.md, the agent is fixing them (attempt 1)",
      "Interface lists are valid: 1 provided, 0 consumed",
      "Diagram check: 1 failed to parse, the agent is repairing them (attempt 1)",
      "All Mermaid diagrams passed the syntax check",
    ],
  );
  // Every pass is on the bill.
  assert.deepEqual([job.costUsd, job.tokens, job.numTurns], [1.5, { input: 1250, output: 125 }, 13]);
  assert.match(readFileSync(path.join(KB_DIR, "repairs", "index.md"), "utf8"), /A\[Start\] --> B\[End\]/);
});

test("a diagram the agent cannot repair is published as it is after two attempts, and an unknown price makes the total unknown", async () => {
  makeRemote("stubborn").commit({ "README.md": "# Stubborn\n" }, "First commit");
  const before = calls.length;
  script.push(
    (run) => {
      write(run, "index.md", page("Stubborn", "A wiki with a diagram that stays broken", BROKEN_DIAGRAM));
      return { costUsd: 1, tokens: { input: 10, output: 1 } };
    },
    () => ({ costUsd: null, tokens: { input: 10, output: 1 } }),
    () => ({ costUsd: 0.1 }),
  );
  const job = await ended(enqueue(repoKb("stubborn"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.equal(calls.length - before, 3, "the main run and two attempts, not more");
  assert.ok(log(job).includes("Diagrams still failing after repair: 1 (index.md)"));
  assert.deepEqual([job.costUsd, job.tokens, job.numTurns], [null, { input: 20, output: 2 }, 3], "a run without a price is not a run that cost nothing");
  assert.equal(kb("stubborn").pageCount, 1);
});

test("a job records the agent it ran on: the backend, the model the backend named, and the effort as far as anyone says", async () => {
  for (const id of ["named", "unnamed"]) makeRemote(id).commit({ "README.md": `# ${id}\n` }, "First commit");
  // No level is chosen. A harness that names the model's own default does so when the run ends.
  saveSettings({ effort: "" });
  const during: (string | null)[][] = [];
  script.push((run) => {
    const running = jobs.list().find((job) => job.status === "running")!;
    during.push([running.backend, running.model, running.effort]);
    return wiki(ORDERS_API, { effort: "medium" })(run);
  });
  const named = await ended(enqueue(repoKb("named"), "generate"));
  assert.deepEqual(during, [["claude", "model-a", null]], "while the job runs, its backend and model are already there");
  assert.deepEqual([named.backend, named.model, named.effort], ["claude", "model-a", "medium"]);
  assert.ok(log(named).includes("Agent started (model model-a)"));

  // A harness that never names it leaves the level out; a level is not guessed.
  script.push(wiki());
  const unnamed = await ended(enqueue(repoKb("unnamed"), "generate"));
  assert.deepEqual([unnamed.backend, unnamed.model, unnamed.effort], ["claude", "model-a", null]);

  // A job that is started again shows the agent of its last start, not of the one before.
  saveSettings({ model: "model-b", effort: "low" });
  script.push(wiki());
  const again = await ended(enqueue(kb("named"), "generate"));
  assert.deepEqual([again.backend, again.model, again.effort], ["claude", "model-b", "low"]);

  // With nothing chosen for knowledge bases, the backend's default writes them: what is chosen for
  // Ask is not a fallback.
  saveSettings({ model: "", effort: "" });
  script.push(wiki());
  const byDefault = await ended(enqueue(kb("named"), "generate"));
  assert.deepEqual([calls.at(-1)!.model, calls.at(-1)!.effort], [null, null]);
  assert.deepEqual([byDefault.backend, byDefault.model, byDefault.effort], ["claude", "the-default", null]);

  // Jobs from before the agent was recorded have it only in their log.
  const old = ["Agent started (model claude-old-1, xhigh effort)", "Agent started (model provider/some model)", "Fetching repository acme/nothing"].map((line) => {
    const job = jobs.create("named", "named", "generate");
    jobs.addEvent(job.id, { kind: "info", message: "Job queued" });
    jobs.addEvent(job.id, { kind: "info", message: line });
    jobs.setStatus(job.id, "succeeded");
    return job.id;
  });
  recordAgentOfOldJobs();
  assert.deepEqual(
    old.map((id) => (({ backend, model, effort }) => [backend, model, effort])(jobs.get(id)!)),
    [
      [null, "claude-old-1", "xhigh"],
      [null, "provider/some model", null],
      [null, null, null],
    ],
    "the log says the model and the level, not the backend",
  );
  assert.deepEqual([jobs.get(again.id)!.model, jobs.get(again.id)!.effort], ["model-b", "low"], "a job that has its agent keeps it");
});

test("jobs wait for a free slot, one job per knowledge base, and a queued or a running job can be cancelled", async () => {
  saveSettings({ maxConcurrentJobs: 1 });
  for (const id of ["slot-a", "slot-b", "slot-c"]) makeRemote(id).commit({ "README.md": `# ${id}\n` }, "First commit");
  const before = calls.length;
  const first = held();
  const third = held();
  script.push(first.step, third.step);

  const a = enqueue(repoKb("slot-a"), "generate");
  const b = enqueue(repoKb("slot-b"), "generate");
  const c = enqueue(repoKb("slot-c"), "generate");
  await until(() => calls.length === before + 1, "the first job to reach the agent");
  assert.deepEqual([a, b, c].map((job) => jobs.get(job.id)!.status), ["running", "queued", "queued"]);
  assert.deepEqual([kb("slot-a").status, kb("slot-b").status], ["generating", "queued"]);
  assert.equal(enqueue(kb("slot-b"), "update").id, b.id, "a knowledge base with a job under way gets no second one");
  assert.equal(enqueue(kb("slot-a"), "update").id, a.id);

  // A queued job ends at once, and the agent never hears of it.
  assert.equal(cancel(b.id), true);
  assert.deepEqual([jobs.get(b.id)!.status, jobs.get(b.id)!.error], ["cancelled", "Cancelled by user"]);
  assert.deepEqual([kb("slot-b").status, kb("slot-b").activeJobId], ["failed", null], "it has no pages, so it is not ready");
  assert.equal(cancel(b.id), false, "there is nothing left to cancel");
  assert.equal(cancel("no-such-job"), false);

  // The slot goes to the next job in the queue when the first one ends.
  first.release();
  assert.equal((await ended(a)).status, "succeeded");
  await until(() => calls.length === before + 2, "the third job to reach the agent");
  assert.equal(calls.at(-1)!.cwd, path.join(REPO_DIR, "slot-c"));

  // A running job ends when its agent has stopped.
  assert.equal(cancel(c.id), true);
  const stopped = await ended(c);
  assert.deepEqual([stopped.status, stopped.error], ["cancelled", "Cancelled by user"]);
  assert.ok(log(stopped).includes("Stop requested; waiting for the agent to shut down"));
  assert.ok(!existsSync(path.join(KB_DIR, "slot-c")));

  // Cancelling a regeneration is not a failure of the pages that are there.
  const again = held();
  script.push(again.step);
  const regeneration = enqueue(kb("slot-a"), "generate");
  await until(() => calls.length === before + 3, "the regeneration to reach the agent");
  cancel(regeneration.id);
  assert.equal((await ended(regeneration)).status, "cancelled");
  assert.deepEqual([kb("slot-a").status, kb("slot-a").pageCount, kb("slot-a").lastError], ["ready", 3, null]);
});

test("a system is composed from the published wikis and remembers which version of each it read", async () => {
  await generated("shop-api");
  await generated("shop-web", interfaces("  []", "  - kind: http-endpoint\n    name: GET /orders"));
  const ref = (id: string) => ({ id, title: id, kind: "repo" as const, generatedAt: null, commitSha: kb(id).commitSha });
  kbs.create({ id: "shop", kind: "system", title: "Shop", sources: [ref("shop-api"), ref("shop-web")], template: DEFAULT_TEMPLATE });
  script.push((run) => {
    write(run, "index.md", page("Shop", "How the shop's parts work together"));
    write(run, "integration.md", page("Integration", "Who calls whom"));
    return { text: "Composed.", costUsd: 0.75, numTurns: 5 };
  });

  const job = await ended(enqueue(kb("shop"), "compose"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  const run = calls.at(-1)!;
  assert.equal(run.cwd, KB_DIR, "the agent reads the wikis, not the repositories");
  assert.deepEqual([run.writeDir, run.maxTurns], [path.join(STAGING_DIR, job.id), 300]);
  assert.match(run.prompt, /`shop-web` consumes http-endpoint "GET \/orders", provided by `shop-api`/, "the interface lists are joined for the agent");

  const shop = kb("shop");
  assert.deepEqual(
    shop.sources.map(({ id, generatedAt, commitSha }) => ({ id, generatedAt, commitSha })),
    ["shop-api", "shop-web"].map((id) => ({ id, generatedAt: kb(id).generatedAt, commitSha: kb(id).commitSha })),
  );
  assert.deepEqual([shop.status, shop.pageCount, shop.stale, shop.description], ["ready", 2, false, "How the shop's parts work together"]);
  await until(() => /## Systems[\s\S]*shop\/index\.md[\s\S]*Repositories: `shop-api\/`, `shop-web\/`/.test(readFileSync(path.join(KB_DIR, "CATALOG.md"), "utf8")), "the system in the catalog");

  // A source that is generated again makes the system stale.
  script.push(wiki());
  assert.equal((await ended(enqueue(kb("shop-api"), "generate"))).status, "succeeded");
  assert.equal(kb("shop").stale, true);

  // With fewer than two sources that have pages there is nothing to compose.
  const before = calls.length;
  kbs.create({ id: "lonely", kind: "system", title: "Lonely", sources: [ref("shop-api"), { ...ref("shop-api"), id: "never-generated" }], template: DEFAULT_TEMPLATE });
  const refused = await ended(enqueue(kb("lonely"), "compose"));
  assert.equal(refused.status, "failed");
  assert.match(refused.error ?? "", /at least two ready source/);
  assert.equal(calls.length, before);
});

test("the agent is told what the user said about a repository, and never its own summary as the user's words", async () => {
  // Nothing was said: the prompt has no such section, also after the summary of index.md became the description.
  const plain = await generated("silent");
  assert.doesNotMatch(calls.at(-1)!.prompt, /What the user told you/);
  assert.equal(kb("silent").description, "The service that takes orders");
  plain.remote.commit({ "src/more.js": "export const more = 1;\n" }, "Second commit");
  script.push(() => ({ text: "Nothing to change." }));
  assert.equal((await ended(enqueue(kb("silent"), "update"))).status, "succeeded");
  assert.doesNotMatch(calls.at(-1)!.prompt, /What the user told you|The service that takes orders/);

  // Something was said: a generation and an update both carry it, and it stays the user's after publishing.
  const remote = makeRemote("told");
  remote.commit({ "README.md": "# told\n" }, "First commit");
  kbs.create({ id: "told", kind: "repo", title: "told", repoUrl: remote.url, provider: "git", context: "The billing backend of ACME.", focus: "Every role and permission." });
  script.push(wiki());
  assert.equal((await ended(enqueue(kb("told"), "generate"))).status, "succeeded");
  const generation = calls.at(-1)!.prompt;
  assert.match(generation, /What this repository is, in the user's words:\n\nThe billing backend of ACME\./);
  assert.match(generation, /What the user wants emphasised:\n\nEvery role and permission\./);
  assert.match(generation, /the lists in `interfaces\.md` stay complete/, "an emphasis may not shorten what the graph is built on");
  assert.ok(generation.indexOf("What the user told you") < generation.indexOf("What the wiki contains"));
  assert.deepEqual([kb("told").context, kb("told").focus, kb("told").description], ["The billing backend of ACME.", "Every role and permission.", "The service that takes orders"]);

  remote.commit({ "src/roles.js": "export const roles = [];\n" }, "Second commit");
  script.push(() => ({ text: "Nothing to change." }));
  assert.equal((await ended(enqueue(kb("told"), "update"))).status, "succeeded");
  const update = calls.at(-1)!.prompt;
  assert.match(update, /^Update an existing knowledge base/);
  assert.match(update, /The billing backend of ACME\./);
  assert.match(update, /Every role and permission\.[\s\S]*Do not rewrite an unaffected page for the sake of the emphasis\./);

  // A system: its own summary is not handed back as what the user said, and what the user said of a source is.
  const ref = (id: string) => ({ id, title: id, kind: "repo" as const, generatedAt: null, commitSha: kb(id).commitSha });
  kbs.create({ id: "acme", kind: "system", title: "ACME", sources: [ref("silent"), ref("told")], template: DEFAULT_TEMPLATE });
  const composed: Step = (run) => {
    write(run, "index.md", page("ACME", "How the parts of ACME work together"));
    write(run, "integration.md", page("Integration", "Who calls whom"));
  };
  script.push(composed, composed);
  assert.equal((await ended(enqueue(kb("acme"), "compose"))).status, "succeeded");
  assert.match(calls.at(-1)!.prompt, /The user's note on it: The billing backend of ACME\./);
  assert.equal(kb("acme").description, "How the parts of ACME work together");
  kbs.update("acme", { context: "Everything ACME bills with." });
  assert.equal((await ended(enqueue(kb("acme"), "compose"))).status, "succeeded");
  assert.match(calls.at(-1)!.prompt, /in the user's words: Everything ACME bills with\./);
  assert.doesNotMatch(calls.at(-1)!.prompt, /in the user's words: How the parts/);
});

test("after a restart a queued job stays queued and an interrupted one starts again, but not for ever", async () => {
  for (const id of ["waiting", "interrupted", "unlucky"]) makeRemote(id).commit({ "README.md": `# ${id}\n` }, "First commit");
  // What a server process leaves in the database when it is stopped: a job in the queue, …
  const waiting = jobs.create(repoKb("waiting").id, "waiting", "generate");
  kbs.update("waiting", { status: "queued" });
  // … a job in the middle of its first run, with a half-written wiki, …
  const interrupted = jobs.create(repoKb("interrupted").id, "interrupted", "generate");
  jobs.setStatus(interrupted.id, "running");
  kbs.update("interrupted", { status: "generating" });
  mkdirSync(path.join(STAGING_DIR, interrupted.id), { recursive: true });
  writeFileSync(path.join(STAGING_DIR, interrupted.id, "half.md"), page("Half", "Written before the server stopped"));
  // … a job that was running every time the server stopped, …
  const unlucky = jobs.create(repoKb("unlucky").id, "unlucky", "generate");
  for (let start = 0; start < MAX_STARTS; start++) jobs.setStatus(unlucky.id, "running");
  kbs.update("unlucky", { status: "generating" });
  // … a job whose knowledge base is gone, and the staging folder of a job nobody knows.
  const orphan = jobs.create("deleted-kb", "deleted", "generate");
  mkdirSync(path.join(STAGING_DIR, "left-behind"), { recursive: true });

  const before = calls.length;
  script.push(wiki(), wiki());
  resumeInterrupted();
  assert.ok(!existsSync(path.join(STAGING_DIR, "left-behind")), "staging folders of the old process are removed");
  assert.deepEqual([waiting, interrupted].map((job) => jobs.get(job.id)!.status), ["queued", "queued"]);
  assert.deepEqual([kb("waiting").status, kb("interrupted").status], ["queued", "queued"]);

  const [first, second] = [await ended(waiting), await ended(interrupted)];
  assert.deepEqual([first.status, second.status], ["succeeded", "succeeded"], `${first.error} ${second.error}`);
  assert.equal(calls.length, before + 2);
  assert.equal(log(first)[0], "The server was restarted. The job is still in the queue");
  assert.equal(log(second)[0], "The server was restarted while the job was running. The job is back in the queue and starts again from the beginning");
  assert.deepEqual([kb("waiting").status, kb("interrupted").status, kb("interrupted").pageCount], ["ready", "ready", 3]);
  assert.ok(!existsSync(path.join(KB_DIR, "interrupted", "half.md")), "nothing of the interrupted run is published");

  const third = jobs.get(unlucky.id)!;
  assert.equal(third.status, "failed");
  assert.match(third.error ?? "", new RegExp(`${MAX_STARTS} times in a row`));
  assert.deepEqual([kb("unlucky").status, kb("unlucky").lastError], ["failed", third.error]);
  assert.deepEqual([jobs.get(orphan.id)!.status, jobs.get(orphan.id)!.error], ["failed", "The knowledge base of this job no longer exists."]);

  // A job that was interrupted before is still started again while it has starts left.
  const twice = jobs.create(repoKb("interrupted-twice", "https://git.test/acme/interrupted").id, "interrupted-twice", "generate");
  for (let start = 0; start < MAX_STARTS - 1; start++) jobs.setStatus(twice.id, "running");
  script.push(wiki());
  resumeInterrupted();
  assert.equal((await ended(twice)).status, "succeeded");
  assert.equal(script.length, 0, "every scripted run was used");
});

// ------------------------------------------------------ large repositories

/** The files of a repository with `modules` build modules of `each` source files. */
const monorepo = (modules: string[], each: number) =>
  Object.fromEntries([
    ["README.md", "# Monorepo\n"],
    ...modules.flatMap((name) => Array.from({ length: each }, (_, i) => [`${name}/src/main/java/org/acme/${name}/Type${i}.java`, `class Type${i} {}\n`])),
  ]);
const FIVE = ["core", "http", "router", "data", "cli"];

const modulePage = (name: string, body = "Text.") => `---\ntitle: ${name}\nsummary: The ${name} module\nsources:\n  - ${name}\n---\n\n# ${name}\n\n${body}\n`;

/** Opens `n` files of a module, as the agent would before writing about it. */
function open(run: AgentRun, name: string, n: number) {
  for (let i = 0; i < n; i++) run.onEvent({ type: "tool", tool: "Read", path: path.join(run.cwd, name, "src", "main", "java", "org", "acme", name, `Type${i}.java`), pattern: null });
}

const thoroughKb = (id: string) => kbs.create({ id, kind: "repo", title: id, repoUrl: `https://git.test/acme/${id}`, provider: "git", depth: "thorough" });

/** The coverage summary next to the published pages. */
const coverage = (id: string) => JSON.parse(readFileSync(path.join(KB_DIR, id, "kb.json"), "utf8")).coverage;
const unit = (id: string, name: string) => coverage(id).units.find((u: { path: string }) => u.path === name);

const coverageLog = (job: Job) => log(job).filter((line) => /Large repository|Coverage|accounted|Cited|Source files opened|deepened/.test(line));

test("a small repository is written with the prompt it always had, whatever depth is asked for", async () => {
  const remote = makeRemote("small");
  remote.commit({ "README.md": "# small\n", "src/app.js": "export const routes = ['/orders'];\n" }, "First commit");
  script.push(wiki());
  const job = await ended(enqueue(thoroughKb("small"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  const run = calls.at(-1)!;
  assert.match(run.prompt, /a large service or monorepo up to about 15/);
  assert.doesNotMatch(run.prompt, /Where the source code is|Coverage|When the wiki is complete/);
  assert.deepEqual(coverageLog(job), ["Source files opened: 0 of 1"]);
  assert.deepEqual(coverage("small"), { commit: kb("small").commitSha, depth: "overview", large: false, sourceFiles: 1, filesRead: 0, units: [] });
});

test("a large repository is an overview unless the thorough depth is asked for, and its summary says what the pages leave out", async () => {
  const remote = makeRemote("wide");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push((run) => {
    open(run, "core", 5);
    wiki()(run);
    write(run, "components/core.md", modulePage("core"));
    write(run, "components/http.md", modulePage("http"));
  });
  const job = await ended(enqueue(repoKb("wide"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.equal(kb("wide").depth, "overview");
  const run = calls.at(-1)!;
  assert.match(run.prompt, /a large service or monorepo up to about 15/, "the prompt of an overview is the one a small repository gets");
  assert.doesNotMatch(run.prompt, /Where the source code is|When the wiki is complete/);
  assert.deepEqual(coverageLog(job), ["Source files opened: 5 of 250"], "no coverage round: nothing was asked to be thorough");
  const summary = coverage("wide");
  assert.deepEqual(
    (({ depth, large, sourceFiles, filesRead }) => ({ depth, large, sourceFiles, filesRead }))(summary),
    { depth: "overview", large: true, sourceFiles: 250, filesRead: 5 },
  );
  assert.deepEqual(unit("wide", "core"), { path: "core", files: 50, read: 5, page: "components/core.md", mentioned: false, fromListing: false });
  assert.deepEqual(unit("wide", "http"), { path: "http", files: 50, read: 0, page: "components/http.md", mentioned: false, fromListing: true });
  assert.deepEqual(unit("wide", "data"), { path: "data", files: 50, read: 0, page: null, mentioned: false, fromListing: false });
});

test("a large repository at the thorough depth is written to the count of its source, and what the wiki leaves out goes back to the agent once", async () => {
  const remote = makeRemote("platform");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push(
    (run) => {
      // Two modules read and written, one written from its listing, two forgotten.
      open(run, "core", 5);
      open(run, "http", 5);
      wiki()(run);
      write(run, "architecture.md", page("Architecture", "How it is built", "## Coverage\n\n| Path | What it is | Page or reason |\n| --- | --- | --- |\n| `cli` | Command line | build tooling |"));
      write(run, "components/core.md", modulePage("core", "See `org/acme/core/Type1.java:1`."));
      write(run, "components/http.md", modulePage("http"));
      write(run, "components/router.md", modulePage("router"));
      return { text: "Wrote the wiki.", numTurns: 100, costUsd: 3 };
    },
    (run) => {
      open(run, "router", 3);
      open(run, "data", 3);
      write(run, "components/router.md", modulePage("router", "Routes are matched in order."), "Edit");
      write(run, "components/data.md", modulePage("data"));
      return { text: "Completed two pages.", numTurns: 40, costUsd: 1 };
    },
  );
  const job = await ended(enqueue(thoroughKb("platform"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");

  const [first, repair] = calls.slice(-2);
  assert.equal(first.maxTurns, 400);
  assert.match(first.prompt, /This one is large/);
  assert.doesNotMatch(first.prompt, /up to about 15/);
  assert.match(first.prompt, /## Where the source code is[\s\S]*\| core \| 50 \| 20\.0% \|[\s\S]*## How to work/, "the table of its directories is in the prompt");
  assert.match(first.prompt, /## When the wiki is complete/);

  assert.deepEqual([repair.maxTurns, repair.cwd, repair.writeDir], [400, first.cwd, first.writeDir], "the repair reads the clone and writes into the same staging folder");
  assert.match(repair.prompt, /- data \(50 source files\)/, "a large directory without a page is named");
  assert.doesNotMatch(repair.prompt, /- cli \(/, "one that architecture.md gives a reason for is not");
  assert.match(repair.prompt, /- components\/router\.md, about router \(50 source files; 0 opened, read at least 3\)/, "and so is a page written without its code, with how much of it to read");
  assert.doesNotMatch(repair.prompt, /components\/(core|http)\.md/);

  assert.deepEqual(coverageLog(job), [
    "Large repository: 250 source files, 5 directories large enough to be accounted for",
    "Coverage check: 1 large directory without a page, 1 page written with little of the code opened; the agent is completing them",
    "Every large directory of the source is accounted for, and its page was written from the code",
    "Cited paths: 1 rewritten from the repository root, 0 name no file of this commit",
    "Source files opened: 16 of 250 (11 files of any kind before the coverage check, 17 after)",
  ]);
  assert.deepEqual([job.numTurns, job.costUsd], [140, 4], "what the repair consumed is part of the job");
  assert.equal(kb("platform").pageCount, 7);
  assert.match(readFileSync(path.join(KB_DIR, "platform", "components", "core.md"), "utf8"), /See `core\/src\/main\/java\/org\/acme\/core\/Type1\.java:1`\./);
  assert.deepEqual([coverage("platform").depth, coverage("platform").filesRead], ["thorough", 16]);
  assert.deepEqual(unit("platform", "cli"), { path: "cli", files: 50, read: 0, page: null, mentioned: true, fromListing: false });
  assert.deepEqual(unit("platform", "router"), { path: "router", files: 50, read: 3, page: "components/router.md", mentioned: false, fromListing: false });
});

test("a thorough wiki that still leaves parts out after the repair is published, and its log says what is missing", async () => {
  const remote = makeRemote("sprawl");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push(wiki(), () => ({ text: "Could not do more." }));
  const job = await ended(enqueue(thoroughKb("sprawl"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.ok(log(job).includes("Coverage after the check: 5 large directories without a page, 0 pages written with little of the code opened"));
  assert.equal(kb("sprawl").pageCount, 3);
});

test("an overview is deepened where it is: the pages stay, and only what the count finds goes to the agent", async () => {
  const remote = makeRemote("grown");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push((run) => {
    open(run, "core", 5);
    wiki()(run);
    write(run, "components/core.md", modulePage("core", "The core, as first written."));
    write(run, "components/http.md", modulePage("http"));
  });
  assert.equal((await ended(enqueue(repoKb("grown"), "generate"))).status, "succeeded");
  const stamp = kb("grown").generatedAt;

  // Deepening is a job of its own. With no new commit it is one run, and it is the one that deepens.
  script.push((run) => {
    assert.ok(existsSync(path.join(run.writeDir!, "components", "core.md")), "the run starts from the published pages");
    open(run, "http", 3);
    open(run, "router", 3);
    write(run, "components/http.md", modulePage("http", "Read from the code now."), "Edit");
    write(run, "components/router.md", modulePage("router"));
    return { text: "Deepened.", costUsd: 2 };
  });
  const before = calls.length;
  const job = await ended(enqueue(kb("grown"), "deepen"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.equal(calls.length - before, 1, "no run that writes the wiki again");
  const run = calls.at(-1)!;
  assert.equal(run.maxTurns, 400);
  assert.match(run.prompt, /- components\/http\.md, about http \(50 source files; 0 opened, read at least 3\)/);
  assert.match(run.prompt, /- router \(50 source files\)/);
  assert.doesNotMatch(run.prompt, /components\/core\.md/, "a page whose code was read when it was written is left alone");
  assert.deepEqual(coverageLog(job), [
    "No new commits; the knowledge base is deepened as it is",
    "Large repository: 250 source files, 5 directories large enough to be accounted for",
    "Coverage check: 3 large directories without a page, 1 page written with little of the code opened; the agent is completing them",
    "Coverage after the check: 2 large directories without a page, 0 pages written with little of the code opened",
    "Source files opened: 6 of 250",
  ]);
  assert.match(readFileSync(path.join(KB_DIR, "grown", "components", "core.md"), "utf8"), /The core, as first written\./);
  assert.deepEqual([coverage("grown").depth, coverage("grown").filesRead, unit("grown", "core").read], ["thorough", 11, 5], "what was read for the pages that stayed still counts");
  assert.notEqual(kb("grown").generatedAt, stamp, "the pages changed, so the systems built on them are stale");
  assert.deepEqual([job.costUsd, job.summary], [2, "Deepened."]);
  assert.equal(kb("grown").depth, "thorough", "deepened to the end, it is a thorough wiki from here on: a regeneration writes it so again");

  // An update never deepens: without a commit it has nothing to do, and with one it revises what the change concerns.
  const idle = await ended(enqueue(kb("grown"), "update"));
  assert.ok(log(idle).includes("No new commits since the knowledge base was generated"));
  remote.commit({ "core/src/main/java/org/acme/core/Type0.java": "class Type0 { int changed; }\n" }, "Change a type");
  script.push(() => ({ text: "Nothing to change." }));
  const update = await ended(enqueue(kb("grown"), "update"));
  assert.equal(update.status, "succeeded", update.error ?? "");
  assert.match(calls.at(-1)!.prompt, /Update an existing knowledge base[\s\S]*This one is large/);
  assert.ok(!log(update).some((line) => /Coverage/.test(line)), "an update of a thorough wiki touches the pages a change concerns: no coverage round");
  assert.equal(coverage("grown").depth, "thorough");
});

test("a wiki from before the coverage summary was kept gets one on its next update, from the log of the jobs that wrote it", async () => {
  const remote = makeRemote("legacy-large");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push((run) => {
    open(run, "core", 5);
    wiki()(run);
    write(run, "components/core.md", modulePage("core"));
  });
  assert.equal((await ended(enqueue(repoKb("legacy-large"), "generate"))).status, "succeeded");
  // As an older version left it: a manifest without the summary.
  const manifest = path.join(KB_DIR, "legacy-large", "kb.json");
  const { coverage: _dropped, ...old } = JSON.parse(readFileSync(manifest, "utf8"));
  writeFileSync(manifest, JSON.stringify(old));
  const stamp = kb("legacy-large").generatedAt;

  const before = calls.length;
  const job = await ended(enqueue(kb("legacy-large"), "update"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.equal(calls.length, before, "no model is asked");
  assert.ok(log(job).includes("The summary of what the pages cover was written; the pages are unchanged"));
  assert.deepEqual(
    (({ depth, large, filesRead }) => ({ depth, large, filesRead }))(coverage("legacy-large")),
    { depth: "overview", large: true, filesRead: 5 },
  );
  assert.deepEqual(unit("legacy-large", "core"), { path: "core", files: 50, read: 5, page: "components/core.md", mentioned: false, fromListing: false });
  assert.equal(kb("legacy-large").generatedAt, stamp, "the pages did not change, so nothing built on them is stale");
});

test("a knowledge base can follow a tag: it is written from the tagged commit, and the next job finds the clone again", async () => {
  const remote = makeRemote("released");
  const tagged = remote.commit({ "README.md": "# released\n", "src/app.js": "export const version = 1;\n" }, "Release 1");
  git(path.join(trees, "released"), "tag", "v1.0.0");
  git(path.join(trees, "released"), "push", "-q", "origin", "v1.0.0");
  remote.commit({ "src/app.js": "export const version = 2;\n" }, "Work after the release");

  script.push(wiki());
  const created = kbs.create({ id: "released", kind: "repo", title: "released", repoUrl: "https://git.test/acme/released", provider: "git", branch: "v1.0.0" });
  const job = await ended(enqueue(created, "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.deepEqual([kb("released").commitSha, kb("released").branch], [tagged, "v1.0.0"], "the name it was given, not the HEAD git calls a checkout on no branch");

  // The clone is on no branch; the next job fetches the tag by its name and finds nothing new.
  const again = await ended(enqueue(kb("released"), "update"));
  assert.equal(again.status, "succeeded", again.error ?? "");
  assert.ok(log(again).includes("No new commits since the knowledge base was generated"));
  assert.ok(log(again).some((line) => line.startsWith("Clone updated: branch v1.0.0")), "the clone is kept, not made again");
  assert.deepEqual([kb("released").commitSha, kb("released").branch], [tagged, "v1.0.0"]);
});

test("a coverage round that runs out of turns keeps what was written, and the wiki is not called thorough", async () => {
  const remote = makeRemote("endless");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push(
    (run) => {
      open(run, "core", 5);
      wiki()(run);
      write(run, "components/core.md", modulePage("core"));
      return { text: "Wrote the wiki.", costUsd: 3 };
    },
    (run) => {
      write(run, "components/http.md", modulePage("http"));
      throw new AgentError("The agent ran out of turns before finishing.");
    },
  );
  const job = await ended(enqueue(thoroughKb("endless"), "generate"));
  assert.equal(job.status, "succeeded", job.error ?? "the pages that were paid for are published");
  assert.ok(log(job).includes("The coverage check did not finish (The agent ran out of turns before finishing.); what was written so far is kept"));
  assert.equal(kb("endless").pageCount, 5, "the page the round got to is there");
  assert.equal(coverage("endless").depth, "overview", "so that deepening it is still on offer");
  assert.equal(job.costUsd, 3);
});

test("a deepening that does not finish changes no depth, and the update after it is an update", async () => {
  const remote = makeRemote("stalled");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push(wiki());
  assert.equal((await ended(enqueue(repoKb("stalled"), "generate"))).status, "succeeded");

  script.push(() => {
    throw new AgentError("The model provider is not reachable.");
  });
  const job = await ended(enqueue(kb("stalled"), "deepen"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.deepEqual([kb("stalled").depth, coverage("stalled").depth], ["overview", "overview"]);

  // Nothing stored asks for the expensive round again: the next update finds no commit and calls no model.
  const before = calls.length;
  const update = await ended(enqueue(kb("stalled"), "update"));
  assert.ok(log(update).includes("No new commits since the knowledge base was generated"));
  assert.equal(calls.length, before);

  // A cancelled one fails as any cancelled job does, and leaves the depth alone too.
  const waiting = held(() => ({}));
  script.push(waiting.step);
  const cancelled = enqueue(kb("stalled"), "deepen");
  await until(() => calls.length > before, "the deepening run to start");
  cancel(cancelled.id);
  assert.equal((await ended(cancelled)).status, "cancelled");
  assert.equal(kb("stalled").depth, "overview");
});

test("an update leaves the pages it did not write as they are, and the count of what was read for them", async () => {
  const remote = makeRemote("settled");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push((run) => {
    open(run, "core", 5);
    wiki()(run);
    write(run, "components/core.md", modulePage("core"));
    write(run, "components/http.md", modulePage("http"));
  });
  assert.equal((await ended(enqueue(repoKb("settled"), "generate"))).status, "succeeded");
  // As an older version left a page: a citation that is not from the root of the repository.
  const untouched = path.join(KB_DIR, "settled", "components", "http.md");
  writeFileSync(untouched, modulePage("http", "See `org/acme/http/Type1.java`."));

  remote.commit({ "core/src/main/java/org/acme/core/Type0.java": "class Type0 { int changed; }\n" }, "Change a type");
  script.push((run) => {
    // The same files are opened again, as an update of the same page does.
    open(run, "core", 3);
    write(run, "components/core.md", modulePage("core", "Now see `org/acme/core/Type2.java`."), "Edit");
  });
  const job = await ended(enqueue(kb("settled"), "update"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.match(readFileSync(path.join(KB_DIR, "settled", "components", "core.md"), "utf8"), /Now see `core\/src\/main\/java\/org\/acme\/core\/Type2\.java`\./, "the page it wrote is put right");
  assert.match(readFileSync(untouched, "utf8"), /See `org\/acme\/http\/Type1\.java`\./, "the one it left is left");
  assert.deepEqual([unit("settled", "core").read, coverage("settled").filesRead], [5, 5], "opening the same files again adds nothing to what was read for the page");
  assert.ok(log(job).includes("Source files opened: 3 of 250"), "what the update itself opened is in its log");
});

test("the first update of a wiki from before the summary counts what its earlier jobs read", async () => {
  const remote = makeRemote("legacy-moved");
  remote.commit(monorepo(FIVE, 50), "First commit");
  script.push((run) => {
    open(run, "core", 5);
    wiki()(run);
    write(run, "components/core.md", modulePage("core"));
  });
  assert.equal((await ended(enqueue(repoKb("legacy-moved"), "generate"))).status, "succeeded");
  const manifest = path.join(KB_DIR, "legacy-moved", "kb.json");
  const { coverage: _dropped, ...old } = JSON.parse(readFileSync(manifest, "utf8"));
  writeFileSync(manifest, JSON.stringify(old));

  remote.commit({ "http/src/main/java/org/acme/http/Type0.java": "class Type0 { int changed; }\n" }, "Change a type");
  script.push((run) => {
    run.onEvent({ type: "tool", tool: "Read", path: path.join(run.cwd, "http", "src", "main", "java", "org", "acme", "http", "Type0.java"), pattern: null });
    return { text: "Nothing to change." };
  });
  const job = await ended(enqueue(kb("legacy-moved"), "update"));
  assert.equal(job.status, "succeeded", job.error ?? "");
  assert.deepEqual(unit("legacy-moved", "core"), { path: "core", files: 50, read: 5, page: "components/core.md", mentioned: false, fromListing: false }, "not one file, which is all this update opened");
  assert.equal(coverage("legacy-moved").filesRead, 6);
});
