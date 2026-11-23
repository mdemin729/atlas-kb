import { promises as fs } from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { isInside } from "../paths.ts";
import { denial, pathGuard, resolveToolPath } from "./guard.ts";
import type { MatchReply, MatchRequest } from "./match-worker.ts";
import type { AgentEvent, AgentRun } from "./types.ts";

// The five file tools, implemented by Atlas, for backends that bring a model loop but no tools of
// their own. They are the whole surface such an agent has: there is nothing here that runs a
// command or opens a connection, and every path goes through guard.ts before the disk is touched.
//
// Every tool returns text for the model. A failure is text too, starting with "Error:", so that
// the model can correct the call instead of the run ending.

export interface FileTools {
  /** A file with line numbers, or the entries of a directory. */
  read(input: { path: string; offset?: number; limit?: number }): Promise<string>;
  /** Files whose path matches a glob pattern. */
  glob(input: { pattern: string; path?: string }): Promise<string>;
  /** Lines that match a regular expression. */
  grep(input: { pattern: string; path?: string; include?: string; ignore_case?: boolean }): Promise<string>;
  /** Creates or replaces a file. */
  write(input: { path: string; content: string }): Promise<string>;
  /** Replaces an exact piece of text in a file. */
  edit(input: { path: string; old_string: string; new_string: string; replace_all?: boolean }): Promise<string>;
}

/** What the tools promise in their descriptions; backends quote these to the model. */
export const LIMITS = {
  readLines: 2000,
  lineChars: 2000,
  fileBytes: 2_000_000,
  globResults: 300,
  grepMatches: 200,
  grepFileBytes: 1_000_000,
  walkEntries: 50_000,
  /** Time one tool call may spend matching patterns, all files together. */
  matchMs: 2000,
  /** Size of one result. Everything a tool returns stays in the conversation, and is sent again with every later step. */
  resultChars: 60_000,
};

type Run = Pick<AgentRun, "cwd" | "readDirs" | "writeDir"> & { signal?: AbortSignal };
type ToolEvent = Extract<AgentEvent, { type: "tool" }>;

const posix = (p: string) => p.split(path.sep).join("/");

/**
 * Turns a glob into a regular expression over a forward-slash relative path. Supports `**`, `*`, `?`,
 * `[...]` and `{a,b}`. A pattern without a slash matches a file name at any depth, the way most
 * people write `*.ts`.
 */
export function globToRegExp(pattern: string): RegExp {
  let glob = posix(pattern.trim()).replace(/^\.\//, "");
  if (!glob.includes("/")) glob = `**/${glob}`;
  let out = "";
  let braces = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        // "**/" spans any number of directories, including none; a trailing "**" spans everything.
        if (glob[i + 2] === "/") (out += "(?:[^/]+/)*"), (i += 2);
        else (out += ".*"), (i += 1);
      } else out += "[^/]*";
    } else if (c === "?") out += "[^/]";
    else if (c === "[") {
      const end = glob.indexOf("]", i + 1);
      if (end < 0) out += "\\[";
      else (out += `[${glob.slice(i + 1, end).replace(/\\/g, "\\\\").replace(/^!/, "^")}]`), (i = end);
    } else if (c === "{") (out += "(?:"), braces++;
    else if (c === "}" && braces > 0) (out += ")"), braces--;
    else if (c === "," && braces > 0) out += "|";
    else out += c.replace(/[.+^$()|\\]/g, "\\$&");
  }
  return new RegExp(`^${out}${")".repeat(braces)}$`, process.platform === "win32" ? "i" : "");
}

// A pattern comes from the model and the text it is matched against comes from a repository; either
// can be hostile, and a JavaScript regular expression can take exponential time. So all matching
// happens in a worker thread (match-worker.ts): the thread that serves the API is never held up,
// and a match that runs past its deadline is stopped by ending the worker. One tool call has one
// budget for all of its matching.

class TooSlow extends Error {}
/** The run the tool call belongs to was cancelled. */
class Cancelled extends Error {}

/** What one tool call may spend on matching, and the signal that ends its run. */
interface Budget {
  ms: number;
  signal?: AbortSignal;
}

let worker: { thread: Worker; online: Promise<void> } | null = null;
/** The worker takes one request at a time, so that a deadline measures matching and not waiting. */
let queue: Promise<unknown> = Promise.resolve();

function matchWorker() {
  if (!worker) {
    const thread = new Worker(new URL("./match-worker.ts", import.meta.url));
    thread.unref(); // an idle worker must not keep the process alive
    const started = { thread, online: new Promise<void>((resolve) => thread.once("online", resolve)) };
    thread.once("exit", () => {
      if (worker === started) worker = null;
    });
    worker = started;
  }
  return worker;
}

