import { execFile, spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createOpencodeClient,
  type Config,
  type Event,
  type OpencodeClient,
  type PermissionConfig,
  type PermissionRuleset,
} from "@opencode-ai/sdk/v2/client";
import type { AgentCheck, ModelList, ModelOption, TokenUsage } from "../../shared/types.ts";
import { DATA_DIR, OPENCODE_PATH, OPENCODE_WORKDIR } from "../config.ts";
import { denial, pathGuard, resolveToolPath, type PathGuard } from "./guard.ts";
import { AgentError, type AgentBackend, type AgentResult, type AgentRun, type ToolName } from "./types.ts";

// OpenCode (opencode.ai), driven through `opencode serve` and its HTTP API. OpenCode is not bundled:
// it must be installed and have at least one model provider configured on this machine.
//
// OpenCode has no trust prompt and no callback that sees every tool call, so the lock-down is built
// from four parts that only hold together:
//  1. Sessions start in an empty directory outside any git repository. OpenCode loads configuration,
//     plugins (code) and instruction files from its working directory and the enclosing repository,
//     and reads there without asking; from an empty directory there is nothing to load or read.
//  2. Every agent Atlas uses denies all tools, then allows read, glob and grep. Denied tools are not
//     offered to the model at all, which is what removes the shell, the network and MCP tools.
//  3. Everything outside the working directory is an "external directory", and every edit is an
//     "edit": both are set to ask, and Atlas answers each question with the path rule in guard.ts.
//  4. Every session carries the rules of point 3 once more as its own. OpenCode evaluates session
//     rules after agent rules, and it appends rules of its own to every agent — an allowance for the
//     directory where it keeps truncated tool output of all sessions — so only the session's rules
//     are certain to be the last ones.
//  5. The server listens on loopback with a random password, so only this process can drive it.

/** Tool rules of an agent that may write. The order matters: the last matching rule wins. */
const RULES: PermissionConfig = {
  "*": "deny",
  // "read" is also the permission of OpenCode's MCP resource tools, which appear when the user's
  // OpenCode has a server with resources. Their patterns are "mcp:<server>:…"; a file never is.
  read: { "*": "allow", "mcp:*": "deny" },
  glob: "allow",
  grep: "allow",
  edit: "ask",
  external_directory: "ask",
};
const READ_ONLY_RULES: PermissionConfig = { ...RULES, edit: "deny" };

/** Point 4 above. These do not loosen anything: an agent's own deny of "edit" still applies. */
export const SESSION_RULES: PermissionRuleset = [
  { permission: "external_directory", pattern: "*", action: "ask" },
  { permission: "read", pattern: "mcp:*", action: "deny" },
];

const PLAIN_PROMPT = "You are an assistant that works with files through the tools you are given. Follow the instructions of this session exactly.";

/** One agent per combination Atlas runs: OpenCode's coding prompt or a plain one, with or without writing. */
const agentName = (run: Pick<AgentRun, "plainSystemPrompt" | "writeDir">) =>
  `atlas-${run.plainSystemPrompt ? "plain" : "code"}-${run.writeDir ? "rw" : "ro"}`;

/** The configuration the OpenCode server is started with, on top of the user's own. Exported for the tests. */
export function serverConfig(): Config {
  const agent = (description: string, permission: PermissionConfig, prompt?: string) => ({
    mode: "primary" as const,
    description,
    permission,
    ...(prompt ? { prompt } : {}),
  });
  return {
    autoupdate: false,
    snapshot: false,
    share: "disabled",
    // A refused question also fails every other question the session has open (calls the model made
    // in the same step), and by default OpenCode then ends the turn without a word. With this the
    // model is told about the refusals and goes on, as it does with the other backends.
    experimental: { continue_loop_on_deny: true },
    // The same rules once more for every other agent, so that nothing built in has more than these.
    permission: RULES,
    agent: {
      "atlas-code-rw": agent("Atlas: writes a knowledge base", RULES),
      "atlas-code-ro": agent("Atlas: reads source files", READ_ONLY_RULES),
      "atlas-plain-rw": agent("Atlas: writes pages", RULES, PLAIN_PROMPT),
      "atlas-plain-ro": agent("Atlas: answers questions over knowledge bases", READ_ONLY_RULES, PLAIN_PROMPT),
    },
  };
}

