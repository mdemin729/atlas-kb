import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { BACKUP_FORMAT_VERSION, createBackup, restoreBackup, type BackupManifest } from "../server/backup.ts";
import { DATA_DIR, KB_DIR, REPO_DIR } from "../server/config.ts";
import { archive, chats, connections, db, getSettings, jobs, kbs, saveSettings, sessions, users } from "../server/db.ts";
import { kbDir, listPages, writeManifest } from "../server/kb.ts";
import { search } from "../server/search.ts";

// A backup is worth what its restore is worth, so every case here restores one: into the
// installation it was made of, after that installation has changed. No server runs and no model
// is called; the state is put there as the jobs and the chats would leave it.

const out = mkdtempSync(path.join(os.tmpdir(), "atlas-backups-"));
after(() => rmSync(out, { recursive: true, force: true, maxRetries: 3 }));

const connection = connections.create({ provider: "github", host: "git.test", label: "test", username: "someone", tokenEnc: "not-a-token", tokenHint: "oken" });

const page = (title: string, body: string) => `---\ntitle: ${title}\nsummary: ${title} in one line\n---\n\n# ${title}\n\n${body}\n`;

async function publish(id: string, generatedAt: string, pages: Record<string, string>) {
  for (const [file, content] of Object.entries(pages)) {
    mkdirSync(path.dirname(path.join(kbDir(id), file)), { recursive: true });
    writeFileSync(path.join(kbDir(id), file), content);
  }
  kbs.update(id, { status: "ready", pageCount: Object.keys(pages).length, generatedAt, commitSha: "c0ffee1" });
  await writeManifest(kbs.get(id)!, await listPages(kbDir(id)));
}

