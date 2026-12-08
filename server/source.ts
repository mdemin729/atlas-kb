import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Kb } from "../shared/types.ts";
import { REPO_DIR } from "./config.ts";
import { isCommitSha } from "./git.ts";
import { parseRepoUrl } from "./providers.ts";

// The code behind a repository knowledge base: the clone a job left in `data/repos/<id>`. A page
// summarises; an answer that depends on a detail (a status code, the order of checks, which field
// carries what) is confirmed here. Ask reads these folders through its agent, and the MCP endpoint
// serves them to other agents, both only for a caller who may read code (`code.read` in policy.ts).
//
// A clone is offered only when it is what the knowledge base says it is: the clone of that
// repository. A folder can hold something else (the knowledge base came from a backup, the folder
// was put there by hand), and its commit can be newer than the pages: an update fetches first and
// publishes last, and one that failed leaves the clone ahead.

export interface Source {
  kb: Kb;
  /** The checkout, absolute. */
  dir: string;
  /** The commit that is checked out. */
  commit: string;
  /** Whether that is the commit the pages were written from. */
  current: boolean;
}

export const sourceDir = (id: string) => path.join(REPO_DIR, id);

/**
 * What a clone is of and which commit it has checked out, read from its `.git` folder without
 * starting git: this is asked for every repository in scope before every answer. Null where there
 * is no clone or it cannot be read this way.
 */
export async function cloneState(dir: string): Promise<{ origin: string | null; commit: string } | null> {
  const gitDir = path.join(dir, ".git");
  const read = (file: string) => readFile(path.join(gitDir, file), "utf8").catch(() => null);
  const head = (await read("HEAD"))?.trim();
  if (!head) return null;
  let commit: string | undefined = head;
  if (head.startsWith("ref:")) {
    const ref = head.slice(4).trim();
    // The name of a branch comes from the repository; it is read as a path only below `refs/heads`.
    if (!ref.startsWith("refs/heads/") || ref.split("/").some((part) => part === ".." || part === "." || part === "")) return null;
    commit =
      (await read(ref))?.trim() ||
      (await read("packed-refs"))
        ?.split("\n")
        .find((line) => line.trim().endsWith(` ${ref}`))
        ?.trim()
        .split(" ")[0];
  }
  if (!commit || !isCommitSha(commit) || commit.length < 40) return null;
  const config = (await read("config")) ?? "";
  const origin = /\[remote "origin"\][^[]*?^\s*url\s*=\s*(.+?)\s*$/m.exec(config)?.[1] ?? null;
  return { origin, commit };
}

/** The clones of these knowledge bases that can be read as their code. Systems have none of their own. */
export async function sourcesOf(list: Kb[]): Promise<Source[]> {
  const found = await Promise.all(
    list
      .filter((kb) => kb.kind === "repo" && kb.repoUrl)
      .map(async (kb): Promise<Source | null> => {
        const dir = sourceDir(kb.id);
        const state = await cloneState(dir);
        // A job clones `<url>.git` of the address as `parseRepoUrl` reads it, which need not be the
        // text of the record (one from a backup, say); a folder with another origin is another
        // repository's clone.
        let url: string;
        try {
          url = parseRepoUrl(kb.repoUrl!).url;
        } catch {
          return null;
        }
        if (!state || state.origin !== `${url}.git`) return null;
        return { kb, dir, commit: state.commit, current: !!kb.commitSha && state.commit === kb.commitSha };
      }),
  );
  return found.filter((source): source is Source => !!source);
}

export const sourceOf = async (kb: Kb): Promise<Source | null> => (await sourcesOf([kb]))[0] ?? null;
