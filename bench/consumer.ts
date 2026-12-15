import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { cp } from "node:fs/promises";
import path from "node:path";
import { createSdkMcpServer, query, tool, type HookCallback, type Options } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { agentEnv, READ_TOOLS } from "../server/agents/claude.ts";
import { pathGuard, resolveToolPath } from "../server/agents/guard.ts";
import { CLAUDE_PATH } from "../server/config.ts";
import { CLI_SERVER, CLI_TOOL_NAME, INSTALLED_PROMPT, cliServer, installedHooks, type InstalledState } from "./graphify-installed.ts";
import { FETCH_TOOL, LIST_TOOL, WORKSPACE_SERVER } from "./prompt.ts";
import type { Arm, RunRecord, RunStatus, Usage } from "./types.ts";

// One benchmarked session: Claude Code, driven through the Agent SDK, with nothing of this machine's
// own setup in it. The session is the "consumer" of the knowledge bases, not the agent that writes
// them, so it is built here and not through server/agent.ts. What it shares with the application is
// the rule about where an agent may read.

/**
 * By default no settings file is loaded: no CLAUDE.md, memory, hooks, plugins or MCP servers of the
 * user. A machine that keeps its model provider in the `env` block of ~/.claude/settings.json sets
 * ATLAS_BENCH_SETTINGS=user, and then gets the user's CLAUDE.md in every arm as well.
 */
const SETTING_SOURCES: Options["settingSources"] = process.env.ATLAS_BENCH_SETTINGS === "user" ? ["user"] : [];

export const MCP_SERVER = "atlas";
const MCP_PREFIX = `mcp__${MCP_SERVER}__`;
/** The tools of the server that read a repository's code; the others read the wikis. */
export const CODE_TOOLS = ["search_code", "read_file", "find_files"].map((name) => `${MCP_PREFIX}${name}`);
/** The Graphify server of the arms that have a graph, and its tools that reach GitHub through `gh`. */
export const GRAPH_SERVER = "graphify";
const GRAPH_PREFIX = `mcp__${GRAPH_SERVER}__`;
const GRAPH_NETWORK_TOOLS = ["list_prs", "get_pr_impact", "triage_prs"].map((name) => `${GRAPH_PREFIX}${name}`);
export const FETCH_TOOL_NAME = `mcp__${WORKSPACE_SERVER}__${FETCH_TOOL}`;
export const LIST_TOOL_NAME = `mcp__${WORKSPACE_SERVER}__${LIST_TOOL}`;

export interface ConsumerRun {
  arm: Arm;
  prompt: string;
  /** Working directory: the workspace with the checkouts, or an empty directory. */
  cwd: string;
  mcpUrl: string;
  /**
   * For an arm with a graph: the `graph.json` a Graphify MCP server is started on, one per session and
   * over stdio. Its HTTP transport served one graph to every session until the first connection that
   * was reset, which ends its accept loop on Windows.
   */
  graph?: string;
  /** For an arm that fetches: the repositories it may ask for and the folder their checkouts are copied from. */
  checkouts?: { names: string[]; from: string };
  /** For an open suite: what the tool that lists the repositories returns. */
  listing?: { name: string; description: string }[];
  model: string | null;
  effort: string | null;
  maxTurns: number;
  /**
   * The most responses of the model a session may take, the answer among them. The harness's own
   * turn limit counts every tool call, so a model that reads three files at once would spend three
   * turns on one step; this counts steps. The prompt of such a run says what the limit is.
   */
  maxCalls?: number;
  maxBudgetUsd: number;
  /** Every message of the session is appended here as one JSON line. */
  transcript: string;
}

export type ConsumerResult = Omit<RunRecord, "suite" | "run" | "task" | "arm" | "trial" | "requestedModel" | "requestedEffort">;

const rawPath = (input: Record<string, unknown>) => input.file_path ?? input.path;

/**
 * The tool of an arm that starts without checkouts. It stands for `git clone` at a pinned commit,
 * which a session without a shell cannot run: the checkout is copied from the prepared workspace.
 * A copy is faster than a clone, so the time such an arm spends on fetching is understated; the
 * record keeps what was fetched.
 */