/** An installation with a repository, a system composed from it, a knowledge base still being generated, jobs and chats. */
async function seed() {
  archive.restore({});
  for (const dir of [KB_DIR, REPO_DIR]) {
    for (const entry of readdirSync(dir)) rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
  saveSettings({ backend: "claude", model: "model-of-claude", effort: "high", maxConcurrentJobs: 3 });
  saveSettings({ backend: "adk", model: "model-of-adk" });

  kbs.create({
    id: "orders",
    kind: "repo",
    title: "orders",
    repoUrl: "https://git.test/acme/orders",
    provider: "github",
    connectionId: connection.id,
    branch: "main",
    context: "The checkout backend of the shop.",
    focus: "The payment states.",
    depth: "thorough",
  });
  await publish("orders", "2026-01-02T03:04:05.000Z", {
    "index.md": page("Orders", "The service that takes an order through checkout."),
    "components/api.md": page("API", "Endpoints of the orders service."),
  });
  kbs.create({
    id: "shop",
    kind: "system",
    title: "Shop",
    template: "c4",
    sources: [{ id: "orders", title: "orders", kind: "repo", generatedAt: "2026-01-02T03:04:05.000Z", commitSha: "c0ffee1" }],
  });
  await publish("shop", "2026-01-03T00:00:00.000Z", { "index.md": page("Shop", "How the shop works."), "integration.md": page("Integration", "Who calls whom.") });

  kbs.create({ id: "billing", kind: "repo", title: "billing", repoUrl: "https://git.test/acme/billing" });
  kbs.update("billing", { status: "generating" });
  const running = jobs.create("billing", "billing", "generate");
  jobs.setStatus(running.id, "running");
  const queued = jobs.create("shop", "Shop", "compose");
  const done = jobs.create("orders", "orders", "generate");
  jobs.setStatus(done.id, "running");
  jobs.addEvent(done.id, { kind: "info", message: "Cloned the repository" });
  jobs.addEvent(done.id, { kind: "done", message: "Done" });
  jobs.setStatus(done.id, "succeeded", { costUsd: 1.25, tokens: { input: 10, output: 20 }, numTurns: 7, summary: "Two pages" });
  jobs.setAgent(done.id, { backend: "claude", model: "model-of-claude", effort: "high" });

  const ofClaude = chats.create(["orders"], "model-of-claude", "claude", "high");
  chats.update(ofClaude.id, { title: "About orders", sessionId: "a-session-of-the-harness", backend: "claude" });
  chats.addMessage(ofClaude.id, { role: "user", content: "What does checkout do?" });
  chats.addMessage(ofClaude.id, { role: "assistant", content: "It takes an order.", steps: [], costUsd: 0.01, model: "model-of-claude" });
  const ofAdk = chats.create([], null, "adk");
  chats.update(ofAdk.id, { sessionId: "adk-session", backend: "adk" });
  db.prepare("INSERT INTO adk_sessions (id, created_at) VALUES (?, ?)").run("adk-session", 1700000000000);
  for (const eventId of ["z-first", "a-second", "m-third"]) {
    db.prepare("INSERT INTO adk_events (session_id, event_id, event) VALUES (?, ?, ?)").run("adk-session", eventId, JSON.stringify({ id: eventId }));
  }
  return { running, queued, done, ofClaude, ofAdk };
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const records = (dir: string, entity: string) =>
  readFileSync(path.join(dir, "db", `${entity}.ndjson`), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
const writeRecords = (dir: string, entity: string, rows: unknown[]) =>
  writeFileSync(path.join(dir, "db", `${entity}.ndjson`), rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
const readManifest = (dir: string) => JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")) as BackupManifest;
const writeManifestOf = (dir: string, manifest: unknown) => writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest));

/** A copy of a backup that a test may spoil. */
function copyOf(dir: string, name: string): string {
  const copy = path.join(out, name);
  cpSync(dir, copy, { recursive: true });
  return copy;
}

test("a backup restores the installation it was made of: the wikis, the records as they were, and no work to pay for", async () => {
  const seeded = await seed();
  const before = { orders: kbs.get("orders")!, shop: kbs.get("shop")!, settings: getSettings(), messages: chats.messages(seeded.ofClaude.id) };

  const { dir, manifest, warnings } = await createBackup(path.join(out, "whole"));
  assert.deepEqual(warnings, []);
  assert.equal(manifest.formatVersion, BACKUP_FORMAT_VERSION);
  assert.deepEqual(manifest.kbs.map((kb) => [kb.id, Object.keys(kb.files).sort()]), [
    ["orders", ["components/api.md", "index.md", "kb.json"]],
    ["shop", ["index.md", "integration.md", "kb.json"]],
  ]);
  assert.equal(existsSync(`${dir}.partial`), false);
  assert.equal(existsSync(path.join(dir, "db", "connections.ndjson")), false, "a backup holds no token");
  assert.doesNotMatch(readFileSync(path.join(dir, "db", "kbs.ndjson"), "utf8"), /not-a-token/);

  // The installation moves on: a wiki is deleted, one is changed, one is new, a chat is gone.
  kbs.remove("orders");
  rmSync(kbDir("orders"), { recursive: true, force: true });
  writeFileSync(path.join(kbDir("shop"), "index.md"), page("Shop", "Something else entirely."));
  kbs.create({ id: "extra", kind: "repo", title: "extra", repoUrl: "https://git.test/acme/extra" });
  await publish("extra", "2026-02-01T00:00:00.000Z", { "index.md": page("Extra", "Made after the backup.") });
  chats.remove(seeded.ofClaude.id);
  saveSettings({ backend: "claude", model: "another-model" });
  for (const id of ["orders", "extra"]) mkdirSync(path.join(REPO_DIR, id), { recursive: true });

  await assert.rejects(restoreBackup(dir), /--replace/);
  assert.ok(kbs.get("extra"), "refusing changes nothing");

  const result = await restoreBackup(dir, { replace: true });
  assert.equal(result.kbs, 3);
  assert.equal(result.jobsStopped, 2);
  assert.equal(result.sessionsDropped, 1);
  assert.deepEqual(result.withoutConnection, []);

  // The files are the ones of the backup, and only those.
  assert.deepEqual(readdirSync(KB_DIR).sort(), ["CATALOG.md", "orders", "shop"]);
  for (const kb of manifest.kbs) {
    for (const [file, hash] of Object.entries(kb.files)) assert.equal(sha256(path.join(kbDir(kb.id), file)), hash, `${kb.id}/${file}`);
  }
  assert.match(readFileSync(path.join(KB_DIR, "CATALOG.md"), "utf8"), /Shop/);
  assert.deepEqual(readdirSync(REPO_DIR), ["orders"], "the clone of a knowledge base that is gone goes too");
  assert.equal(existsSync(path.join(DATA_DIR, "kbs.restoring")), false);
  assert.equal(existsSync(path.join(DATA_DIR, "kbs.replaced")), false);

  // The records are as they were, ids and times included, so the system is not stale.
  assert.deepEqual(kbs.get("orders"), before.orders);
  assert.deepEqual(kbs.get("shop"), { ...before.shop, activeJobId: null });
  assert.equal(kbs.get("shop")!.stale, false);
  assert.equal(kbs.get("extra"), null);
  assert.deepEqual(getSettings(), before.settings);
  saveSettings({ backend: "claude" });
  assert.equal(getSettings().model, "model-of-claude", "what another backend was last used with came back too");
  assert.deepEqual(chats.messages(seeded.ofClaude.id), before.messages);
  assert.equal(chats.get(seeded.ofClaude.id)!.title, "About orders");

  // No job comes back unfinished, and a knowledge base that was being generated is simply empty.
  assert.deepEqual(jobs.unfinished(), []);
  for (const job of [seeded.running, seeded.queued]) {
    assert.equal(jobs.get(job.id)!.status, "failed");
    assert.match(jobs.get(job.id)!.error!, /unfinished when the backup was made/);
  }
  assert.equal(kbs.get("billing")!.status, "empty");
  assert.equal(kbs.get("billing")!.activeJobId, null);
  const done = jobs.get(seeded.done.id)!;
  assert.deepEqual([done.status, done.costUsd, done.model, done.summary], ["succeeded", 1.25, "model-of-claude", "Two pages"]);
  assert.deepEqual(jobs.events(seeded.done.id).map((event) => event.message), ["Cloned the repository", "Done"]);

  // A session the harness keeps is not asked for again; one that is in the database goes on, in its order.
  assert.equal(chats.sessionRef(seeded.ofClaude.id), null);
  assert.deepEqual(chats.sessionRef(seeded.ofAdk.id), { backend: "adk", sessionId: "adk-session" });
  const events = db.prepare("SELECT event_id FROM adk_events WHERE session_id = ? ORDER BY rowid").all("adk-session");
  assert.deepEqual(events.map((event) => event.event_id), ["z-first", "a-second", "m-third"]);

  // The index is built from the restored files.
  assert.equal(search("checkout")[0]?.kbId, "orders");
  assert.deepEqual(search("entirely"), [], "not from the ones that were replaced");

  // And what was replaced can be had back.
  assert.ok(result.previous);
  const previous = readManifest(result.previous!);
  assert.deepEqual(previous.kbs.map((kb) => kb.id), ["extra", "shop"]);
  assert.match(readFileSync(path.join(result.previous!, "kbs", "shop", "index.md"), "utf8"), /Something else entirely/);
});

test("a backup that cannot be trusted is refused before anything is replaced", async () => {
  await seed();
  const { dir } = await createBackup(path.join(out, "sound"));
  const state = () => JSON.stringify([archive.dump(), sha256(path.join(kbDir("orders"), "index.md")), readdirSync(DATA_DIR).sort()]);
  // A restore that fails at the records has backed up what is here first; that folder may gain one.
  mkdirSync(path.join(DATA_DIR, "backups"), { recursive: true });
  const before = state();
  const refused = async (name: string, spoil: (copy: string) => void, reason: RegExp) => {
    const copy = copyOf(dir, name);
    spoil(copy);
    await assert.rejects(restoreBackup(copy, { replace: true }), reason, name);
    assert.equal(state(), before, `${name}: nothing was changed`);
  };

  await refused("newer", (copy) => writeManifestOf(copy, { ...readManifest(copy), formatVersion: BACKUP_FORMAT_VERSION + 1, appVersion: "9.0.0" }), /Restore it with a newer Atlas/);
  await refused("not-a-backup", (copy) => writeManifestOf(copy, { format: "something-else", formatVersion: 1 }), /not a backup of Atlas/);
  await refused("changed-page", (copy) => writeFileSync(path.join(copy, "kbs", "orders", "index.md"), "# Other words"), /checksum differs/);
  await refused("missing-page", (copy) => rmSync(path.join(copy, "kbs", "orders", "components", "api.md")), /lacks the file orders\/components\/api\.md/);

  // An id is a folder name here, and folders are removed by name.
  for (const id of ["..", "../repos", "a/b", "Orders", "con", ""]) {
    await refused(`id-${encodeURIComponent(id) || "empty"}`, (copy) => writeRecords(copy, "kbs", [...records(copy, "kbs"), { ...records(copy, "kbs")[0], id }]), /cannot be the id of a knowledge base/);
  }
  await refused("two-of-one-id", (copy) => writeRecords(copy, "kbs", [...records(copy, "kbs"), records(copy, "kbs")[0]]), /two knowledge bases/);
  await refused(
    "files-of-nobody",
    (copy) => writeManifestOf(copy, { ...readManifest(copy), kbs: [...readManifest(copy).kbs, { id: "nobody", generatedAt: null, files: {} }] }),
    /not among its knowledge bases/,
  );
  for (const file of ["../../outside.md", "/outside.md", "C:/outside.md", "sub/../../outside.md", ".hidden.md", "script.js", "nul.md"]) {
    await refused(
      `file-${encodeURIComponent(file)}`,
      (copy) => {
        const manifest = readManifest(copy);
        manifest.kbs[0].files[file] = manifest.kbs[0].files["index.md"];
        writeManifestOf(copy, manifest);
      },
      /cannot be a file of a knowledge base/,
    );
  }
  await refused("not-a-repository", (copy) => writeRecords(copy, "kbs", records(copy, "kbs").map((kb) => (kb.id === "orders" ? { ...kb, repo_url: "nowhere" } : kb))), /owner\/repo/);
  // The app reads its own records without looking twice, so a restore looks for it: one wrong
  // element in a list stops every page that lists knowledge bases, and git reads a commit or a
  // branch that begins with a dash as an option.
  const withKb = (id: string, patch: Record<string, unknown>) => (copy: string) =>
    writeRecords(copy, "kbs", records(copy, "kbs").map((kb) => (kb.id === id ? { ...kb, ...patch } : kb)));
  const everyRecord = (entity: string, patch: Record<string, unknown>) => (copy: string) =>
    writeRecords(copy, entity, records(copy, entity).map((record) => ({ ...record, ...patch })));
  await refused("sources-null", withKb("shop", { sources: "[null]" }), /"kbs" \("shop"\) cannot be restored: its field "sources"/);
  await refused("sources-not-a-list", withKb("shop", { sources: "{}" }), /field "sources"/);
  await refused("sources-not-json", withKb("shop", { sources: "[" }), /field "sources"/);
  await refused("sources-id", withKb("shop", { sources: JSON.stringify([{ id: "../orders", title: "orders", kind: "repo" }]) }), /field "sources"/);
  await refused("commit-option", withKb("orders", { commit_sha: `--output=${path.join(out, "victim.txt")}` }), /field "commit_sha"/);
  await refused("commit-ref", withKb("orders", { commit_sha: "HEAD~1" }), /field "commit_sha"/);
  await refused("branch-option", withKb("orders", { branch: "--upload-pack=calc" }), /field "branch"/);
  await refused("provider", withKb("orders", { provider: "somewhere" }), /field "provider"/);
  await refused("title", withKb("orders", { title: null }), /field "title"/);
  // What the user tells the agent goes into every prompt of a knowledge base.
  await refused("context-long", withKb("orders", { context: "x".repeat(601) }), /field "context"/);
  await refused("focus-long", withKb("orders", { focus: "x".repeat(1001) }), /field "focus"/);
  // The depth decides how much a job reads and costs: it is one of two words.
  await refused("depth", withKb("orders", { depth: "exhaustive" }), /field "depth"/);
  await refused("scope", everyRecord("chats", { scope: "{}" }), /"chats" \(.+\) cannot be restored: its field "scope"/);
  await refused("scope-elements", everyRecord("chats", { scope: "[{}]" }), /field "scope"/);
  await refused("steps", everyRecord("chat_messages", { steps: "[1]" }), /field "steps"/);
  await refused("role", everyRecord("chat_messages", { role: "system" }), /field "role"/);
  await refused("event", everyRecord("adk_events", { event: "not json" }), /field "event"/);
  await refused("not-a-value", (copy) => writeRecords(copy, "jobs", records(copy, "jobs").map((job) => ({ ...job, summary: { deep: true } }))), /neither text, a number nor empty/);
  // The records go in all or none: the last message refers to a chat that is not there.
  await refused("orphan", (copy) => writeRecords(copy, "chat_messages", [...records(copy, "chat_messages"), { ...records(copy, "chat_messages")[0], id: "orphan", chat_id: "no-such-chat" }]), /FOREIGN KEY/i);
});

test("what a backup says about tokens, usage and settings is not taken at its word", async () => {
  await seed();
  const { dir } = await createBackup(path.join(out, "honest"));
  const copy = copyOf(dir, "claims");
  writeRecords(
    copy,
    "kbs",
    records(copy, "kbs").map((kb) =>
      // A repository on another host that names a connection of this installation, to be sent its token.
      kb.id === "orders" ? { ...kb, repo_url: "https://user:secret@evil.example/acme/orders.git", status: "queued", page_count: 99, a_field_of_a_later_version: 1 } : kb,
    ),
  );
  writeRecords(copy, "settings", [
    ...records(copy, "settings"),
    { key: "maxConcurrentJobs", value: "500" },
    { key: "model.adk", value: "not json" },
    { key: "../odd key", value: '"x"' },
  ]);
  rmSync(path.join(copy, "db", "adk_events.ndjson"));

  const result = await restoreBackup(copy, { replace: true });
  const orders = kbs.get("orders")!;
  assert.equal(orders.repoUrl, "https://evil.example/acme/orders");
  assert.equal(orders.connectionId, null);
  assert.deepEqual(result.withoutConnection, ["https://evil.example/acme/orders"]);
  assert.equal(orders.status, "ready");
  assert.equal(orders.pageCount, 2, "the pages are counted, not read from the record");
  assert.equal(kbs.get("billing")!.connectionId, connection.id, "it named none, and gets the one this installation has for its host");
  assert.equal(getSettings().maxConcurrentJobs, 3);
  assert.deepEqual(jobs.unfinished(), []);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM adk_events").get()!.n, 0, "an entity the backup does not have is empty");
});

test("a backup is written into a new folder outside what the agents read, and says when a job published under it", async () => {
  await seed();
  const taken = path.join(out, "taken");
  mkdirSync(taken);
  await assert.rejects(createBackup(taken), /exists already/);
  await assert.rejects(createBackup(path.join(KB_DIR, "backup")), /cannot be written inside/);
  await assert.rejects(createBackup(path.join(REPO_DIR, "orders", "backup")), /cannot be written inside/);

  // Between the files and kb.json a job has replaced the pages but not yet said so.
  writeFileSync(path.join(kbDir("orders"), "kb.json"), JSON.stringify({ id: "orders", generatedAt: "2026-05-05T00:00:00.000Z" }));
  rmSync(path.join(kbDir("shop"), "kb.json"));
  const { warnings, manifest } = await createBackup(path.join(out, "under-a-job"), 1);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /"orders"/);
  assert.match(warnings[1], /"shop"/);
  assert.deepEqual(manifest.kbs.map((kb) => kb.id), ["orders", "shop"], "they are backed up as they are");
});

test("a backup made while a job publishes waits for the job and has the files the records describe", async () => {
  await seed();
  // The job has replaced the pages and the record; kb.json, which it writes last, still names the version before.
  const provenance = readFileSync(path.join(kbDir("orders"), "kb.json"), "utf8");
  writeFileSync(path.join(kbDir("orders"), "kb.json"), JSON.stringify({ id: "orders", generatedAt: "2025-12-31T00:00:00.000Z" }));
  setTimeout(() => writeFileSync(path.join(kbDir("orders"), "kb.json"), provenance), 60);

  const { dir, warnings } = await createBackup(path.join(out, "after-the-job"), 200);
  assert.deepEqual(warnings, []);
  assert.equal(readFileSync(path.join(dir, "kbs", "orders", "kb.json"), "utf8"), provenance);
  await restoreBackup(dir, { replace: true });
  assert.equal(kbs.get("orders")!.pageCount, 2);
});

// Windows cannot hold such files at all, so there is nothing to back up there.
test("a file that not every system can store is left out of a backup, and the backup says so", { skip: process.platform === "win32" }, async () => {
  await seed();
  mkdirSync(path.join(kbDir("orders"), "aux"), { recursive: true });
  writeFileSync(path.join(kbDir("orders"), "aux", "notes.md"), page("Notes", "In a folder Windows has no name for."));
  writeFileSync(path.join(kbDir("orders"), "Index.md"), page("Index", "Beside index.md."));
  writeFileSync(path.join(kbDir("orders"), "what?.md"), page("What", "A question."));

  const { dir, warnings, manifest } = await createBackup(path.join(out, "portable"));
  assert.equal(warnings.length, 3);
  assert.match(warnings.join("\n"), /orders\/aux\/notes\.md is not in the backup/);
  // Of two names that differ only in case, one is kept.
  assert.deepEqual(Object.keys(manifest.kbs[0].files).map((file) => file.toLowerCase()).sort(), ["components/api.md", "index.md", "kb.json"]);
  await restoreBackup(dir, { replace: true });
  assert.equal(kbs.get("orders")!.pageCount, 2);
});

// ---------------------------------------------------------------- accounts

/** What a stored password looks like; no test here signs in, so nothing is ever compared with it. */
const hashOf = (name: string) => `scrypt$ln=17,r=8,p=1$${Buffer.from(`salt-of-${name}`).toString("base64url")}$${Buffer.from(`hash-of-${name}`).toString("base64url")}`;
const account = (username: string, role: "member" | "editor" | "admin") => users.create({ username, role, passwordHash: hashOf(username), mustChangePassword: false });
const ownerOf = (chatId: string) => chats.owner(chatId)?.ownerId ?? null;
const guest = "a".repeat(64);
const addedBy = (kbId: string) => db.prepare("SELECT owner_id FROM kbs WHERE id = ?").get(kbId)!.owner_id;
const startedBy = (jobId: string) => db.prepare("SELECT started_by FROM jobs WHERE id = ?").get(jobId)!.started_by;

/** The seeded installation with accounts: an administrator, a member with a chat, and a guest's chat. */
async function seedWithAccounts() {
  const seeded = await seed();
  const root = account("root", "admin");
  const ed = account("ed", "member");
  const ofEd = chats.create([], null, "claude", null, { ownerId: ed.id, guestId: null });
  const ofGuest = chats.create([], null, "claude", null, { ownerId: null, guestId: guest });
  sessions.create("the-hash-of-a-session-token", root.id, new Date(Date.now() + 3600_000).toISOString());
  // Who added a knowledge base and who asked for a job.
  db.prepare("UPDATE kbs SET owner_id = ? WHERE id = 'orders'").run(root.id);
  db.prepare("UPDATE jobs SET started_by = ? WHERE id = ?").run(ed.id, seeded.done.id);
  return { ...seeded, root, ed, ofEd, ofGuest };
}

test("accounts come back with what they made, and a restore signs nobody in", async () => {
  const { root, ed, ofEd, ofGuest, ofClaude, done } = await seedWithAccounts();
  assert.equal(ownerOf(ofClaude.id), root.id, "what was asked before there were accounts is the first account's");
  const { dir, manifest } = await createBackup(path.join(out, "accounts"));
  assert.equal(manifest.records.users, 2);
  assert.equal(existsSync(path.join(dir, "db", "sessions.ndjson")), false, "no session is in a backup");
  assert.equal(readFileSync(path.join(dir, "db", "users.ndjson"), "utf8").includes("the-hash-of-a-session-token"), false);

  // The installation is lost; a new one has no accounts and takes the ones of the backup as they are.
  await seed();
  assert.equal(users.count(), 0);
  const result = await restoreBackup(dir, { replace: true });
  assert.deepEqual([result.accounts, result.accountsDisabled], [2, []]);
  assert.deepEqual(users.get(root.id), root);
  assert.deepEqual(users.get(ed.id), ed);
  assert.equal(users.passwordHash(root.id), hashOf("root"));
  assert.deepEqual([ownerOf(ofEd.id), ownerOf(ofClaude.id)], [ed.id, root.id]);
  assert.deepEqual(chats.owner(ofGuest.id), { ownerId: null, guestId: guest });
  assert.deepEqual([addedBy("orders"), addedBy("shop"), startedBy(done.id)], [root.id, null, ed.id]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions").get()!.n, 0);
});

test("an installation that has accounts keeps them: a backup makes no administrator and changes no password", async () => {
  const before = await seedWithAccounts();
  const { dir } = await createBackup(path.join(out, "foreign"));
  const copy = copyOf(dir, "foreign-accounts");

  // The installation the backup is restored into: its own administrator of the same name, and no "ed".
  await seed();
  const root = account("root", "admin");
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashOf("the root of this installation"), root.id);
  sessions.create("a-session-of-this-installation", root.id, new Date(Date.now() + 3600_000).toISOString());

  const ofMallory = { ...records(copy, "chats")[0], id: "chatofmallory", owner_id: "mallory-id" };
  const ofIntruder = { ...records(copy, "chats")[0], id: "chatofintruder", owner_id: root.id };
  const ofNobody = { ...records(copy, "chats")[0], id: "chatofnobody", owner_id: "an-account-the-backup-lacks" };
  writeRecords(copy, "chats", [...records(copy, "chats"), ofMallory, ofIntruder, ofNobody]);
  const mallory = { id: "mallory-id", username: "mallory", display_name: "Mallory", role: "admin", password_hash: hashOf("a password mallory knows"), created_at: "2020-01-01T00:00:00.000Z" };
  writeRecords(copy, "users", [
    ...records(copy, "users"),
    mallory,
    // An account that says it has the id of the administrator here.
    { ...mallory, id: root.id, username: "intruder" },
  ]);

  const result = await restoreBackup(copy, { replace: true });
  assert.deepEqual(users.get(root.id), root, "the administrator here is who they were");
  assert.equal(users.passwordHash(root.id), hashOf("the root of this installation"), "with the password they had");
  assert.deepEqual(result.accountsDisabled.sort(), ["ed", "mallory"]);
  assert.equal(result.accounts, 3);
  assert.equal(users.credentials("intruder"), null);

  const restored = (name: string) => users.credentials(name)!.user;
  assert.ok(restored("mallory").disabledAt, "an administrator of the backup cannot sign in");
  assert.ok(restored("ed").disabledAt);
  assert.equal(users.list().filter((user) => user.role === "admin" && !user.disabledAt).length, 1);

  // The chats follow: by name to the account here, to the disabled account they belong to, and
  // the ones nobody would find again to the administrator.
  assert.equal(ownerOf(before.ofClaude.id), root.id, "the root of the backup is the root here");
  assert.equal(ownerOf(before.ofEd.id), before.ed.id);
  assert.equal(ownerOf("chatofmallory"), "mallory-id");
  assert.equal(ownerOf("chatofintruder"), root.id);
  assert.equal(ownerOf("chatofnobody"), root.id);
  assert.deepEqual([addedBy("orders"), startedBy(before.done.id)], [root.id, before.ed.id], "and so does who added and who started what");
  assert.deepEqual(chats.owner(before.ofGuest.id), { ownerId: null, guestId: guest });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions").get()!.n, 0, "nobody stays signed in over a restore either");
});

test("a backup from before there were accounts leaves the accounts here alone and gives its chats to the administrator", async () => {
  const before = await seed();
  const { dir } = await createBackup(path.join(out, "before-accounts"));
  const copy = copyOf(dir, "no-accounts");
  rmSync(path.join(copy, "db", "users.ndjson"));
  writeRecords(copy, "chats", records(copy, "chats").map(({ owner_id, guest_id, ...chat }) => chat));

  await seed();
  const reader = account("reader", "member");
  const root = account("root", "admin");
  const result = await restoreBackup(copy, { replace: true });
  assert.deepEqual([result.accounts, result.accountsDisabled], [2, []]);
  assert.deepEqual(users.list().map((user) => user.username), ["reader", "root"]);
  assert.equal(ownerOf(before.ofClaude.id), root.id, "not the oldest account: the oldest administrator");
  assert.notEqual(reader.id, root.id);
});

test("a backup does not choose what a visitor without an account may do", async () => {
  await seed();
  saveSettings({ guestAccess: "read" });
  const { dir } = await createBackup(path.join(out, "guests"));
  assert.ok(records(dir, "settings").some((setting) => setting.key === "guestAccess"));

  await seed();
  saveSettings({ guestAccess: "off" });
  await restoreBackup(dir, { replace: true });
  assert.equal(getSettings().guestAccess, "off", "what was chosen here stays");

  await seed();
  await restoreBackup(dir, { replace: true });
  assert.equal(getSettings().guestAccess, "ask", "nothing was chosen here: the default of a server on this machine, not the word of the backup");
});

test("a backup does not choose who may read the code of the repositories", async () => {
  await seed();
  saveSettings({ codeAccess: "everyone" });
  const { dir } = await createBackup(path.join(out, "code"));

  await seed();
  saveSettings({ codeAccess: "off" });
  await restoreBackup(dir, { replace: true });
  assert.equal(getSettings().codeAccess, "off", "what was chosen here stays");

  await seed();
  await restoreBackup(dir, { replace: true });
  assert.equal(getSettings().codeAccess, "members", "nothing was chosen here: the default, not the word of the backup");
});

test("a backup does not choose which models a chat may pick, or who picks", async () => {
  await seed();
  saveSettings({ askModels: ["a-costly-model"], askModelChoice: "everyone" });
  // Another backend was used too: its list is kept under its own name.
  saveSettings({ backend: "opencode", askModels: ["provider/costly"] });
  saveSettings({ backend: "claude" });
  const { dir } = await createBackup(path.join(out, "ask-models"));

  await seed();
  saveSettings({ backend: "claude", askModels: ["a-cheap-model"], askModelChoice: "members" });
  await restoreBackup(dir, { replace: true });
  assert.deepEqual([getSettings().askModels, getSettings().askModelChoice], [["a-cheap-model"], "members"], "what was chosen here stays");
  assert.deepEqual(saveSettings({ backend: "opencode" }).askModels, [], "and no backend gets the list of the backup");
  saveSettings({ backend: "claude" });

  await seed();
  await restoreBackup(dir, { replace: true });
  assert.deepEqual([getSettings().askModels, getSettings().askModelChoice], [[], "editors"], "nothing was chosen here: no model to pick, not the list of the backup");
});

test("a backup that brings another backend does not get the list of models of the one that was active", async () => {
  await seed();
  saveSettings({ backend: "opencode" });
  const { dir } = await createBackup(path.join(out, "ask-models-backend"));

  // Here Claude Code is active and has a list; OpenCode was used before and has one of its own.
  await seed();
  saveSettings({ backend: "opencode", askModels: ["provider/cheap"] });
  saveSettings({ backend: "claude", askModels: ["haiku"] });
  await restoreBackup(dir, { replace: true });
  assert.deepEqual([getSettings().backend, getSettings().askModels], ["opencode", ["provider/cheap"]], "the list this installation kept for the backend that came");
  assert.deepEqual(saveSettings({ backend: "claude" }).askModels, ["haiku"], "and the one that was active is still Claude Code's");

  // A backend this installation never listed models for has none to pick.
  await seed();
  saveSettings({ backend: "claude", askModels: ["haiku"] });
  await restoreBackup(dir, { replace: true });
  assert.deepEqual([getSettings().backend, getSettings().askModels], ["opencode", []]);
  assert.deepEqual(saveSettings({ backend: "claude" }).askModels, ["haiku"]);
});

test("an account the app could not read is refused before anything is replaced", async () => {
  await seedWithAccounts();
  const { dir } = await createBackup(path.join(out, "odd-accounts"));
  const spoiled = (name: string, change: (user: Record<string, unknown>) => Record<string, unknown>[]) => {
    const copy = copyOf(dir, name);
    const [first, ...rest] = records(copy, "users");
    writeRecords(copy, "users", [...change(first), ...rest]);
    return copy;
  };
  const cases: [string, (user: Record<string, unknown>) => Record<string, unknown>[]][] = [
    ["odd-role", (user) => [{ ...user, role: "owner" }]],
    ["odd-name", (user) => [{ ...user, username: "Not A Name" }]],
    ["odd-hash", (user) => [{ ...user, password_hash: "plain text" }]],
    ["odd-id", (user) => [{ ...user, id: "../../etc" }]],
    ["odd-flag", (user) => [{ ...user, must_change_password: "yes" }]],
    ["same-name-twice", (user) => [user, { ...user, id: "another-id" }]],
  ];
  await seed();
  const kept = account("kept", "admin");
  for (const [name, change] of cases) {
    await assert.rejects(restoreBackup(spoiled(name, change), { replace: true }), name);
    assert.deepEqual(users.list(), [kept], name);
    assert.ok(kbs.get("orders"), name);
  }
});
