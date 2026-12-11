import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";

export class GitError extends Error {
  /** True when retrying with a fresh clone cannot help (no access, wrong URL). */
  fatal = false;
}

function git(args: string[], opts: { cwd?: string; env?: Record<string, string>; timeoutMs?: number } = {}) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      "git",
      // A repository is untrusted input and may contain symbolic links that point outside it.
      // With core.symlinks=false git checks a link out as a small text file holding its target,
      // on every platform, so nothing in a clone leads anywhere else.
      ["-c", "core.longpaths=true", "-c", "core.symlinks=false", ...args],
      {
        cwd: opts.cwd,
        timeout: opts.timeoutMs ?? 15 * 60_000,
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true,
        env: {
          ...process.env,
          // Never block on an interactive prompt: fail fast and tell the user to add a token.
          GIT_TERMINAL_PROMPT: "0",
          GCM_INTERACTIVE: "never",
          ...opts.env,
        },
      },
      (err, stdout, stderr) => {
        if (err) reject(toGitError(stderr || err.message));
        else resolve(stdout.trim());
      },
    );
  });
}

function toGitError(stderr: string): GitError {
  const text = stderr.trim();
  let message = text.split("\n").slice(-4).join("\n");
  let fatal = false;
  if (/Authentication failed|could not read Username|terminal prompts disabled|HTTP Basic: Access denied|error: 403/i.test(text)) {
    message = "No access to the repository. For private repositories add a connection with an access token on the Connections page.";
    fatal = true;
  } else if (/Repository not found|repository '.*' not found|does not appear to be a git repository/i.test(text)) {
    message = "Repository not found (or it is private and no token is configured for its host).";
    fatal = true;
  }
  const error = new GitError(message);
  error.fatal = fatal;
  return error;
}

export async function gitVersion(): Promise<string | null> {
  try {
    return (await git(["--version"], { timeoutMs: 10_000 })).replace("git version ", "");
  } catch {
    return null;
  }
}

export interface SyncResult {
  sha: string;
  branch: string;
  /** True when the clone already existed and was only fast-forwarded. */
  reused: boolean;
}

/**
 * Brings the local clone to the tip of the tracked branch.
 * A blobless partial clone keeps full commit/tree history (so two commits can
 * be diffed by name later) while downloading file contents only for the checkout.
 */
export async function syncRepo(opts: {
  url: string;
  dir: string;
  branch?: string | null;
  env?: Record<string, string>;
}): Promise<SyncResult> {
  const { url, dir, env } = opts;
  // A folder may hold the clone of another repository: the knowledge base came from a backup, or
  // its folder was put there by hand. Such a clone is replaced, never fetched under this name.
  const cloneOf = existsSync(path.join(dir, ".git")) ? await git(["config", "--get", "remote.origin.url"], { cwd: dir }).catch(() => null) : null;
  if (cloneOf === `${url}.git`) {
    try {
      const branch = await git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir });
      if (branch === "HEAD") {
        // The clone is of a tag, which is on no branch: the tag is fetched by its own name. The
        // name follows `refs/tags/`, so git cannot read it as an option.
        if (!opts.branch) throw new GitError("The clone is on no branch, and the knowledge base names none.");
        await git(["fetch", "origin", `refs/tags/${opts.branch}`], { cwd: dir, env });
        await git(["reset", "--hard", "FETCH_HEAD"], { cwd: dir, env });
        return { sha: await git(["rev-parse", "HEAD"], { cwd: dir }), branch: opts.branch, reused: true };
      }
      await git(["fetch", "--prune", "origin"], { cwd: dir, env });
      await git(["reset", "--hard", `origin/${branch}`], { cwd: dir, env });
      return { sha: await git(["rev-parse", "HEAD"], { cwd: dir }), branch, reused: true };
    } catch (e) {
      if (!(e instanceof GitError) || e.fatal) throw e;
      // A damaged clone is cheaper to replace than to repair.
    }
  }
  // An answer may be reading a file of the old clone at this moment (Ask, the MCP endpoint).
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const args = ["clone", "--filter=blob:none", "--single-branch", "--no-tags"];
  if (opts.branch) args.push("--branch", opts.branch);
  await git([...args, `${url}.git`, dir], { env });
  const head = await git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir });
  return {
    sha: await git(["rev-parse", "HEAD"], { cwd: dir }),
    // A tag can be named in place of a branch. Its checkout is on no branch, and git calls that
    // HEAD: the name the knowledge base was given is what it keeps, or the next job could not
    // clone it again.
    branch: head === "HEAD" && opts.branch ? opts.branch : head,
    reused: false,
  };
}

/** Whether a text is a commit hash, whole or abbreviated, and so cannot be read by git as an option or a path. */
export const isCommitSha = (text: string) => /^[0-9a-f]{7,64}$/i.test(text);

export interface DiffSummary {
  /** Lines of `git diff --name-status`, e.g. "M\tsrc/app.ts". */
  files: string[];
  /** One-line commit subjects between the two revisions. */
  commits: string[];
  truncated: boolean;
}

/** What changed between the commit a wiki was built from and the current one; null if it cannot be computed. */
export async function diffSummary(dir: string, fromSha: string, toSha: string): Promise<DiffSummary | null> {
  // Both are handed to git as arguments, and a record may say anything: only a commit hash is one.
  if (!isCommitSha(fromSha) || !isCommitSha(toSha)) return null;
  try {
    const names = await git(["diff", "--name-status", "--no-renames", fromSha, toSha], { cwd: dir });
    const log = await git(["log", "--no-merges", "--format=%h %s", "-n", "40", `${fromSha}..${toSha}`], { cwd: dir });
    const files = names ? names.split("\n") : [];
    const MAX = 400;
    return { files: files.slice(0, MAX), commits: log ? log.split("\n") : [], truncated: files.length > MAX };
  } catch {
    return null;
  }
}

/** The path of every file tracked at the commit a clone is at, from git's own list: no link is followed and no file is read. */
export async function trackedFiles(dir: string): Promise<string[]> {
  const out = await git(["ls-tree", "-r", "--name-only", "-z", "HEAD"], { cwd: dir });
  return out.split("\0").filter(Boolean);
}