async function match(request: MatchRequest, budget: Budget): Promise<MatchReply> {
  // A request may have waited in the queue behind others; a run that was cancelled meanwhile gets no turn.
  if (budget.signal?.aborted) throw new Cancelled();
  if (budget.ms <= 0) throw new TooSlow();
  const { thread, online } = matchWorker();
  // While it has work the worker counts as activity of the process; idle, it does not (see matchWorker).
  thread.ref();
  let began = performance.now();
  try {
    await online; // starting a thread is not the pattern's fault
    began = performance.now();
    return await new Promise<MatchReply>((resolve, reject) => {
      // The only way to stop a regular expression in the middle. The next request starts a new worker.
      const stop = (why: Error) => {
        if (worker?.thread === thread) worker = null;
        void thread.terminate();
        settle(() => reject(why));
      };
      const timer = setTimeout(() => stop(new TooSlow()), Math.max(1, Math.ceil(budget.ms)));
      const onAbort = () => stop(new Cancelled());
      const onMessage = (reply: MatchReply) => settle(() => resolve(reply));
      const onError = (error: Error) => settle(() => reject(error));
      const onExit = () => settle(() => reject(new Error("the search worker stopped unexpectedly")));
      const settle = (finish: () => void) => {
        clearTimeout(timer);
        budget.signal?.removeEventListener("abort", onAbort);
        thread.off("message", onMessage).off("error", onError).off("exit", onExit);
        finish();
      };
      thread.on("message", onMessage).on("error", onError).on("exit", onExit);
      budget.signal?.addEventListener("abort", onAbort, { once: true });
      if (budget.signal?.aborted) return onAbort();
      thread.postMessage(request);
    });
  } finally {
    budget.ms -= performance.now() - began;
    thread.unref();
  }
}

/** Indexes of the texts that match, at most `max` of them. Spends from `budget` and throws TooSlow when it is used up. */
function matching(expression: RegExp, texts: string[], budget: Budget, max = Number.MAX_SAFE_INTEGER): Promise<number[]> {
  if (texts.length === 0 || max <= 0) return Promise.resolve([]);
  const turn = queue.then(() => match({ source: expression.source, flags: expression.flags, texts, max }, budget));
  queue = turn.catch(() => {});
  return turn;
}

/** The leading lines that fit the size one result may have; always at least one. */
function fit(lines: string[]): string[] {
  let size = 0;
  for (let i = 0; i < lines.length; i++) {
    size += lines[i].length + 1;
    if (size > LIMITS.resultChars && i > 0) return lines.slice(0, i);
  }
  return lines;
}

const looksBinary = (buffer: Buffer) => buffer.subarray(0, 8000).includes(0);