function workspaceServer(run: ConsumerRun, fetched: string[]) {
  const text = (message: string, isError = false) => ({ content: [{ type: "text" as const, text: message }], isError });
  const listing = run.listing;
  const tools = [];
  // An open suite: what `gh repo list` would say. The names and descriptions are those of the git host.
  if (listing) {
    tools.push(
      tool(
        LIST_TOOL,
        "Lists the git repositories of the organisation: the name of each and its description.",
        {},
        async () => text(listing.map(({ name, description }) => `${name}: ${description || "(no description)"}`).join("\n")),
        { alwaysLoad: true },
      ),
    );
  }
  if (run.arm.fetch) {
    const { names, from } = run.checkouts!;
    tools.push(
      tool(
        FETCH_TOOL,
        listing
          ? "Checks out one repository of the organisation into `repos/<name>` under the current directory."
          : "Checks out one repository of the system, at the commit the task names, into `repos/<name>` under the current directory.",
        { name: z.string().describe(listing ? "The repository name, as `" + LIST_TOOL + "` gives it" : "The repository name, as the task lists it") },
        async ({ name }) => {
          if (!names.includes(name)) {
            return text(`There is no repository "${name}". ${listing ? "`" + LIST_TOOL + "` lists the repositories." : `The repositories are: ${names.join(", ")}.`}`, true);
          }
          const target = path.join(run.cwd, "repos", name);
          if (!existsSync(target)) {
            await cp(path.join(from, name), target, { recursive: true });
            fetched.push(name);
          }
          return text(`repos/${name} is checked out.`);
        },
        { alwaysLoad: true },
      ),
    );
  }
  return createSdkMcpServer({ name: WORKSPACE_SERVER, tools });
}

