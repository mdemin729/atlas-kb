import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { ROOT, storeDir, workspaceDir, emptyDir } from "./paths.ts";
import type { Suite } from "./types.ts";

// A store is a frozen copy of the knowledge bases of one suite, served by an Atlas process of its
// own. It holds nothing but those knowledge bases: no jobs (a server would start an unfinished one
// again and pay for its agent), no chats, no connections and so no access tokens.

const run = promisify(execFile);

export interface StoreManifest {
  suite: string;
  createdAt: string;
  /** Commit of the Atlas code the store was made with: the prompts and the search index belong to it. */
  atlasCommit: string | null;
  kbs: {
    id: string;
    kind: string;
    /** Git remote of a repository knowledge base. */
    url: string | null;
    commit: string | null;
    generatedAt: string | null;
    pages: Record<string, string>;
    /** The jobs that wrote the knowledge base, oldest first, as far as the source database knows them. */
    jobs: { type: string; finishedAt: string | null; backend: string | null; model: string | null; effort: string | null; costUsd: number | null }[];
  }[];
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

function pages(dir: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) Object.assign(out, pages(path.join(dir, entry.name), rel));
    else if (entry.name.endsWith(".md")) out[rel] = sha256(path.join(dir, entry.name));
  }
  return out;
}

const manifestPath = (suite: Suite) => path.join(storeDir(suite), "manifest.json");

export const readManifest = (suite: Suite) => JSON.parse(readFileSync(manifestPath(suite), "utf8")) as StoreManifest;