/** Stop an idle server after this long; it starts again in about a second when needed. */
const IDLE_MS = 5 * 60_000;
/** A session that produces no event for this long is treated as hung. */
const STALL_MS = 10 * 60_000;

interface Server {
  client: OpencodeClient;
  workdir: string;
  version: string | null;
  stop(): void;
}

let server: Promise<Server> | null = null;
let running: Server | null = null;
let activeRuns = 0;
let idleTimer: NodeJS.Timeout | undefined;
let models: Promise<ModelList> | null = null;

function ensureWorkdir(): string {
  const dir =
    OPENCODE_WORKDIR ??
    path.join(os.tmpdir(), "atlas-kb-opencode", createHash("sha256").update(DATA_DIR).digest("hex").slice(0, 12), "workdir");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (let d = dir; ; d = path.dirname(d)) {
    if (existsSync(path.join(d, ".git"))) {
      throw new AgentError(
        `The OpenCode working directory ${dir} is inside a git repository (${d}), which OpenCode would treat as its own project. Set ATLAS_OPENCODE_WORKDIR to an empty directory outside any repository.`,
      );
    }
    if (path.dirname(d) === d) break;
  }
  if (readdirSync(dir).length > 0) {
    throw new AgentError(`The OpenCode working directory ${dir} must be empty: OpenCode reads files there without asking.`);
  }
  return dir;
}

function serverEnv(workdir: string, password: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    OPENCODE_CONFIG_CONTENT: JSON.stringify(serverConfig()),
    // Belt and braces: the working directory is empty, and these keep it that way in effect
    // even if a file appears there or in a parent directory.
    OPENCODE_DISABLE_PROJECT_CONFIG: "1",
    OPENCODE_DISABLE_CLAUDE_CODE: "1",
    OPENCODE_DISABLE_EXTERNAL_SKILLS: "1",
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    OPENCODE_SERVER_PASSWORD: password,
  };
  delete env.OPENCODE_SERVER_USERNAME;
  delete env.OPENCODE_CONFIG;
  // ATLAS_OPENCODE_CONFIG=none runs OpenCode without the user's own configuration (providers from the
  // environment and from `opencode providers login` still work). By default the user's configuration is
  // loaded, because that is where a provider is usually set up; its tool permissions do not apply to
  // the Atlas agents, whose own rules come last.
  if (process.env.ATLAS_OPENCODE_CONFIG === "none") {
    const empty = path.join(path.dirname(workdir), "config");
    mkdirSync(empty, { recursive: true, mode: 0o700 });
    env.XDG_CONFIG_HOME = empty;
  }
  return env;
}

const SUPERVISOR = fileURLToPath(new URL("./opencode-supervisor.ts", import.meta.url));

/** Closing the supervisor's stdin is the request to stop; it takes OpenCode down with it. */
function kill(proc: ChildProcess) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  proc.stdin?.end();
}

