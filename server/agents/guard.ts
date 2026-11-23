import { promises as fs } from "node:fs";
import path from "node:path";
import { isInside } from "../paths.ts";
import type { AgentRun } from "./types.ts";

// The one rule about where an agent may read and write. Repository content is untrusted input,
// so every backend asks this module and nothing else: the answer depends on the path only.
//
// A path is checked twice: as it is written, and where it really is once links are followed.
// A repository can contain a symbolic link (or, on Windows, a junction) that points outside itself;
// the path of a file behind it looks harmless and is not.

export interface PathPolicy {
  /** Directories the agent may read anywhere inside. */
  readRoots: string[];
  /** The only directory the agent may write to; null for a read-only run. */
  writeDir: string | null;
}

type Roots = Pick<AgentRun, "cwd" | "readDirs" | "writeDir">;

export function pathPolicy(run: Roots): PathPolicy {
  return {
    readRoots: [run.cwd, ...(run.readDirs ?? []), ...(run.writeDir ? [run.writeDir] : [])],
    writeDir: run.writeDir ?? null,
  };
}

/** `target` must be absolute. Says nothing about links: use `pathGuard` to decide a tool call. */
export function mayRead(policy: PathPolicy, target: string): boolean {
  return policy.readRoots.some((root) => isInside(root, target));
}

/**
 * On Windows `name:stream` addresses an alternate data stream of the file `name`, so
 * `payload.js:notes.md` ends in `.md` and writes to `payload.js`. No page needs a colon in its path.
 */
const namesStream = (target: string) => process.platform === "win32" && target.slice(path.parse(target).root.length).includes(":");

/** Only Markdown files inside the write directory. `target` must be absolute. Says nothing about links. */
export function mayWrite(policy: PathPolicy, target: string): boolean {
  return !!policy.writeDir && isInside(policy.writeDir, target) && target.toLowerCase().endsWith(".md") && !namesStream(target);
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

/** How many links in a row are followed by hand before a path counts as a loop. */
const MAX_LINKS = 40;

/**
 * The real location of a path that may not exist yet: its deepest existing ancestor resolved, plus
 * the rest. A link whose target does not exist is followed by hand, because a write through it
 * would create the target. A path that cannot be resolved for any other reason (a loop of links, a
 * folder that may not be read) has no location: this throws, and the guard refuses the call.
 */
export async function realLocation(target: string, links = 0): Promise<string> {
  const rest: string[] = [];
  for (let current = target; ; ) {
    try {
      return path.join(await fs.realpath(current), ...rest.reverse());
    } catch (unresolved) {
      let entry;
      try {
        entry = await fs.lstat(current);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code !== "ENOENT" && code !== "ENOTDIR") throw e;
        entry = null; // nothing is there yet: its location is that of the folder above
      }
      if (entry?.isSymbolicLink()) {
        if (links >= MAX_LINKS) throw unresolved;
        const pointsTo = path.resolve(path.dirname(current), await fs.readlink(current));
        return realLocation(path.join(pointsTo, ...rest.reverse()), links + 1);
      }
      if (entry) throw unresolved; // it exists, and still cannot be resolved
      const parent = path.dirname(current);
      if (parent === current) return target;
      rest.push(path.basename(current));
      current = parent;
    }
  }
}

/** The decision every backend asks for before a tool touches the disk. Paths must be absolute. */
export interface PathGuard {
  policy: PathPolicy;
  mayRead(target: string): Promise<boolean>;
  mayWrite(target: string): Promise<boolean>;
}

const located = (decide: () => Promise<boolean>): Promise<boolean> => decide().catch(() => false);

export function pathGuard(run: Roots): PathGuard {
  const policy = pathPolicy(run);
  // The permitted directories are resolved once per run; the target is resolved on every call.
  let resolved: Promise<PathPolicy> | null = null;
  const real = () =>
    (resolved ??= (async () => ({
      readRoots: await Promise.all(policy.readRoots.map(realLocation)),
      writeDir: policy.writeDir ? await realLocation(policy.writeDir) : null,
    }))());
  return {
    policy,
    // A location that cannot be established is refused, like one that is outside.
    mayRead: async (target) => mayRead(policy, target) && (await located(async () => mayRead(await real(), await realLocation(target)))),
    mayWrite: async (target) => mayWrite(policy, target) && (await located(async () => mayWrite(await real(), await realLocation(target)))),
  };
}
