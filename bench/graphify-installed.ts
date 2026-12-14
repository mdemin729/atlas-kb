import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createSdkMcpServer, tool, type HookCallback, type HookJSONOutput, type Options } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { agentEnv } from "../server/agents/claude.ts";
import { BENCH_DIR } from "./paths.ts";

// Graphify as `graphify claude install` sets it up, for a session that loads no settings of this
// machine and has no shell. Three things of Graphify's are passed on as they are: the block it
// writes into CLAUDE.md, the command its hooks run (`graphify hook-guard`), and its command line.
// What the benchmark adds is the one sentence that says how a command is run without a shell.

/** The block `graphify install` writes into CLAUDE.md (Graphify 0.9.129, `always_on/claude-md.md`), unchanged. */
export const INSTALLED_BLOCK = readFileSync(path.join(BENCH_DIR, "graphify", "always-on.md"), "utf8").trim();

export const CLI_SERVER = "graphify";
export const CLI_TOOL = "run";
export const CLI_TOOL_NAME = `mcp__${CLI_SERVER}__${CLI_TOOL}`;

/** The sentence of the benchmark: a session has no shell, so the commands of the block are run by a tool. */
export const NO_SHELL = `This session has no shell. A \`graphify\` command is run by the tool \`${CLI_TOOL_NAME}\`: its \`command\` is what follows \`graphify\` on the command line.`;

/** What an installed session gets after the system prompt of the harness. */
export const INSTALLED_PROMPT = `${INSTALLED_BLOCK}\n\n${NO_SHELL}`;

/** The commands that read the graph and change nothing but Graphify's own record that a query was made. */
export const READ_COMMANDS = ["query", "explain", "path", "affected", "section", "def", "callers", "callees", "chain", "importers", "tests", "outline", "god-nodes", "cycles"];
/** The commands after which Graphify's hooks take a session for oriented (`_touch_query_stamp` in its `cli.py`). */
const ORIENTING = ["query", "explain", "path", "section"];

const COMMAND = process.env.ATLAS_BENCH_GRAPHIFY ?? "graphify";
const MAX_OUTPUT = 60_000;

/** A command line as a shell would split it: spaces separate, quotes keep together, nothing is expanded. */
export function splitCommand(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quote: string | null = null;
  let open = false;
  for (const ch of line.trim()) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      open = true;
    } else if (/\s/.test(ch)) {
      if (current || open) out.push(current);
      current = "";
      open = false;
    } else current += ch;
  }
  if (current || open) out.push(current);
  return out;
}

/** The arguments of a command the tool will run, or why it will not. */
export function readCommand(line: string): { args: string[] } | { refused: string } {
  const args = splitCommand(line);
  if (args[0] === "graphify") args.shift();
  const [name] = args;
  if (!name || !READ_COMMANDS.includes(name)) return { refused: `Only these commands are run here: ${READ_COMMANDS.join(", ")}.` };
  // The graph is the one of this project; another file is not for a session to choose.
  if (args.some((arg) => /^--(graph|memory-dir|out|output)\b/.test(arg))) return { refused: "The graph of this project is read as it is: leave out --graph." };
  return { args };
}

function graphifyEnv(extra: Record<string, string> = {}): Record<string, string | undefined> {
  const env = agentEnv();
  // `callers` checks itself against ripgrep, which a machine may keep off the path.
  const rg = process.env.ATLAS_BENCH_RG_DIR;
  return {
    ...env,
    ...(rg ? { PATH: `${rg}${path.delimiter}${env.PATH ?? process.env.PATH ?? ""}` } : {}),
    GRAPHIFY_BACKEND: "none",
    GRAPHIFY_QUERY_LOG_DISABLE: "1",
    GRAPHIFY_MAX_GRAPH_BYTES: "4GB",
    PYTHONHASHSEED: "0",
    PYTHONIOENCODING: "utf-8",
    PYTHONUTF8: "1",
    ...extra,
  };
}

