import path from "node:path";
import { query, type Options } from "@anthropic-ai/claude-agent-sdk";
import type { AgentCheck, ModelList } from "../shared/types.ts";
import { CLAUDE_PATH } from "./config.ts";
import { getSettings } from "./db.ts";
import { isInside } from "./kb.ts";

// The single place where the app talks to Claude Code (through the Agent SDK).
// Everything else — jobs, chat — sees a small event stream and a final result,
// which is the seam where a cloud runner (Managed Agents, a container) would plug in.

export type AgentEvent =
  | { type: "init"; sessionId: string; model: string }
  /** A text block started (used to separate paragraphs while streaming). */
  | { type: "text-start" }
  | { type: "text-delta"; text: string }
  /** A complete text block from the agent. */
  | { type: "text"; text: string }
  | { type: "tool"; tool: string; input: Record<string, unknown> };

export interface AgentRun {
  prompt: string;
  /** Working directory; the agent may read anything inside it. */
  cwd: string;
  /** Extra directories the agent may read. */
  readDirs?: string[];
  /** The only directory the agent may write to (Markdown files only). Omit for a read-only agent. */
  writeDir?: string;
  /** Appended to Claude Code's own system prompt, or used alone when `plainSystemPrompt` is set. */
  instructions: string;
  /** Use only `instructions` as the system prompt (for the Q&A agent, which is not a coding task). */
  plainSystemPrompt?: boolean;
  /** Model alias or id for this run; when omitted, the model from Settings is used. */
  model?: string | null;
  resume?: string | null;
  persistSession?: boolean;
  maxTurns?: number;
  streamText?: boolean;
  signal: AbortSignal;
  onEvent: (event: AgentEvent) => void;
}

export interface AgentResult {
  sessionId: string | null;
  /** Final text of the run (the last assistant message). */
  text: string;
  costUsd: number | null;
  numTurns: number | null;
  durationMs: number | null;
}

export class AgentError extends Error {}

/** ATLAS_CLAUDE_SETTINGS=none runs the agent with no settings files at all (provider config from env only). */
const SETTING_SOURCES: Options["settingSources"] = process.env.ATLAS_CLAUDE_SETTINGS === "none" ? [] : ["user"];

/**
 * Environment for the Claude Code subprocess. Provider configuration (Vertex AI, Bedrock,
 * API keys, proxies) is inherited as-is, so the app works with whatever the machine uses.
 * When the server itself was started from inside a Claude Code session (an IDE or desktop
 * terminal), the variables that tie a process to that host session are dropped: a nested
 * agent must authenticate on its own instead of waiting for the host to refresh its token.
 */
function agentEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT) {
    const hostOnly =
      /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|AI_AGENT|CLAUDE_AGENT_SDK_.*|CLAUDE_PREVIEW_.*|CLAUDE_CODE_(ENTRYPOINT|EXECPATH|SESSION_.*|CHILD_SESSION|HOST_.*|DESKTOP_.*|MESSAGING_.*|SDK_.*|OAUTH_SCOPES|ACCOUNT_UUID|ORGANIZATION_UUID|USER_EMAIL|TERMINAL_MCP_TOOLS|REPORT_FINDINGS|STARTUP_FAILURE_RESULTS|EMIT_.*|EAGER_FLUSH|ENABLE_.*|DISABLE_CRON|DISABLE_TERMINAL_TITLE|SIMPLE))$/;
    for (const key of Object.keys(env)) if (hostOnly.test(key)) delete env[key];
  }
  env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
  env.CLAUDE_AGENT_SDK_CLIENT_APP = "atlas-kb/0.1";
  return env;
}

const READ_TOOLS = ["Read", "Glob", "Grep"];
const WRITE_TOOLS = ["Write", "Edit"];

/** Tool inputs carry paths in whatever form the model typed them; normalise before checking. */
function toolPath(input: Record<string, unknown>, cwd: string): string {
  const raw = (input.file_path ?? input.path ?? input.notebook_path ?? "") as string;
  if (!raw) return cwd;
  const msys = /^\/([a-zA-Z])\/(.*)$/.exec(raw); // /c/dir -> C:/dir
  return path.resolve(cwd, msys ? `${msys[1]}:/${msys[2]}` : raw);
}