export function createFileTools(run: Run, onUse: (event: ToolEvent) => void): FileTools {
  // Decides every path twice, as written and at its real location, so that a symbolic link inside
  // a repository cannot lead a read or a write out of the permitted directories.
  const guard = pathGuard(run);
  const policy = guard.policy;

  class Refused extends Error {}

  /** Where a call points. The call is reported before it is checked, so a refused attempt is visible too. */
  const locate = (raw: unknown) => resolveToolPath(raw, run.cwd);

  async function checkRead(target: string): Promise<void> {
    if (!(await guard.mayRead(target))) throw new Refused(denial(policy));
  }

  async function checkWrite(target: string): Promise<void> {
    if (!(await guard.mayWrite(target))) throw new Refused(denial(policy));
  }

  /** Paths are shown the way the model can pass them back: relative to the working directory when inside it. */
  const show = (target: string) => {
    const relative = path.relative(run.cwd, target);
    return relative === "" ? "." : relative.startsWith("..") || path.isAbsolute(relative) ? target : posix(relative);
  };

  /** Every file under a directory, not following symbolic links and not entering `.git`; `complete` unless the walk reached its limit. */
  async function walk(root: string): Promise<{ files: string[]; complete: boolean }> {
    const files: string[] = [];
    const queue = [root];
    let seen = 0;
    while (queue.length > 0) {
      const dir = queue.shift()!;
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (++seen > LIMITS.walkEntries) return { files, complete: false };
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== ".git") queue.push(full);
        } else if (entry.isFile()) files.push(full);
      }
    }
    return { files, complete: true };
  }

  // The inventory of the run: what a directory holds is found once. An agent searches dozens of
  // times, mostly from the same directory, and each search would otherwise walk the tree again.
  // What a run reads does not change under it (a clone, a published wiki), except through its own
  // writes, and those drop the listings they belong to.
  const inventory = new Map<string, { files: string[]; complete: boolean }>();
  /** Counts the writes of the run, so that a walk that a write overtook is not kept. */
  let writes = 0;

  async function list(root: string): Promise<string[]> {
    const known = inventory.get(root);
    if (known) return known.files;
    // A listing of a directory above answers for this one, unless that walk stopped at its limit.
    // The order is the same as a walk of this directory would give.
    let listing: { files: string[]; complete: boolean } | null = null;
    for (const [dir, above] of inventory) {
      if (!above.complete || !isInside(dir, root)) continue;
      listing = { files: above.files.filter((file) => isInside(root, file)), complete: true };
      break;
    }
    if (!listing) {
      const before = writes;
      listing = await walk(root);
      if (before !== writes) return listing.files; // tool calls of one step run together: this walk may have missed the file
    }
    inventory.set(root, listing);
    return listing.files;
  }

  /**
   * A file that was just written may be new: every listing that would contain it is taken again,
   * and so is every listing below one of those, so that a directory and the ones inside it agree.
   */
  function forget(target: string): void {
    writes++;
    const stale = [...inventory.keys()].filter((dir) => isInside(dir, target));
    for (const dir of [...inventory.keys()]) if (stale.some((above) => isInside(above, dir))) inventory.delete(dir);
  }

  const CANCELLED = "Error: the run was cancelled.";
  /** What one tool call may spend on matching. */
  const matchBudget = (): Budget => ({ ms: LIMITS.matchMs, signal: run.signal });

  const guarded = async (work: () => Promise<string>): Promise<string> => {
    // The model loop may still hand over the rest of a step's calls after the run was cancelled.
    if (run.signal?.aborted) return CANCELLED;
    try {
      return await work();
    } catch (e) {
      const error = e as NodeJS.ErrnoException;
      if (e instanceof Refused) return `Error: ${error.message}`;
      if (e instanceof Cancelled) return CANCELLED;
      if (e instanceof TooSlow) {
        return "Error: the pattern took too long to match and was stopped. Simplify it: nested repetition such as (a+)+ or many wildcards in a row is the usual cause.";
      }
      if (error.code === "ENOENT") return "Error: no such file or directory.";
      if (error.code === "EISDIR") return "Error: that is a directory.";
      return `Error: ${error.message.split("\n")[0].slice(0, 300)}`;
    }
  };

  return {
    read: (input) =>
      guarded(async () => {
        const target = locate(input.path);
        onUse({ type: "tool", tool: "Read", path: target, pattern: null });
        await checkRead(target);
        const stat = await fs.stat(target);
        if (stat.isDirectory()) {
          const entries = (await fs.readdir(target, { withFileTypes: true }))
            .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
            .sort();
          if (entries.length === 0) return "(empty directory)";
          const shown = fit(entries.slice(0, 500));
          return shown.join("\n") + (entries.length > shown.length ? `\n(${entries.length - shown.length} more entries; use glob to find one by name)` : "");
        }
        if (stat.size > LIMITS.fileBytes) {
          return `Error: the file is ${Math.round(stat.size / 1000)} kB, larger than the ${LIMITS.fileBytes / 1_000_000} MB that can be read. Use grep to find the part you need.`;
        }
        const buffer = await fs.readFile(target);
        if (looksBinary(buffer)) return "Error: this is a binary file.";
        const lines = buffer.toString("utf8").split(/\r?\n/);
        if (lines.at(-1) === "") lines.pop();
        const start = Math.max(1, Math.floor(input.offset ?? 1));
        const count = Math.min(LIMITS.readLines, Math.max(1, Math.floor(input.limit ?? LIMITS.readLines)));
        const wanted = lines.slice(start - 1, start - 1 + count);
        if (wanted.length === 0) return lines.length === 0 ? "(empty file)" : `Error: the file has ${lines.length} lines.`;
        // Fewer lines than asked for when they are long: the note below says where to continue.
        const shown = fit(wanted.map((line, i) => `${start + i}\t${line.length > LIMITS.lineChars ? `${line.slice(0, LIMITS.lineChars)}…` : line}`));
        const body = shown.join("\n");
        const end = start + shown.length - 1;
        return end < lines.length ? `${body}\n(lines ${start}-${end} of ${lines.length}; pass offset=${end + 1} to continue)` : body;
      }),

    glob: (input) =>
      guarded(async () => {
        const root = locate(input.path);
        onUse({ type: "tool", tool: "Glob", path: input.path ? root : null, pattern: input.pattern });
        await checkRead(root);
        const files = await list(root);
        const hits = await matching(globToRegExp(input.pattern), files.map((file) => posix(path.relative(root, file))), matchBudget(), LIMITS.globResults + 1);
        if (hits.length === 0) return "No files match.";
        const found = hits.slice(0, LIMITS.globResults).map((i) => show(files[i])).sort();
        const shown = fit(found);
        const note =
          shown.length < found.length
            ? `\n(the first ${shown.length} of the files that match; narrow the pattern or the path to see the others)`
            : hits.length > LIMITS.globResults
              ? `\n(more than ${LIMITS.globResults} files match; narrow the pattern or the path)`
              : "";
        return shown.join("\n") + note;
      }),

    grep: (input) =>
      guarded(async () => {
        const root = locate(input.path);
        onUse({ type: "tool", tool: "Grep", path: input.path ? root : null, pattern: input.pattern });
        await checkRead(root);
        let expression: RegExp;
        try {
          expression = new RegExp(input.pattern, input.ignore_case ? "i" : "");
        } catch (e) {
          return `Error: not a valid regular expression (${(e as Error).message}).`;
        }
        const budget = matchBudget();
        let files = [root];
        const single = (await fs.stat(root)).isFile();
        if (!single) {
          files = await list(root);
          if (input.include) {
            const included = await matching(globToRegExp(input.include), files.map((file) => posix(path.relative(root, file))), budget);
            files = included.map((i) => files[i]);
          }
        }
        // The listing may be as old as the run, and a file is read by its name: where each folder
        // really is gets checked again, once per search, and a name that has become a link is skipped.
        const inPlace = new Map<string, Promise<boolean>>();
        const stillThere = (dir: string) => inPlace.get(dir) ?? (inPlace.set(dir, guard.mayRead(dir)), inPlace.get(dir)!);
        const matches: string[] = [];
        for (const file of files) {
          if (matches.length > LIMITS.grepMatches) break;
          if (run.signal?.aborted) throw new Cancelled();
          // A file that was named in the call has just been checked itself, and may be a link.
          const stat = await (single ? fs.stat(file) : fs.lstat(file)).catch(() => null);
          if (!stat || !stat.isFile() || stat.size > LIMITS.grepFileBytes) continue;
          if (!single && !(await stillThere(path.dirname(file)))) continue;
          const buffer = await fs.readFile(file).catch(() => null);
          if (!buffer || looksBinary(buffer)) continue;
          const lines = buffer.toString("utf8").split(/\r?\n/);
          // One match more than is shown, to know whether there are more.
          for (const i of await matching(expression, lines, budget, LIMITS.grepMatches + 1 - matches.length)) {
            const text = lines[i].trim();
            matches.push(`${show(file)}:${i + 1}: ${text.length > 300 ? `${text.slice(0, 300)}…` : text}`);
          }
        }
        if (matches.length === 0) return "No matches.";
        const found = matches.slice(0, LIMITS.grepMatches);
        const shown = fit(found);
        const note =
          shown.length < found.length
            ? `\n(the first ${shown.length} matches; narrow the pattern, the path or include to see the others)`
            : matches.length > LIMITS.grepMatches
              ? `\n(more than ${LIMITS.grepMatches} matches; narrow the pattern, the path or include)`
              : "";
        return shown.join("\n") + note;
      }),

    write: (input) =>
      guarded(async () => {
        if (!input.path) return "Error: a file path is required.";
        const target = locate(input.path);
        onUse({ type: "tool", tool: "Write", path: target, pattern: null });
        await checkWrite(target);
        if (typeof input.content !== "string") return "Error: content is required.";
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, input.content, "utf8");
        forget(target);
        return `Wrote ${show(target)} (${input.content.split("\n").length} lines).`;
      }),

    edit: (input) =>
      guarded(async () => {
        if (!input.path) return "Error: a file path is required.";
        const target = locate(input.path);
        onUse({ type: "tool", tool: "Edit", path: target, pattern: null });
        await checkWrite(target);
        if (!input.old_string) return "Error: old_string is required. Use write to create a file.";
        if (input.old_string === input.new_string) return "Error: old_string and new_string are the same.";
        const before = await fs.readFile(target, "utf8");
        const count = before.split(input.old_string).length - 1;
        if (count === 0) return "Error: old_string was not found in the file. Read the file and copy the text exactly, including whitespace.";
        if (count > 1 && !input.replace_all) {
          return `Error: old_string occurs ${count} times. Include more surrounding text to make it unique, or set replace_all.`;
        }
        const after = input.replace_all ? before.split(input.old_string).join(input.new_string) : before.replace(input.old_string, () => input.new_string);
        await fs.writeFile(target, after, "utf8");
        return `Edited ${show(target)} (${count} replacement${count === 1 ? "" : "s"}).`;
      }),
  };
}