function execute(args: string[], cwd: string, input: string | null, env: Record<string, string | undefined>, timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(COMMAND, args, { cwd, env: env as NodeJS.ProcessEnv, windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: `${stderr}${e.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    child.stdin.end(input ?? "");
  });
}

/** What one session's hooks and commands did. */
export interface InstalledState {
  oriented: boolean;
  nudges: number;
  denials: number;
}

/** The tool that stands for a shell that can only run `graphify`. */
export function cliServer(cwd: string, state: InstalledState) {
  return createSdkMcpServer({
    name: CLI_SERVER,
    tools: [
      tool(
        CLI_TOOL,
        `Runs one \`graphify\` command in the project directory and returns what it prints. \`command\` is the command line after \`graphify\`, for example \`callers Foo.bar --depth 2\`. Commands that read the graph: ${READ_COMMANDS.join(", ")}.`,
        { command: z.string().describe("The command line after `graphify`") },
        async ({ command }) => {
          const parsed = readCommand(command);
          if ("refused" in parsed) return { content: [{ type: "text" as const, text: parsed.refused }], isError: true };
          const { code, stdout, stderr } = await execute(parsed.args, cwd, null, graphifyEnv(), 180_000);
          if (ORIENTING.includes(parsed.args[0]) && code === 0) state.oriented = true;
          const text = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join("\n") || `(no output, exit code ${code})`;
          return { content: [{ type: "text" as const, text: text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n[output cut at ${MAX_OUTPUT} characters]` : text }], isError: code !== 0 && code !== 3 && code !== 4 };
        },
        { alwaysLoad: true },
      ),
    ],
  });
}

/**
 * The hooks `graphify install` registers, run as it registers them: `graphify hook-guard search`
 * before a Grep and `graphify hook-guard read` before a Read or a Glob, with the call on standard
 * input, and what the command prints handed back to the harness.
 *
 * Graphify keeps one mark per project of when a query was last made, and while it is fresh its hooks
 * stay quiet. The sessions of a benchmark share the project directory, so the mark of one would
 * silence the hooks of all the others. Each call therefore tells the command whether this session
 * has made a query: the mark never counts for one that has not, and always for one that has.
 */
export function installedHooks(cwd: string, strict: boolean, state: InstalledState): Options["hooks"] {
  const stamp = path.join(cwd, "graphify-out", "cache", "last_query_stamp");
  const out = path.join(cwd, "graphify-out");
  const guard =
    (kind: "search" | "read"): HookCallback =>
    async (input) => {
      if (input.hook_event_name !== "PreToolUse") return {};
      // The benchmark's own rule, before Graphify's: the graph is one line of hundreds of megabytes,
      // and a Read or a Grep of it as text would end the session. Only the report is a file to read.
      const asked = input.tool_input as { file_path?: unknown; path?: unknown };
      const target = typeof asked.file_path === "string" ? asked.file_path : typeof asked.path === "string" ? asked.path : null;
      if (target && input.tool_name !== "Glob") {
        const real = path.resolve(cwd, target);
        if ((real === out || real.startsWith(out + path.sep)) && path.basename(real) !== "GRAPH_REPORT.md") {
          return {
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              permissionDecision: "deny",
              permissionDecisionReason: "The files of graphify-out/ other than GRAPH_REPORT.md are read with `graphify` commands, not as text.",
            },
          };
        }
      }
      if (state.oriented && !existsSync(stamp)) {
        mkdirSync(path.dirname(stamp), { recursive: true });
        writeFileSync(stamp, String(Date.now() / 1000));
      }
      const { stdout } = await execute(
        ["hook-guard", kind, ...(strict ? ["--strict"] : [])],
        cwd,
        JSON.stringify({ session_id: input.session_id, hook_event_name: "PreToolUse", cwd, tool_name: input.tool_name, tool_input: input.tool_input }),
        graphifyEnv({ CLAUDE_PROJECT_DIR: cwd, GRAPHIFY_HOOK_STRICT_TTL: state.oriented ? "1000000000" : "0" }),
        30_000,
      );
      if (!stdout.trim()) return {};
      try {
        const output = JSON.parse(stdout) as HookJSONOutput & { hookSpecificOutput?: { permissionDecision?: string } };
        if (output.hookSpecificOutput?.permissionDecision === "deny") state.denials++;
        else state.nudges++;
        return output;
      } catch {
        return {};
      }
    };
  return {
    PreToolUse: [
      { matcher: "Grep", hooks: [guard("search")] },
      { matcher: "Read|Glob", hooks: [guard("read")] },
    ],
  };
}
