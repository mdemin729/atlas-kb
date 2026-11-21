import path from "node:path";
import { isInside } from "../kb.ts";
import type { AgentRun } from "./types.ts";

// The one rule about where an agent may read and write. Repository content is untrusted input,
// so every backend asks this module and nothing else: the answer depends on the path only.

export interface PathPolicy {
  /** Directories the agent may read anywhere inside. */
  readRoots: string[];
  /** The only directory the agent may write to; null for a read-only run. */
  writeDir: string | null;
}

export function pathPolicy(run: Pick<AgentRun, "cwd" | "readDirs" | "writeDir">): PathPolicy {
  return {
    readRoots: [run.cwd, ...(run.readDirs ?? []), ...(run.writeDir ? [run.writeDir] : [])],
    writeDir: run.writeDir ?? null,
  };
}

/** `target` must be absolute. */
export function mayRead(policy: PathPolicy, target: string): boolean {
  return policy.readRoots.some((root) => isInside(root, target));
}

/** Only Markdown files inside the write directory. `target` must be absolute. */
export function mayWrite(policy: PathPolicy, target: string): boolean {
  return !!policy.writeDir && isInside(policy.writeDir, target) && target.toLowerCase().endsWith(".md");
}

/** What the agent is told when a call is refused. */
export function denial(policy: PathPolicy): string {
  return policy.writeDir
    ? `Not permitted. You may read inside the working directories and write only .md files inside ${policy.writeDir}.`
    : "Not permitted. This session is read-only and limited to the knowledge base directory.";
}

/** Tool inputs carry paths in whatever form the model typed them; normalise before checking. */
export function resolveToolPath(raw: unknown, cwd: string): string {
  if (typeof raw !== "string" || !raw) return cwd;
  const msys = /^\/([a-zA-Z])\/(.*)$/.exec(raw); // /c/dir -> C:/dir
  return path.resolve(cwd, msys && process.platform === "win32" ? `${msys[1]}:/${msys[2]}` : raw);
}
