import { execFile } from "node:child_process";
import { query, type EffortLevel, type ModelUsage, type Options } from "@anthropic-ai/claude-agent-sdk";
import type { AgentCheck, ModelList, TokenUsage } from "../../shared/types.ts";
import { CLAUDE_PATH } from "../config.ts";
import { applicableEffort, sortEfforts, type EffortChoice } from "./effort.ts";
import { denial, pathGuard, resolveToolPath, type PathGuard } from "./guard.ts";
import { AgentError, type AgentBackend, type AgentResult, type AgentRun } from "./types.ts";

// Claude Code, driven through the Claude Agent SDK. The SDK ships its own Claude Code binary,
// so this backend needs nothing installed on the machine.

/** ATLAS_CLAUDE_SETTINGS=none runs the agent with no settings files at all (provider config from env only). */
const SETTING_SOURCES: Options["settingSources"] = process.env.ATLAS_CLAUDE_SETTINGS === "none" ? [] : ["user"];

/**
 * Environment for the Claude Code subprocess. Provider configuration (Vertex AI, Bedrock,
 * API keys, proxies) is inherited as-is, so the app works with whatever the machine uses.
 * When the server itself was started from inside a Claude Code session (an IDE or desktop
 * terminal), the variables that tie a process to that host session are dropped: a nested
 * agent must authenticate on its own instead of waiting for the host to refresh its token.
 */
export function agentEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT) {
    const hostOnly =
      /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|AI_AGENT|CLAUDE_AGENT_SDK_.*|CLAUDE_PREVIEW_.*|CLAUDE_CODE_(ENTRYPOINT|EXECPATH|SESSION_.*|CHILD_SESSION|HOST_.*|DESKTOP_.*|MESSAGING_.*|SDK_.*|OAUTH_SCOPES|ACCOUNT_UUID|ORGANIZATION_UUID|USER_EMAIL|TERMINAL_MCP_TOOLS|REPORT_FINDINGS|STARTUP_FAILURE_RESULTS|EMIT_.*|EAGER_FLUSH|ENABLE_.*|DISABLE_CRON|DISABLE_TERMINAL_TITLE|SIMPLE))$/;
    for (const key of Object.keys(env)) if (hostOnly.test(key)) delete env[key];
  }
  env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
  // Would have Claude Code load a CLAUDE.md from a directory it was only given to read.
  delete env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD;
  env.CLAUDE_AGENT_SDK_CLIENT_APP = "atlas-kb/0.1";
  return env;
}

export const READ_TOOLS = ["Read", "Glob", "Grep"];
export const WRITE_TOOLS = ["Write", "Edit"];

const rawPath = (input: Record<string, unknown>) => input.file_path ?? input.path ?? input.notebook_path;

/**
 * The permission callback of a run. Every call that Claude Code does not allow by itself lands here,
 * and the answer depends on the tool and the path only: the path as it is written, and where it
 * really is once links are followed. A tool that is not one of the five is refused whatever it asks.
 */
export function toolPermission(guard: PathGuard, cwd: string): NonNullable<Options["canUseTool"]> {
  return async (toolName, input) => {
    const target = resolveToolPath(rawPath(input), cwd);
    if (READ_TOOLS.includes(toolName) && (await guard.mayRead(target))) return { behavior: "allow", updatedInput: input };
    if (WRITE_TOOLS.includes(toolName) && (await guard.mayWrite(target))) return { behavior: "allow", updatedInput: input };
    return { behavior: "deny", message: denial(guard.policy) };
  };
}

/** The options that keep a run inside its sandbox, apart from the rest so that the tests can hold them to it. */
export function sandboxOptions(run: Pick<AgentRun, "cwd" | "readDirs" | "writeDir">) {
  return {
    cwd: run.cwd,
    // The directories a run may only read are not made Claude Code's own: inside its own
    // directories it reads without asking, and a read there must be the guard's to decide (it
    // keeps a clone's `.git` shut, and follows links). So every read outside `cwd` asks `canUseTool`.
    additionalDirectories: run.writeDir ? [run.writeDir] : [],
    // The base tool set: no shell, no network, no subagents. Repository content is
    // untrusted input, so the agent gets nothing it could be talked into misusing.
    tools: run.writeDir ? [...READ_TOOLS, ...WRITE_TOOLS] : READ_TOOLS,
    permissionMode: "default",
    canUseTool: toolPermission(pathGuard(run), run.cwd),
    // Only the user's own Claude Code settings are loaded: that is where the provider
    // configuration (Vertex AI project and region, model pins) usually lives. Project and
    // local settings are never loaded, so a CLAUDE.md, hook or MCP server shipped inside
    // an analysed repository has no effect on the agent.
    settingSources: SETTING_SOURCES,
    strictMcpConfig: true,
  } satisfies Options;
}