export async function runAgent(run: AgentRun): Promise<AgentResult> {
  const model = run.model || getSettings().model;
  const abortController = new AbortController();
  const onAbort = () => abortController.abort();
  if (run.signal.aborted) abortController.abort();
  run.signal.addEventListener("abort", onAbort, { once: true });

  const readRoots = [run.cwd, ...(run.readDirs ?? []), ...(run.writeDir ? [run.writeDir] : [])];

  const options: Options = {
    cwd: run.cwd,
    additionalDirectories: [...(run.readDirs ?? []), ...(run.writeDir ? [run.writeDir] : [])],
    // The base tool set: no shell, no network, no subagents. Repository content is
    // untrusted input, so the agent gets nothing it could be talked into misusing.
    tools: run.writeDir ? [...READ_TOOLS, ...WRITE_TOOLS] : READ_TOOLS,
    permissionMode: "default",
    // Every call that is not implicitly allowed lands here; the answer depends on the path only.
    canUseTool: async (toolName, input) => {
      const target = toolPath(input, run.cwd);
      if (READ_TOOLS.includes(toolName) && readRoots.some((root) => isInside(root, target))) {
        return { behavior: "allow", updatedInput: input };
      }
      if (
        WRITE_TOOLS.includes(toolName) &&
        run.writeDir &&
        isInside(run.writeDir, target) &&
        target.toLowerCase().endsWith(".md")
      ) {
        return { behavior: "allow", updatedInput: input };
      }
      return {
        behavior: "deny",
        message: run.writeDir
          ? `Not permitted. You may read inside the working directories and write only .md files inside ${run.writeDir}.`
          : "Not permitted. This session is read-only and limited to the knowledge base directory.",
      };
    },
    // Only the user's own Claude Code settings are loaded: that is where the provider
    // configuration (Vertex AI project and region, model pins) usually lives. Project and
    // local settings are never loaded, so a CLAUDE.md, hook or MCP server shipped inside
    // an analysed repository has no effect on the agent.
    settingSources: SETTING_SOURCES,
    strictMcpConfig: true,
    systemPrompt: run.plainSystemPrompt
      ? run.instructions
      : { type: "preset", preset: "claude_code", append: run.instructions },
    includePartialMessages: !!run.streamText,
    persistSession: run.persistSession ?? false,
    maxTurns: run.maxTurns,
    abortController,
    env: agentEnv(),
    ...(run.resume ? { resume: run.resume } : {}),
    ...(model ? { model } : {}),
    ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
  };

  let sessionId: string | null = null;
  let lastText = "";
  let result: AgentResult | null = null;
  let failure: string | null = null;

  try {
    for await (const message of query({ prompt: run.prompt, options })) {
      if (message.type === "system" && message.subtype === "init") {
        sessionId = message.session_id;
        run.onEvent({ type: "init", sessionId, model: message.model });
      } else if (message.type === "stream_event" && message.parent_tool_use_id === null) {
        const ev = message.event;
        if (ev.type === "content_block_start" && ev.content_block.type === "text") run.onEvent({ type: "text-start" });
        else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
          run.onEvent({ type: "text-delta", text: ev.delta.text });
        }
      } else if (message.type === "assistant" && message.parent_tool_use_id === null) {
        for (const block of message.message.content) {
          if (block.type === "text" && block.text.trim()) {
            lastText = block.text;
            run.onEvent({ type: "text", text: block.text });
          } else if (block.type === "tool_use") {
            run.onEvent({ type: "tool", tool: block.name, input: (block.input ?? {}) as Record<string, unknown> });
          }
        }
      } else if (message.type === "result") {
        sessionId = message.session_id ?? sessionId;
        if (message.subtype === "success" && !message.is_error) {
          result = {
            sessionId,
            text: message.result || lastText,
            costUsd: message.total_cost_usd ?? null,
            numTurns: message.num_turns ?? null,
            durationMs: message.duration_ms ?? null,
          };
        } else {
          failure =
            message.subtype === "error_max_turns"
              ? "The agent ran out of turns before finishing."
              : message.subtype === "success"
                ? message.result || "The agent finished with an error."
                : `The agent finished with an error (${message.subtype}).`;
        }
      }
    }
  } catch (e) {
    if (run.signal.aborted) throw new AgentError("Cancelled by user");
    // The SDK throws after yielding an error result; keep the more specific message.
    failure ??= describeSdkError(e as Error);
  } finally {
    run.signal.removeEventListener("abort", onAbort);
  }

  if (run.signal.aborted) throw new AgentError("Cancelled by user");
  if (result) return result;
  throw new AgentError(explainFailure(failure ?? "The agent returned no result."));
}

/** Adds a pointer to the fix when the failure is about reaching the model provider. */
function explainFailure(message: string): string {
  if (/authenticat|OAuth|credential|not logged in|401|403|permission denied|API key/i.test(message)) {
    return `${message}. Claude Code cannot reach its model provider on this machine: open Settings, run the agent check and follow the hint there.`;
  }
  return message;
}