export async function runConsumer(run: ConsumerRun): Promise<ConsumerResult> {
  const guard = pathGuard({ cwd: run.cwd });
  const abortController = new AbortController();
  const fetched: string[] = [];
  // An installed Graphify keeps its report as a file of the project, so such a session has the file tools even without code.
  const files = run.arm.clones || run.arm.fetch || !!run.arm.installed;
  const installed: InstalledState = { oriented: false, nudges: 0, denials: 0 };
  const calls = new Set<string>();
  let capped = false;
  // The step limit: a response that asks for a tool when it had to be the answer ends the session.
  // The hook waits for the loop below to have counted the response that asked.
  const stepLimit: HookCallback = async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (run.maxCalls === undefined || calls.size < run.maxCalls) return {};
    capped = true;
    return { continue: false, stopReason: `The limit of ${run.maxCalls} steps is reached.` };
  };
  const hooks = {
    PreToolUse: [...(run.maxCalls === undefined ? [] : [{ hooks: [stepLimit] }]), ...(run.arm.installed ? (installedHooks(run.cwd, !!run.arm.strict, installed)?.PreToolUse ?? []) : [])],
  };
  const options: Options = {
    cwd: run.cwd,
    // The base tool set, as for the agent that writes the wikis: no shell, no network, no subagents.
    tools: files ? READ_TOOLS : [],
    permissionMode: "default",
    // Claude Code allows reads inside the working directory by itself. Everything else asks here: a
    // path outside the workspace (the wikis and the reference answers are on this disk too) is refused.
    canUseTool: async (tool, input) => {
      if (run.arm.mcp && tool.startsWith(MCP_PREFIX)) return { behavior: "allow", updatedInput: input };
      // The graph is read as the server was started with it: `project_path` would point it at another folder.
      if (run.arm.graph && tool.startsWith(GRAPH_PREFIX) && !GRAPH_NETWORK_TOOLS.includes(tool) && input.project_path === undefined) {
        return { behavior: "allow", updatedInput: input };
      }
      if (run.arm.installed && tool === CLI_TOOL_NAME) return { behavior: "allow", updatedInput: input };
      if (run.arm.fetch && tool === FETCH_TOOL_NAME) return { behavior: "allow", updatedInput: input };
      if (run.listing && tool === LIST_TOOL_NAME) return { behavior: "allow", updatedInput: input };
      if (files && READ_TOOLS.includes(tool) && (await guard.mayRead(resolveToolPath(rawPath(input), run.cwd)))) {
        return { behavior: "allow", updatedInput: input };
      }
      return { behavior: "deny", message: "Not permitted. This session may only read inside its working directory." };
    },
    settingSources: SETTING_SOURCES,
    skills: [],
    strictMcpConfig: true,
    // A session has no network: the tools of the graph server that call `gh` are not offered.
    ...(run.arm.graph ? { disallowedTools: GRAPH_NETWORK_TOOLS } : {}),
    // `alwaysLoad` puts the five tool definitions in the prompt from the first turn. Left to tool
    // search, whether a tool is deferred depends on the model and the version of the harness.
    mcpServers: {
      // Only the arm that is about them gets the server's code tools. The others decline them, so
      // that they are given exactly what the arms of the earlier runs were given.
      ...(run.arm.mcp ? { [MCP_SERVER]: { type: "http" as const, url: run.arm.code ? run.mcpUrl : `${run.mcpUrl}?code=off`, alwaysLoad: true } } : {}),
      ...(run.arm.graph
        ? {
            [GRAPH_SERVER]: {
              type: "stdio" as const,
              command: process.env.ATLAS_BENCH_GRAPH_COMMAND ?? "graphify-mcp",
              args: [run.graph!],
              // No model, no log of the questions outside the run, and a graph of this size is over the default limit.
              env: { ...agentEnv(), GRAPHIFY_BACKEND: "none", GRAPHIFY_QUERY_LOG_DISABLE: "1", GRAPHIFY_MAX_GRAPH_BYTES: "4GB", PYTHONHASHSEED: "0" },
              alwaysLoad: true,
            },
          }
        : {}),
      ...(run.arm.fetch || run.listing ? { [WORKSPACE_SERVER]: workspaceServer(run, fetched) } : {}),
      ...(run.arm.installed ? { [CLI_SERVER]: cliServer(run.cwd, installed) } : {}),
    },
    // What `graphify install` puts into CLAUDE.md reaches such a session after the system prompt, and its hooks run as it registers them.
    systemPrompt: run.arm.installed ? { type: "preset", preset: "claude_code", append: INSTALLED_PROMPT } : { type: "preset", preset: "claude_code" },
    ...(hooks.PreToolUse.length > 0 ? { hooks } : {}),
    persistSession: false,
    maxTurns: run.maxTurns,
    maxBudgetUsd: run.maxBudgetUsd,
    abortController,
    env: agentEnv(),
    ...(run.model ? { model: run.model } : {}),
    ...(run.effort ? { effort: run.effort as Options["effort"] } : {}),
    ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
  };

  const out: ConsumerResult = {
    startedAt: new Date().toISOString(),
    status: "error",
    error: null,
    model: null,
    harnessVersion: null,
    tools: [],
    mcpServers: [],
    skills: 0,
    plugins: 0,
    costUsd: null,
    usage: {},
    firstCallCacheRead: 0,
    wallMs: 0,
    durationMs: null,
    durationApiMs: null,
    numTurns: null,
    modelCalls: 0,
    toolCalls: {},
    fetched,
    denials: 0,
    retries: 0,
    answer: "",
  };
  let lastText = "";
  let finished = false;
  const started = Date.now();
  writeFileSync(run.transcript, "");

  try {
    for await (const message of query({ prompt: run.prompt, options })) {
      appendFileSync(run.transcript, `${JSON.stringify(message)}\n`);
      if (message.type === "system" && message.subtype === "init") {
        out.model = message.model;
        out.harnessVersion = message.claude_code_version;
        out.tools = message.tools;
        out.mcpServers = message.mcp_servers.map(({ name, status }) => ({ name, status }));
        out.skills = message.skills.length;
        out.plugins = message.plugins.length;
        const attached = out.mcpServers.some((s) => s.name === MCP_SERVER && s.status === "connected") && out.tools.some((t) => t.startsWith(MCP_PREFIX));
        // A treatment run without its treatment would be scored as one; stop before it costs anything.
        if (run.arm.mcp && !attached) {
          out.error = "The Atlas MCP server was not connected when the session started.";
          abortController.abort();
        }
        // The code tools must be there for the arm that has them, and for no other.
        if (run.arm.mcp && attached && CODE_TOOLS.every((name) => out.tools.includes(name)) !== !!run.arm.code) {
          out.error = run.arm.code ? "The MCP server did not offer its code tools when the session started." : "The MCP server offered its code tools to an arm that declines them.";
          abortController.abort();
        }
        if (run.arm.graph && !(out.mcpServers.some((s) => s.name === GRAPH_SERVER && s.status === "connected") && out.tools.some((t) => t.startsWith(GRAPH_PREFIX)))) {
          out.error = "The Graphify MCP server was not connected when the session started.";
          abortController.abort();
        }
        if (run.arm.installed && !out.tools.includes(CLI_TOOL_NAME)) {
          out.error = "The tool that runs Graphify's commands was not offered when the session started.";
          abortController.abort();
        }
        // The same for a session that could not get at any code.
        if (run.arm.fetch && !out.tools.includes(FETCH_TOOL_NAME)) {
          out.error = "The tool that fetches a repository was not offered when the session started.";
          abortController.abort();
        }
        if (run.listing && !out.tools.includes(LIST_TOOL_NAME)) {
          out.error = "The tool that lists the repositories was not offered when the session started.";
          abortController.abort();
        }
      } else if (message.type === "system" && (message.subtype as string) === "api_retry") {
        out.retries++;
      } else if (message.type === "assistant" && message.parent_tool_use_id === null) {
        const id = message.message.id;
        if (!calls.has(id)) {
          if (calls.size === 0) out.firstCallCacheRead = message.message.usage?.cache_read_input_tokens ?? 0;
          calls.add(id);
        }
        for (const block of message.message.content) {
          if (block.type === "text" && block.text.trim()) lastText = block.text;
          else if (block.type === "tool_use") out.toolCalls[block.name] = (out.toolCalls[block.name] ?? 0) + 1;
        }
      } else if (message.type === "result") {
        finished = true;
        out.costUsd = message.total_cost_usd ?? null;
        out.durationMs = message.duration_ms ?? null;
        out.durationApiMs = message.duration_api_ms ?? null;
        out.numTurns = message.num_turns ?? null;
        out.denials = message.permission_denials?.length ?? 0;
        for (const [model, row] of Object.entries(message.modelUsage ?? {})) {
          out.usage[model] = {
            input: row.inputTokens,
            output: row.outputTokens,
            cacheRead: row.cacheReadInputTokens,
            cacheWrite: row.cacheCreationInputTokens,
            costUsd: row.costUSD,
          } satisfies Usage;
        }
        if (message.subtype === "success" && !message.is_error) {
          out.status = "ok";
          out.answer = message.result || lastText;
        } else {
          const status: Record<string, RunStatus> = { error_max_turns: "max_turns", error_max_budget_usd: "max_budget" };
          out.status = status[message.subtype] ?? "error";
          out.error = message.subtype === "success" ? message.result || "The session ended with an error." : message.subtype;
          // What the session had written when it was stopped is still an answer, and is scored as one.
          out.answer = lastText;
        }
      }
    }
  } catch (e) {
    // The SDK throws after it has yielded an error result; that result says more than the exception.
    if (!finished) out.error ??= ((e as Error).message ?? String(e)).split("\n")[0].slice(0, 500);
  }
  out.modelCalls = calls.size;
  if (capped) {
    out.status = "max_turns";
    out.error = `The limit of ${run.maxCalls} steps was reached.`;
    out.answer = lastText;
  }
  if (run.maxCalls !== undefined) out.maxCalls = run.maxCalls;
  if (run.arm.installed) {
    out.hookNudges = installed.nudges;
    out.hookDenials = installed.denials;
  }
  out.wallMs = Date.now() - started;
  return out;
}