async function runClaude(run: AgentRun): Promise<AgentResult> {
  const model = run.model;
  const effort = await effortFor(model, run.effort);
  const abortController = new AbortController();
  const onAbort = () => abortController.abort();
  if (run.signal.aborted) abortController.abort();
  run.signal.addEventListener("abort", onAbort, { once: true });

  const options: Options = {
    ...sandboxOptions(run),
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
    ...(effort ? { effort } : {}),
    ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
  };

  // Claude Code names the level of a session only to its hooks, when a turn ends: the one that was
  // asked for, lowered where the model or the organisation allows less, or the model's own default.
  // This callback is Atlas's own and decides nothing; hooks of an analysed repository are never loaded.
  let reported: string | null = null;
  options.hooks = {
    Stop: [
      {
        hooks: [
          async (input) => {
            reported = input.effort?.level ?? reported;
            return {};
          },
        ],
      },
    ],
  };

  let sessionId: string | null = null;
  let lastText = "";
  let result: AgentResult | null = null;
  let failure: string | null = null;

  try {
    for await (const message of query({ prompt: run.prompt, options })) {
      if (message.type === "system" && message.subtype === "init") {
        sessionId = message.session_id;
        run.onEvent({ type: "init", sessionId, model: message.model, effort });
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
            const input = (block.input ?? {}) as Record<string, unknown>;
            const raw = rawPath(input);
            run.onEvent({
              type: "tool",
              tool: block.name,
              path: raw ? resolveToolPath(raw, run.cwd) : null,
              pattern: typeof input.pattern === "string" ? input.pattern : null,
            });
          }
        }
      } else if (message.type === "result") {
        sessionId = message.session_id ?? sessionId;
        if (message.subtype === "success" && !message.is_error) {
          result = {
            // A session that was not persisted cannot be resumed, so its id is of no use to the caller.
            sessionId: run.persistSession ? sessionId : null,
            text: message.result || lastText,
            effort: reported ?? effort,
            costUsd: message.total_cost_usd ?? null,
            tokens: totalTokens(message.modelUsage),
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

/** Every model the run used, added up; cache reads and writes are input like any other. */
function totalTokens(usage: Record<string, ModelUsage> | undefined): TokenUsage | null {
  const rows = Object.values(usage ?? {});
  if (rows.length === 0) return null;
  return {
    input: rows.reduce((sum, row) => sum + row.inputTokens + row.cacheReadInputTokens + row.cacheCreationInputTokens, 0),
    output: rows.reduce((sum, row) => sum + row.outputTokens, 0),
  };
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

function describeProvider(env: NodeJS.ProcessEnv = agentEnv()): string {
  if (env.CLAUDE_CODE_USE_VERTEX) {
    const where = [env.ANTHROPIC_VERTEX_PROJECT_ID, env.CLOUD_ML_REGION].filter(Boolean).join(", ");
    return `Google Vertex AI${where ? ` (${where})` : ""}`;
  }
  if (env.CLAUDE_CODE_USE_BEDROCK) return "Amazon Bedrock";
  if (env.CLAUDE_CODE_USE_FOUNDRY) return "Microsoft Foundry";
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return "Anthropic API key";
  return "Claude Code user settings / login";
}

/** Every effort level Claude Code knows. It lowers a level that the model in use does not take by itself. */
const EFFORT_LEVELS: EffortLevel[] = ["low", "medium", "high", "xhigh", "max"];

// Aliases are version-less names that Claude Code maps to a model itself, so the same
// choice works with any provider. They are the offer when Claude Code cannot be asked.
const ALIAS_ORDER = ["fable", "opus", "sonnet", "haiku"];
const FALLBACK_MODELS: ModelList = {
  backend: "claude",
  defaultModel: null,
  selectionRequired: false,
  customAllowed: true,
  defaultEfforts: EFFORT_LEVELS,
  error: null,
  models: ALIAS_ORDER.map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
    description: "",
    resolved: null,
    alias: true,
    group: null,
    efforts: EFFORT_LEVELS,
  })),
};

let modelList: Promise<ModelList> | null = null;

/** The models Claude Code offers on this machine. Asked once per server run; costs no model usage. */
function listModels(refresh = false): Promise<ModelList> {
  if (refresh) modelList = null;
  modelList ??= loadModels().catch((e) => {
    modelList = null; // try again on the next request
    const reason = ((e as Error).message ?? String(e)).split("\n")[0].slice(0, 200);
    return { ...FALLBACK_MODELS, error: `Claude Code could not be asked for its models (${reason}). These are its version-less aliases.` };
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
      .map((row) => {
        const alias = !/\d/.test(row.value); // a full model id always carries a version
        return {
          value: row.value,
          label: row.displayName,
          description: row.description ?? "",
          resolved: row.resolvedModel ?? null,
          alias,
          group: alias ? null : "Pinned versions",
          efforts: sortEfforts(row.supportedEffortLevels ?? []),
        };
      })
      .sort((a, b) => Number(b.alias) - Number(a.alias) || rank(a.value) - rank(b.value));
    if (models.length === 0) return FALLBACK_MODELS;
    return {
      backend: "claude",
      defaultModel: rows.find((row) => row.value === "default")?.description || null,
      selectionRequired: false,
      customAllowed: true,
      defaultEfforts: sortEfforts(rows.find((row) => row.value === "default")?.supportedEffortLevels ?? []),
      error: null,
      models,
    };
  } finally {
    clearTimeout(timer);
    abortController.abort();
    session.close();
  }
}

/**
 * The effort a run on `model` applies. The levels of a listed model are what Claude Code reported
 * for it. A model that is not listed (an id typed by hand) is left to Claude Code, which lowers a
 * level the model does not take.
 */
export async function effortFor(model: string | null | undefined, effort: EffortChoice, models = listModels()): Promise<EffortLevel | null> {
  if (!effort || effort.length === 0) return null;
  const list = await models;
  const wanted = model?.toLowerCase();
  const listed = wanted
    ? (list.models.find((m) => m.value.toLowerCase() === wanted) ?? list.models.find((m) => m.resolved?.toLowerCase() === wanted))?.efforts
    : list.defaultEfforts;
  return applicableEffort(effort, listed ?? EFFORT_LEVELS) as EffortLevel | null;
}

/** A one-turn round trip that proves the agent can start and reach its model provider. */
async function checkClaude(model: string | null, requestedEffort?: EffortChoice): Promise<AgentCheck> {
  const effort = await effortFor(model, requestedEffort);
  const check: AgentCheck = {
    ok: false,
    backend: "claude",
    model: null,
    provider: describeProvider(),
    version: null,
    reply: null,
    error: null,
    hint: null,
  };
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), 90_000);
  try {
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
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
        ...(CLAUDE_PATH ? { pathToClaudeCodeExecutable: CLAUDE_PATH } : {}),
      },
    })) {
      if (message.type === "system" && message.subtype === "init") {
        check.model = message.model;
        check.version = message.claude_code_version;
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
  if (!check.ok) check.hint = HINT;
  return check;
}

const HINT =
  "Authenticate Claude Code the way this machine is meant to use it, then restart the Atlas server. For an Anthropic " +
  "subscription run `claude auth login`. For Google Vertex AI set `CLAUDE_CODE_USE_VERTEX=1`, `ANTHROPIC_VERTEX_PROJECT_ID` " +
  "and `CLOUD_ML_REGION` (in the environment, in `.env` next to the app, or in the `env` block of `~/.claude/settings.json`) " +
  "and sign in with `gcloud auth application-default login`.";

/** The Claude Code CLI on PATH, for information only: runs use the binary the SDK ships with. */
const version = () =>
  new Promise<string | null>((resolve) =>
    execFile(CLAUDE_PATH ?? "claude", ["--version"], { timeout: 15_000, windowsHide: true }, (err, stdout) =>
      resolve(err ? "bundled with the Agent SDK" : stdout.trim().split("\n")[0]),
    ),
  );

export const claudeBackend: AgentBackend = {
  id: "claude",
  label: "Claude Code",
  run: runClaude,
  listModels,
  check: checkClaude,
  describeProvider: async () => describeProvider(),
  version,
};