function describeSdkError(e: Error): string {
  const text = e.message ?? String(e);
  if (/ENOENT|not found|spawn/i.test(text)) {
    return "Could not start Claude Code. Check that it is installed and authenticated (see Settings → Agent check).";
  }
  if (/auth|login|credential|401|API key/i.test(text)) {
    return "Claude Code is not authenticated. Configure its provider (Vertex AI, API key or /login) and try again.";
  }
  return text.split("\n")[0].slice(0, 500);
}

export function describeProvider(env: NodeJS.ProcessEnv = agentEnv()): string {
  if (env.CLAUDE_CODE_USE_VERTEX) {
    const where = [env.ANTHROPIC_VERTEX_PROJECT_ID, env.CLOUD_ML_REGION].filter(Boolean).join(", ");
    return `Google Vertex AI${where ? ` (${where})` : ""}`;
  }
  if (env.CLAUDE_CODE_USE_BEDROCK) return "Amazon Bedrock";
  if (env.CLAUDE_CODE_USE_FOUNDRY) return "Microsoft Foundry";
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return "Anthropic API key";
  return "Claude Code user settings / login";
}

// Aliases are version-less names that Claude Code maps to a model itself, so the same
// choice works with any provider. They are the offer when Claude Code cannot be asked.
const ALIAS_ORDER = ["fable", "opus", "sonnet", "haiku"];
const FALLBACK_MODELS: ModelList = {
  defaultModel: null,
  models: ALIAS_ORDER.map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
    description: "",
    resolved: null,
    alias: true,
  })),
};

let modelList: Promise<ModelList> | null = null;

/** The models Claude Code offers on this machine. Asked once per server run; costs no model usage. */
export function listModels(): Promise<ModelList> {
  modelList ??= loadModels().catch(() => {
    modelList = null; // try again on the next request
    return FALLBACK_MODELS;
  });
  return modelList;
}

async function loadModels(): Promise<ModelList> {
  const abortController = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Claude Code did not answer in time")), 30_000);
  });
  // A streaming prompt that never yields: Claude Code starts and answers control requests,
  // but no turn runs, so nothing is sent to a model.
  async function* idle(): AsyncGenerator<never> {
    await new Promise<void>((resolve) => abortController.signal.addEventListener("abort", () => resolve(), { once: true }));
  }
  const session = query({
    prompt: idle(),
    options: {
      tools: [],
      settingSources: SETTING_SOURCES,
      strictMcpConfig: true,
      persistSession: false,
      abortController,
      env: agentEnv(),
      ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
    },
  });
  try {
    const rows = await Promise.race([session.supportedModels(), timeout]);
    const rank = (value: string) => {
      const index = ALIAS_ORDER.indexOf(value);
      return index < 0 ? ALIAS_ORDER.length : index;
    };
    const models = rows
      .filter((row) => row.value !== "default")
      .map((row) => ({
        value: row.value,
        label: row.displayName,
        description: row.description ?? "",
        resolved: row.resolvedModel ?? null,
        alias: !/\d/.test(row.value), // a full model id always carries a version
      }))
      .sort((a, b) => Number(b.alias) - Number(a.alias) || rank(a.value) - rank(b.value));
    if (models.length === 0) return FALLBACK_MODELS;
    return { defaultModel: rows.find((row) => row.value === "default")?.description || null, models };
  } finally {
    clearTimeout(timer);
    abortController.abort();
    session.close();
  }
}

/** A one-turn round trip that proves the agent can start and reach its model provider. */
export async function checkAgent(): Promise<AgentCheck> {
  const check: AgentCheck = {
    ok: false,
    model: null,
    provider: describeProvider(),
    claudeCodeVersion: null,
    reply: null,
    error: null,
  };
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), 90_000);
  try {
    const settings = getSettings();
    for await (const message of query({
      prompt: "Reply with the single word: ready",
      options: {
        tools: [],
        settingSources: SETTING_SOURCES,
        strictMcpConfig: true,
        systemPrompt: "You are a connectivity check. Follow the instruction exactly.",
        persistSession: false,
        maxTurns: 1,
        abortController,
        env: agentEnv(),
        ...(settings.model ? { model: settings.model } : {}),
        ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
      },
    })) {
      if (message.type === "system" && message.subtype === "init") {
        check.model = message.model;
        check.claudeCodeVersion = message.claude_code_version;
      } else if (message.type === "result") {
        if (message.subtype === "success" && !message.is_error) {
          check.ok = true;
          check.reply = message.result;
        } else {
          check.error = message.subtype === "success" ? message.result : `Agent error: ${message.subtype}`;
        }
      }
    }
  } catch (e) {
    check.error ??= abortController.signal.aborted ? "Timed out after 90 seconds." : ((e as Error).message ?? String(e)).slice(0, 800);
  } finally {
    clearTimeout(timer);
  }
  return check;
}
