import { promises as fs } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { denial, pathGuard, resolveToolPath } from "./guard.ts";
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
};

type Run = Pick<AgentRun, "cwd" | "readDirs" | "writeDir">;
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
// can be hostile, and a JavaScript regular expression can take exponential time on the thread that
// serves the whole API. So all matching runs inside a vm call with a deadline, which V8 can
// interrupt in the middle of a match, and one tool call has one budget for all of its matching.
const sandbox = vm.createContext({});
const filter = new vm.Script(
  "(() => { const out = []; for (let i = 0; i < texts.length && out.length < max; i++) if (re.test(texts[i])) out.push(i); return out; })()",
);

class TooSlow extends Error {}

/** Indexes of the texts that match, at most `max` of them. Spends from `budget` and throws TooSlow when it is used up. */
function matching(expression: RegExp, texts: string[], budget: { ms: number }, max = Number.MAX_SAFE_INTEGER): number[] {
  if (texts.length === 0 || max <= 0) return [];
  if (budget.ms <= 0) throw new TooSlow();
  const started = performance.now();
  Object.assign(sandbox, { re: expression, texts, max });
  try {
    return Array.from(filter.runInContext(sandbox, { timeout: Math.max(1, Math.ceil(budget.ms)) }) as number[]);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ERR_SCRIPT_EXECUTION_TIMEOUT") throw new TooSlow();
    throw e;
  } finally {
    budget.ms -= performance.now() - started;
    Object.assign(sandbox, { re: null, texts: null });
  }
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

  /** Every file under a directory, not following symbolic links and not entering `.git`. */
  async function* walk(root: string): AsyncGenerator<string> {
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
        if (++seen > LIMITS.walkEntries) return;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== ".git") queue.push(full);
        } else if (entry.isFile()) yield full;
      }
    }
  }

  async function list(root: string): Promise<string[]> {
    const files: string[] = [];
    for await (const file of walk(root)) files.push(file);
    return files;
  }

  const guarded = async (work: () => Promise<string>): Promise<string> => {
    try {
      return await work();
    } catch (e) {
      const error = e as NodeJS.ErrnoException;
      if (e instanceof Refused) return `Error: ${error.message}`;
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
          return entries.length === 0 ? "(empty directory)" : entries.slice(0, 500).join("\n") + (entries.length > 500 ? `\n(${entries.length - 500} more entries)` : "");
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
        const shown = lines.slice(start - 1, start - 1 + count);
        if (shown.length === 0) return lines.length === 0 ? "(empty file)" : `Error: the file has ${lines.length} lines.`;
        const body = shown
          .map((line, i) => `${start + i}\t${line.length > LIMITS.lineChars ? `${line.slice(0, LIMITS.lineChars)}…` : line}`)
          .join("\n");
        const end = start + shown.length - 1;
        return end < lines.length ? `${body}\n(lines ${start}-${end} of ${lines.length}; pass offset=${end + 1} to continue)` : body;
      }),

    glob: (input) =>
      guarded(async () => {
        const root = locate(input.path);
        onUse({ type: "tool", tool: "Glob", path: input.path ? root : null, pattern: input.pattern });
        await checkRead(root);
        const files = await list(root);
        const hits = matching(globToRegExp(input.pattern), files.map((file) => posix(path.relative(root, file))), { ms: LIMITS.matchMs }, LIMITS.globResults + 1);
        if (hits.length === 0) return "No files match.";
        const found = hits.slice(0, LIMITS.globResults).map((i) => show(files[i]));
        return (
          found.sort().join("\n") +
          (hits.length > LIMITS.globResults ? `\n(more than ${LIMITS.globResults} files match; narrow the pattern or the path)` : "")
        );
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
        const budget = { ms: LIMITS.matchMs };
        let files = [root];
        if (!(await fs.stat(root)).isFile()) {
          files = await list(root);
          if (input.include) {
            const included = matching(globToRegExp(input.include), files.map((file) => posix(path.relative(root, file))), budget);
            files = included.map((i) => files[i]);
          }
        }
        const matches: string[] = [];
        for (const file of files) {
          if (matches.length > LIMITS.grepMatches) break;
          const stat = await fs.stat(file).catch(() => null);
          if (!stat || stat.size > LIMITS.grepFileBytes) continue;
          const buffer = await fs.readFile(file).catch(() => null);
          if (!buffer || looksBinary(buffer)) continue;
          const lines = buffer.toString("utf8").split(/\r?\n/);
          // One match more than is shown, to know whether there are more.
          for (const i of matching(expression, lines, budget, LIMITS.grepMatches + 1 - matches.length)) {
            const text = lines[i].trim();
            matches.push(`${show(file)}:${i + 1}: ${text.length > 300 ? `${text.slice(0, 300)}…` : text}`);
          }
        }
        if (matches.length === 0) return "No matches.";
        return (
          matches.slice(0, LIMITS.grepMatches).join("\n") +
          (matches.length > LIMITS.grepMatches ? `\n(more than ${LIMITS.grepMatches} matches; narrow the pattern, the path or include)` : "")
        );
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
