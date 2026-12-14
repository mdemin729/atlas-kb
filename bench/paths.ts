import { existsSync, readFileSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Suite, Task } from "./types.ts";

// Where the benchmark keeps things. Results and stores stay next to the code (in a folder git
// ignores); the directory a benchmarked session works in is outside any git repository, because a
// harness describes the enclosing repository to the model.

export const BENCH_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(BENCH_DIR, "..");

/** Stores, run records and the benchmark's own application state. */
export const HOME = path.resolve(process.env.ATLAS_BENCH_HOME ?? path.join(BENCH_DIR, "data"));
/** Working directories of the benchmarked sessions. Rebuilt from the clones when missing. */
export const WORKDIR = path.resolve(process.env.ATLAS_BENCH_WORKDIR ?? path.join(os.tmpdir(), "atlas-bench"));

export const storeDir = (suite: Suite) => path.join(HOME, "stores", suite.id);
export const workspaceDir = (suite: Suite) => path.join(WORKDIR, suite.id, "workspace");
/** An empty directory for a session that gets no files. */
export const emptyDir = (suite: Suite) => path.join(WORKDIR, suite.id, "empty");
/** The project of a session that has an installed Graphify and no code: its `graphify-out/` and nothing else. */
export const graphOnlyDir = (suite: Suite) => path.join(WORKDIR, suite.id, "graph-only");
/** The working directory of one session that starts without checkouts and fetches them. */
export const sessionDir = (suite: Suite, run: string, session: string) => path.join(WORKDIR, suite.id, "sessions", run, session);
export const runDir = (suite: Suite, run: string) => path.join(HOME, "runs", suite.id, run);

export function loadSuite(id: string): Suite {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`"${id}" is not a suite id.`);
  return JSON.parse(readFileSync(path.join(BENCH_DIR, "suites", `${id}.json`), "utf8")) as Suite;
}

export function loadTasks(suite: Suite): Task[] {
  const dir = path.join(BENCH_DIR, suite.tasks);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), "utf8")) as Task);
}