async function startServer(): Promise<Server> {
  const workdir = ensureWorkdir();
  const password = randomBytes(24).toString("base64url");
  // OpenCode runs under a small supervisor that stops it when this process goes away, however that happens.
  // The supervisor is detached so that it outlives this process long enough to do that: on Windows a
  // child that is not detached is killed together with its parent, before it can clean up.
  const proc = spawn(
    process.execPath,
    ["--disable-warning=ExperimentalWarning", SUPERVISOR, OPENCODE_PATH, "serve", "--hostname=127.0.0.1", "--port=0"],
    { cwd: workdir, env: serverEnv(workdir, password), detached: true, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
  );

  let output = "";
  let listening = false;
  const url = await new Promise<string>((resolve, reject) => {
    const fail = (reason: string) => {
      clearTimeout(timer);
      kill(proc);
      reject(new AgentError(`Could not start OpenCode (${reason}). Check that it is installed and on PATH, or set ATLAS_OPENCODE_PATH.`));
    };
    const timer = setTimeout(() => fail("no answer in 30 seconds"), 30_000);
    // The pipes are read for as long as the server lives, so that it never blocks on a full one,
    // but only the start-up output is kept, and only its tail.
    const onData = (chunk: Buffer) => {
      if (listening) return;
      output = (output + chunk.toString()).slice(-16_000);
      const match = /opencode server listening on\s+(https?:\/\/\S+)/.exec(output);
      if (match) {
        listening = true;
        clearTimeout(timer);
        resolve(match[1]);
      }
    };
    proc.stdout?.on("data", onData);
    proc.stderr?.on("data", onData);
    proc.once("error", (e) => fail(e.message));
    proc.once("exit", (code) => fail(`exit code ${code}: ${output.trim().split("\n").slice(-3).join(" ").slice(0, 300)}`));
  });

  const client = createOpencodeClient({
    baseUrl: url,
    directory: workdir,
    headers: { Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}` },
  });
  const health = await client.global.health().catch(() => null);
  const instance: Server = { client, workdir, version: health?.data?.version ?? null, stop: () => kill(proc) };
  running = instance;
  proc.once("exit", () => {
    if (running === instance) {
      running = null;
      server = null;
      models = null;
    }
  });
  return instance;
}

async function acquire(): Promise<Server> {
  clearTimeout(idleTimer);
  activeRuns++;
  try {
    server ??= startServer();
    return await server;
  } catch (e) {
    server = null;
    release();
    throw e;
  }
}

function release() {
  activeRuns--;
  if (activeRuns > 0) return;
  idleTimer = setTimeout(() => {
    const stopping = running;
    running = null;
    server = null;
    models = null;
    stopping?.stop();
  }, IDLE_MS);
  idleTimer.unref();
}

async function withServer<T>(fn: (srv: Server) => Promise<T>): Promise<T> {
  const srv = await acquire();
  try {
    return await fn(srv);
  } finally {
    release();
  }
}

// ------------------------------------------------------------------ models

function splitModel(value: string): { providerID: string; modelID: string } | null {
  const slash = value.indexOf("/");
  return slash > 0 && slash < value.length - 1 ? { providerID: value.slice(0, slash), modelID: value.slice(slash + 1) } : null;
}

async function loadModels(srv: Server): Promise<ModelList> {
  const res = await srv.client.config.providers();
  if (res.error || !res.data) throw new AgentError("OpenCode did not return its provider list.");
  const options: ModelOption[] = res.data.providers.flatMap((provider) =>
    Object.values(provider.models)
      .map((model) => ({
        value: `${provider.id}/${model.id}`,
        label: model.name,
        description: provider.name,
        resolved: null,
        alias: false,
        group: provider.name,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  // Without a model OpenCode uses the one its own configuration names, or the last one used.
  return {
    backend: "opencode",
    defaultModel: null,
    selectionRequired: false,
    customAllowed: false,
    models: options,
    error: options.length > 0 ? null : "No model provider is connected in OpenCode on this machine. Run the agent check for how to connect one.",
  };
}

/**
 * The models of the providers OpenCode is connected to on this machine. Asked once per start of the
 * OpenCode server; a refresh asks the running server again.
 */
function listModels(refresh = false): Promise<ModelList> {
  if (refresh) models = null;
  return withServer((srv) => {
    models ??= loadModels(srv).catch((e) => {
      models = null;
      throw e;
    });
    return models;
  });
}

async function describeProvider(): Promise<string> {
  const list = await listModels();
  const providers = [...new Set(list.models.map((m) => m.group))].filter(Boolean);
  return providers.length > 0 ? `OpenCode providers: ${providers.join(", ")}` : "No provider is connected in OpenCode";
}

// --------------------------------------------------------------------- run

type AskProps = Extract<Event, { type: "permission.asked" }>["properties"];

const strings = (value: unknown): string[] =>
  typeof value === "string" && value ? [value] : Array.isArray(value) ? value.flatMap(strings) : [];

/** The files an edit request is about. A patch may touch several; an unknown shape yields none, which is refused. */
function editTargets(metadata: Record<string, unknown>): string[] {
  const direct = strings(metadata.filepath ?? metadata.filePath);
  if (direct.length > 0) return direct;
  const files = Array.isArray(metadata.files) ? metadata.files : [];
  return files.flatMap((file) =>
    typeof file === "string"
      ? [file]
      : file && typeof file === "object"
        ? strings([(file as Record<string, unknown>).filePath, (file as Record<string, unknown>).movePath])
        : [],
  );
}

/**
 * Answers one permission question from OpenCode with the path rule every backend shares. OpenCode
 * asks about the path as the model wrote it and then follows links when it reads, so the guard's
 * check of the real location is what stops a link inside a repository that points out of it.
 */
export async function permitted(guard: PathGuard, ask: AskProps, workdir: string): Promise<boolean> {
  if (ask.permission === "external_directory") {
    const target =
      strings(ask.metadata.filepath)[0] ?? strings(ask.metadata.parentDir)[0] ?? ask.patterns[0]?.replace(/[\\/]\*+$/, "");
    return !!target && (await guard.mayRead(path.resolve(workdir, target)));
  }
  if (ask.permission === "edit") {
    const targets = editTargets(ask.metadata);
    if (targets.length === 0) return false;
    for (const target of targets) if (!(await guard.mayWrite(path.resolve(workdir, target)))) return false;
    return true;
  }
  return false;
}

const TOOL_NAMES: Record<string, ToolName> = {
  read: "Read",
  glob: "Glob",
  grep: "Grep",
  write: "Write",
  edit: "Edit",
  apply_patch: "Edit",
};

/** OpenCode starts in an empty directory, so the prompts' "current working directory" has to be spelled out. */
function systemText(run: AgentRun): string {
  return [
    run.instructions,
    "",
    "## Paths in this session",
    `The directory you work on is ${run.cwd}. Wherever the instructions mention the current working directory, they mean this directory.`,
    "Your tools start in a different, empty directory, so always give them absolute paths: put the directory above in front of any relative path.",
    ...(run.readDirs?.length ? [`You may also read inside: ${run.readDirs.join(", ")}.`] : []),
    run.writeDir
      ? `You may write only .md files inside ${run.writeDir}. Every other location is read-only or off limits.`
      : "This session is read-only.",
  ].join("\n");
}

const errorText = (error: unknown): string => {
  const e = error as { name?: string; data?: { message?: string }; message?: string } | undefined;
  return e?.data?.message || e?.message || e?.name || "unknown error";
};

function explain(message: string): string {
  if (/auth|credential|api key|401|403|unauthori|not logged in|no provider/i.test(message)) {
    return `${message}. OpenCode cannot reach its model provider on this machine: open Settings, run the agent check and follow the hint there.`;
  }
  return message.split("\n")[0].slice(0, 500);
}

async function runOpencode(run: AgentRun): Promise<AgentResult> {
  const started = Date.now();
  if (run.signal.aborted) throw new AgentError("Cancelled by user");
  return withServer(async (srv) => {
    const { client, workdir } = srv;
    const guard = pathGuard(run);
    const policy = guard.policy;
    // Starting the server can take a while, and a cancellation in that time has no listener yet.
    const stopIfCancelled = () => {
      if (run.signal.aborted) throw new AgentError("Cancelled by user");
    };
    stopIfCancelled();

    let model: { providerID: string; modelID: string } | undefined;
    if (run.model) {
      const known = (await listModels()).models.some((m) => m.value === run.model);
      model = (known && splitModel(run.model)) || undefined;
      if (!model) throw new AgentError(`OpenCode does not offer the model "${run.model}" on this machine. Choose a model in Settings.`);
    }

    let sessionID: string | null = null;
    if (run.resume) {
      // The rules are set again on a session that is resumed: it may have been made before they existed.
      const existing = await client.session.update({ sessionID: run.resume, permission: SESSION_RULES });
      // A session that is gone (OpenCode's storage was cleared, another machine) starts over without history.
      if (!existing.error && existing.data) sessionID = existing.data.id;
    }
    const isNew = !sessionID;
    if (!sessionID) {
      const created = await client.session.create({ title: "Atlas", permission: SESSION_RULES });
      if (created.error || !created.data) throw new AgentError(explain(`OpenCode could not create a session: ${errorText(created.error)}`));
      sessionID = created.data.id;
    }
    const session = sessionID;
    let succeeded = false;

    const stream = new AbortController();
    let cancelled = false;
    let failure: string | null = null;
    const abortSession = () => void client.session.abort({ sessionID: session }).catch(() => {});
    const onAbort = () => {
      cancelled = true;
      abortSession();
    };
    run.signal.addEventListener("abort", onAbort, { once: true });

    let lastEvent = Date.now();
    const watchdog = setInterval(() => {
      if (Date.now() - lastEvent < STALL_MS) return;
      failure ??= "OpenCode stopped responding.";
      abortSession();
      stream.abort();
    }, 15_000);

    try {
      // A signal that was aborted before the listener existed never calls it.
      stopIfCancelled();
      const events = await client.event.subscribe(undefined, { signal: stream.signal });

      // The stream delivers only what happens after it is open, so the prompt waits for its first event.
      let connected!: () => void;
      const ready = new Promise<void>((resolve) => (connected = resolve));
      const readyTimer = setTimeout(connected, 5_000);
      const assistantMessages = new Set<string>();
      const textParts = new Map<string, number>(); // part id -> characters already streamed
      const finishedText = new Set<string>();
      const reportedTools = new Set<string>();
      let announced = false;
      let sawBusy = false;
      let steps = 0;

      const pump = (async () => {
        for await (const event of events.stream) {
          connected();
          if (!("properties" in event) || (event.properties as { sessionID?: string }).sessionID !== session) continue;
          lastEvent = Date.now();

          if (event.type === "permission.asked") {
            const ok = !cancelled && (await permitted(guard, event.properties, workdir).catch(() => false));
            await client.permission
              .reply({ requestID: event.properties.id, reply: ok ? "once" : "reject", ...(ok ? {} : { message: denial(policy) }) })
              .catch(() => {});
          } else if (event.type === "message.updated") {
            const info = event.properties.info;
            if (info.role !== "assistant") continue;
            assistantMessages.add(info.id);
            if (!announced) {
              announced = true;
              run.onEvent({ type: "init", sessionId: session, model: `${info.providerID}/${info.modelID}` });
            }
          } else if (event.type === "message.part.updated") {
            const part = event.properties.part;
            if (!assistantMessages.has(part.messageID)) continue;
            if (part.type === "tool") {
              const state = part.state;
              if (state.status === "pending" || reportedTools.has(part.id)) continue;
              reportedTools.add(part.id);
              const input = state.input as Record<string, unknown>;
              const raw = input.filePath ?? input.path;
              run.onEvent({
                type: "tool",
                tool: TOOL_NAMES[part.tool] ?? part.tool,
                path: raw ? resolveToolPath(raw, run.cwd) : null,
                pattern: typeof input.pattern === "string" ? input.pattern : null,
              });
            } else if (part.type === "text") {
              if (!textParts.has(part.id)) {
                textParts.set(part.id, 0);
                if (run.streamText) run.onEvent({ type: "text-start" });
              }
              if (part.time?.end && !finishedText.has(part.id)) {
                finishedText.add(part.id);
                // Some providers deliver a block whole; whatever was not streamed is sent now.
                const streamed = textParts.get(part.id) ?? 0;
                if (run.streamText && part.text.length > streamed) run.onEvent({ type: "text-delta", text: part.text.slice(streamed) });
                if (part.text.trim()) run.onEvent({ type: "text", text: part.text });
              }
            } else if (part.type === "step-finish") {
              steps++;
              if (run.maxTurns && steps >= run.maxTurns && part.reason === "tool-calls") {
                failure ??= "The agent ran out of turns before finishing.";
                abortSession();
              }
            }
          } else if (event.type === "message.part.delta") {
            const { partID, field, delta } = event.properties;
            if (field !== "text" || !textParts.has(partID) || finishedText.has(partID)) continue;
            textParts.set(partID, (textParts.get(partID) ?? 0) + delta.length);
            if (run.streamText) run.onEvent({ type: "text-delta", text: delta });
          } else if (event.type === "session.error") {
            const error = event.properties.error;
            if (error?.name !== "MessageAbortedError") failure ??= errorText(error);
          } else if (event.type === "session.status") {
            // "idle" is only the end of this prompt once the session has been busy with it.
            if (event.properties.status.type !== "idle") sawBusy = true;
            else if (sawBusy) return;
          }
        }
        if (!stream.signal.aborted) failure ??= "Lost the connection to OpenCode.";
      })();
      // The stream is aborted on every way out of this function; that must never surface as an unhandled rejection.
      pump.catch(() => {});

      await Promise.race([ready, pump.catch(() => {})]);
      clearTimeout(readyTimer);

      stopIfCancelled();
      const sent = await client.session.promptAsync({
        sessionID: session,
        agent: agentName(run),
        ...(model ? { model } : {}),
        system: systemText(run),
        parts: [{ type: "text", text: run.prompt }],
      });
      if (sent.error) throw new AgentError(explain(`OpenCode refused the prompt: ${errorText(sent.error)}`));
      await pump.catch((e) => {
        if (!stream.signal.aborted) failure ??= (e as Error).message;
      });

      if (cancelled || run.signal.aborted) throw new AgentError("Cancelled by user");

      // The stored messages are the record of the turn: everything after the last user message.
      const stored = await client.session.messages({ sessionID: session });
      const all = stored.data ?? [];
      const turn = all.slice(all.findLastIndex((m) => m.info.role === "user") + 1);
      let costUsd = 0;
      let text = "";
      const tokens: TokenUsage = { input: 0, output: 0 };
      for (const message of turn) {
        if (message.info.role !== "assistant") continue;
        costUsd += message.info.cost ?? 0;
        const used = message.info.tokens;
        if (used) {
          tokens.input += used.input + (used.cache?.read ?? 0) + (used.cache?.write ?? 0);
          tokens.output += used.output + (used.reasoning ?? 0);
        }
        const own = message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n").trim();
        if (own) text = own;
        if (message.info.error && message.info.error.name !== "MessageAbortedError") failure ??= errorText(message.info.error);
      }
      if (failure) throw new AgentError(explain(failure));
      if (turn.length === 0) throw new AgentError("The agent returned no result.");
      succeeded = true;
      return {
        sessionId: run.persistSession ? session : null,
        text,
        costUsd,
        tokens: tokens.input + tokens.output > 0 ? tokens : null,
        numTurns: steps,
        durationMs: Date.now() - started,
      };
    } finally {
      clearInterval(watchdog);
      run.signal.removeEventListener("abort", onAbort);
      stream.abort();
      // OpenCode keeps every session; one that will not be resumed is removed so they do not pile up.
      // That includes a new session whose first run failed: the caller never learns its id.
      if (!run.persistSession || (isNew && !succeeded)) void client.session.delete({ sessionID: session }).catch(() => {});
    }
  });
}

// ------------------------------------------------------------------- check

const HINT =
  "Install OpenCode (`npm install -g opencode-ai`) and connect a model provider with `opencode providers login`, " +
  "or through the provider's environment variables, then restart the Atlas server. For Google Vertex AI set " +
  "`GOOGLE_CLOUD_PROJECT` (and `GOOGLE_CLOUD_LOCATION`) and sign in with `gcloud auth application-default login`. " +
  "Run `opencode models` to see what OpenCode can use; if the list is empty, no provider is connected.";

async function checkOpencode(model: string | null): Promise<AgentCheck> {
  const check: AgentCheck = { ok: false, backend: "opencode", model: null, provider: "OpenCode", version: null, reply: null, error: null, hint: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const { workdir, version: serverVersion } = await withServer(async (srv) => srv);
    check.version = serverVersion ?? (await version());
    check.provider = await describeProvider();
    const result = await runOpencode({
      prompt: "Reply with the single word: ready",
      cwd: workdir,
      instructions: "You are a connectivity check. Follow the instruction exactly.",
      plainSystemPrompt: true,
      model,
      maxTurns: 1,
      signal: controller.signal,
      onEvent(event) {
        if (event.type === "init") check.model = event.model;
      },
    });
    check.ok = true;
    check.reply = result.text;
  } catch (e) {
    check.error = controller.signal.aborted ? "Timed out after 90 seconds." : ((e as Error).message ?? String(e)).slice(0, 800);
    check.hint = HINT;
  } finally {
    clearTimeout(timer);
  }
  return check;
}

/** The OpenCode CLI on this machine; null when it is not installed. */
const version = () =>
  new Promise<string | null>((resolve) => {
    const done = (err: Error | null, stdout: string) => resolve(err ? null : stdout.trim().split("\n").pop() || null);
    if (process.platform === "win32") {
      execFile(`"${OPENCODE_PATH}" --version`, { timeout: 15_000, windowsHide: true, shell: true }, done);
    } else {
      execFile(OPENCODE_PATH, ["--version"], { timeout: 15_000 }, done);
    }
  });

/** OpenCode stores sessions on disk for good; a chat that is deleted takes its session along. */
const disposeSession = (sessionId: string) =>
  withServer(async ({ client }) => {
    await client.session.delete({ sessionID: sessionId });
  });

export const opencodeBackend: AgentBackend = {
  id: "opencode",
  label: "OpenCode",
  run: runOpencode,
  disposeSession,
  listModels,
  check: checkOpencode,
  describeProvider,
  version,
};