/** Copies the knowledge bases of a suite out of an Atlas data directory. Does nothing when the store exists. */
export async function prepareStore(suite: Suite, force = false): Promise<StoreManifest> {
  const dir = storeDir(suite);
  if (existsSync(manifestPath(suite)) && !force) return readManifest(suite);
  const source = path.resolve(ROOT, suite.source);
  const ids = [...suite.repos, ...suite.systems];
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.join(dir, "kbs"), { recursive: true });

  // VACUUM INTO gives a consistent copy even while a server has the source database open.
  const from = new DatabaseSync(path.join(source, "atlas.db"), { readOnly: true });
  const target = path.join(dir, "atlas.db");
  from.prepare("VACUUM INTO ?").run(target);
  const jobOf = from.prepare(
    "SELECT type, finished_at, backend, model, effort, cost_usd FROM jobs WHERE kb_id = ? AND status = 'succeeded' ORDER BY finished_at",
  );
  const jobs = new Map(ids.map((id) => [id, jobOf.all(id) as Record<string, unknown>[]]));
  from.close();

  const db = new DatabaseSync(target);
  const marks = ids.map(() => "?").join(", ");
  db.prepare(`DELETE FROM kbs WHERE id NOT IN (${marks})`).run(...ids);
  db.exec(`
    UPDATE kbs SET connection_id = NULL;
    DELETE FROM jobs; DELETE FROM job_events; DELETE FROM chat_messages; DELETE FROM chats;
    DELETE FROM connections; DELETE FROM settings; DELETE FROM adk_events; DELETE FROM adk_sessions;
  `);
  // The search index of the knowledge bases that stay is already right, so the server has nothing to
  // rebuild when it starts; the rows of the others go now, before anybody can search them.
  for (const table of ["kb_sections", "kb_interfaces"]) db.prepare(`DELETE FROM ${table} WHERE kb_id NOT IN (${marks})`).run(...ids);
  db.prepare(`DELETE FROM kb_index_state WHERE kb_id NOT LIKE '\\_\\_%' ESCAPE '\\' AND kb_id NOT IN (${marks})`).run(...ids);
  const rows = db.prepare("SELECT id, kind, repo_url, commit_sha, generated_at, sources FROM kbs").all() as Record<string, string | null>[];
  db.close();

  const missing = ids.filter((id) => !rows.some((row) => row.id === id));
  if (missing.length > 0) throw new Error(`No knowledge base in ${source}: ${missing.join(", ")}`);
  for (const row of rows) {
    for (const member of JSON.parse(row.sources ?? "[]") as { id: string }[]) {
      if (!ids.includes(member.id)) throw new Error(`System "${row.id}" is composed from "${member.id}", which is not in the suite.`);
    }
  }

  const manifest: StoreManifest = {
    suite: suite.id,
    createdAt: new Date().toISOString(),
    atlasCommit: await run("git", ["rev-parse", "HEAD"], { cwd: ROOT }).then((r) => r.stdout.trim(), () => null),
    kbs: rows.map((row) => {
      const id = row.id as string;
      cpSync(path.join(source, "kbs", id), path.join(dir, "kbs", id), { recursive: true });
      return {
        id,
        kind: row.kind as string,
        url: row.repo_url,
        commit: row.commit_sha,
        generatedAt: row.generated_at,
        pages: pages(path.join(dir, "kbs", id)),
        jobs: (jobs.get(id) ?? []).map((job) => ({
          type: String(job.type),
          finishedAt: (job.finished_at as string | null) ?? null,
          backend: (job.backend as string | null) ?? null,
          model: (job.model as string | null) ?? null,
          effort: (job.effort as string | null) ?? null,
          costUsd: (job.cost_usd as number | null) ?? null,
        })),
      };
    }),
  };
  writeFileSync(manifestPath(suite), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/**
 * The checkouts a session reads: every repository of the suite at the commit its knowledge base
 * was written from, without git history (a session has no shell to read it with, and a harness
 * must not find a repository around its working directory).
 */
export async function prepareWorkspace(suite: Suite, manifest: StoreManifest, force = false): Promise<string> {
  const dir = workspaceDir(suite);
  const stamp = path.join(path.dirname(dir), "workspace.json");
  const wanted = JSON.stringify(Object.fromEntries(suite.repos.map((id) => [id, manifest.kbs.find((kb) => kb.id === id)?.commit ?? null])));
  mkdirSync(emptyDir(suite), { recursive: true });
  if (!force && existsSync(stamp) && readFileSync(stamp, "utf8") === wanted) return dir;
  rmSync(dir, { recursive: true, force: true });
  for (const id of suite.repos) {
    const clone = path.resolve(ROOT, suite.source, "repos", id);
    const head = (await run("git", ["rev-parse", "HEAD"], { cwd: clone })).stdout.trim();
    const dirty = (await run("git", ["status", "--porcelain"], { cwd: clone })).stdout.trim();
    const commit = manifest.kbs.find((kb) => kb.id === id)?.commit;
    if (head !== commit) throw new Error(`The clone of "${id}" is at ${head}, its knowledge base was written from ${commit}.`);
    if (dirty) throw new Error(`The clone of "${id}" has local changes.`);
    cpSync(clone, path.join(dir, "repos", id), { recursive: true, filter: (src) => path.basename(src) !== ".git" });
  }
  writeFileSync(stamp, wanted);
  return dir;
}

/**
 * Puts the clones of the suite's repositories into the store, for the arm that reads code through
 * the MCP server: the server offers a clone only when it is the clone of the knowledge base's
 * repository, and says which commit it is at, so these keep their `.git` folder. Each must be at
 * the commit its knowledge base was written from. Does nothing for a clone that is already there.
 */
export async function prepareSources(suite: Suite, manifest: StoreManifest): Promise<void> {
  const head = (dir: string) => run("git", ["rev-parse", "HEAD"], { cwd: dir }).then((r) => r.stdout.trim(), () => null);
  for (const id of suite.repos) {
    const commit = manifest.kbs.find((kb) => kb.id === id)?.commit;
    const target = path.join(storeDir(suite), "repos", id);
    if (existsSync(path.join(target, ".git")) && (await head(target)) === commit) continue;
    const clone = path.resolve(ROOT, suite.source, "repos", id);
    if ((await head(clone)) !== commit) throw new Error(`The clone of "${id}" is not at ${commit}, the commit its knowledge base was written from.`);
    if ((await run("git", ["status", "--porcelain"], { cwd: clone })).stdout.trim()) throw new Error(`The clone of "${id}" has local changes.`);
    rmSync(target, { recursive: true, force: true, maxRetries: 3 });
    cpSync(clone, target, { recursive: true });
  }
}

export interface RunningStore {
  mcpUrl: string;
  stop(): void;
}

/** The ids of the knowledge bases with pages that the server at `base` lists. */
async function served(base: string): Promise<string[]> {
  const kbs = (await (await fetch(`${base}/api/kbs`)).json()) as { id: string; pageCount: number }[];
  return kbs.filter((kb) => kb.pageCount > 0).map((kb) => kb.id).sort();
}

/**
 * Starts an Atlas server over the store and waits until it serves exactly the knowledge bases of the
 * suite. A server that already does so on the suite's port is used as it is and left running, so
 * that runs started side by side (one per model, say) share one store: start it once with
 * `npm run bench -- serve` and stop it when the runs are over.
 */
export async function startStore(suite: Suite, own = false): Promise<RunningStore> {
  const address = `http://127.0.0.1:${suite.port}`;
  const expected = JSON.stringify([...suite.repos, ...suite.systems].sort());
  if (!own && (await served(address).then((ids) => JSON.stringify(ids) === expected, () => false))) {
    return { mcpUrl: `${address}/mcp`, stop() {} };
  }
  const env: NodeJS.ProcessEnv = { ...process.env, ATLAS_DATA_DIR: storeDir(suite), ATLAS_PORT: String(suite.port), ATLAS_HOST: "127.0.0.1" };
  delete env.ATLAS_MCP_TOKEN;
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(ROOT, "server", "index.ts")], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  const stop = () => void child.kill();
  process.once("exit", stop);

  const base = `http://127.0.0.1:${suite.port}`;
  const wanted = [...suite.repos, ...suite.systems].sort();
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`The store server stopped (${child.exitCode}).\n${log.slice(-2000)}`);
    try {
      const ready = await served(base);
      if (JSON.stringify(ready) !== JSON.stringify(wanted)) throw new Error(`The store serves ${ready.join(", ")} instead of ${wanted.join(", ")}.`);
      return { mcpUrl: `${base}/mcp`, stop };
    } catch (e) {
      if (attempt === 99) {
        stop();
        throw new Error(`The store server did not come up: ${(e as Error).message}\n${log.slice(-2000)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("unreachable");
}
