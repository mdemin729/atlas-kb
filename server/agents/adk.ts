import { createRequire } from "node:module";
import type { BaseLlm, BaseSessionService, Event, LlmAgentConfig, LlmResponse } from "@google/adk";
import { z } from "zod";
import type { AgentCheck, ModelList, ModelOption, TokenUsage } from "../../shared/types.ts";
import { ADK_CONTEXT_TOKENS, ADK_MODEL, KB_DIR } from "../config.ts";
import { contextBudget, WRITTEN } from "./adk-context.ts";
import { createSessionStore, deleteStoredSession } from "./adk-sessions.ts";
import { applicableEffort, type EffortChoice } from "./effort.ts";
import { createFileTools, LIMITS } from "./file-tools.ts";
import { AgentError, type AgentBackend, type AgentResult, type AgentRun } from "./types.ts";

// Gemini through Google's Agent Development Kit. ADK is a framework, not a coding agent: it runs the
// model loop and calls tools, and brings no tools, no prompt and no configuration files of its own.
// So the agent here is assembled by Atlas — its instructions, and the five file tools in file-tools.ts
// — and the lock-down holds by construction: there is no shell or network tool to switch off, every
// path is checked by guard.ts inside the tool, and nothing is read from an analysed repository
// except through those tools.
//
// The model provider is whatever the environment says, read by ADK itself: Google Vertex AI
// (GOOGLE_GENAI_USE_ENTERPRISE with a project and a location, authenticated by Application Default
// Credentials) or the Gemini API (an API key).

// ADK pulls in about two hundred packages and takes a second to load; only a run on this backend pays for it.
let adk: Promise<typeof import("@google/adk")> | null = null;
const loadAdk = () =>
  (adk ??= import("@google/adk").then((module) => {
    // By default ADK prints a line for every request it sends to the model; a job makes hundreds.
    module.setLogLevel(module.LogLevel.WARN);
    return module;
  }));

const APP = "atlas";
const USER = "atlas";
const AGENT = "atlas_agent";

const env = (name: string) => process.env[name]?.trim() || undefined;
const flag = (name: string) => ["true", "1"].includes((env(name) ?? "").toLowerCase());
const usesVertex = () => (env("GOOGLE_GENAI_USE_ENTERPRISE") !== undefined ? flag("GOOGLE_GENAI_USE_ENTERPRISE") : flag("GOOGLE_GENAI_USE_VERTEXAI"));
const hasApiKey = () => !!(env("GOOGLE_GENAI_API_KEY") ?? env("GOOGLE_API_KEY") ?? env("GEMINI_API_KEY"));

function describeProvider(): string {
  if (usesVertex()) {
    const where = [env("GOOGLE_CLOUD_PROJECT"), env("GOOGLE_CLOUD_LOCATION")].filter(Boolean).join(", ");
    return `Google Vertex AI${where ? ` (${where})` : " (project and location are not set)"}`;
  }
  return hasApiKey() ? "Gemini API key" : "Not configured";
}

// -------------------------------------------------------------------- effort

/**
 * The thinking levels a Gemini model can be run at, lowest first. The provider's listing does not
 * say, so this follows the table in Google's documentation ("Thinking levels" in the Gemini API
 * and Vertex AI guides), by generation and family rather than by model:
 *
 * - before 2.5 a model does not think;
 * - 2.5 takes a token budget instead of a level, and three levels are offered as budgets;
 * - 3 to 3.6 take low, medium and high, and the Flash models also minimal; the first Pro of
 *   generation 3 has no medium;
 * - 3.7 and later take low, medium and high, and the two largest Gemini 4 models also xhigh.
 *
 * A model the table does not cover gets the levels of its generation, and the provider refuses a
 * level it does not take with a message that says so. Extend this when Google extends its table.
 */
export function thinkingLevels(model: string): string[] {
  const { generation, family } = geminiName(model);
  if (generation < 2.5) return [];
  if (generation === 3 && /^pro\b/.test(family)) return ["low", "high"];
  const levels = ["low", "medium", "high"];
  if (generation >= 3 && generation < 3.7 && family.includes("flash")) levels.unshift("minimal");
  if (generation >= 4 && /^(hydrogen|neon)\b/.test(family)) levels.push("xhigh");
  return levels;
}

/**
 * The generation and family in a Gemini model name: 3.8 and "flash" in "gemini-3.8-flash". On
 * Vertex AI a model may also be named by its resource
 * ("projects/…/locations/…/publishers/google/models/gemini-3.8-flash"), of which the last part is
 * the name. A name that is not of this form (a tuned endpoint, another family) has generation 0.
 */
function geminiName(model: string): { generation: number; family: string } {
  const match = /^gemini-(\d+(?:\.\d+)?)-(.+)$/.exec(model.toLowerCase().split("/").pop() ?? "");
  return match ? { generation: Number(match[1]), family: match[2] } : { generation: 0, family: "" };
}

/** Token budgets that every Gemini 2.5 model accepts (their ranges differ at both ends). */
const THINKING_BUDGETS: Record<string, number> = { low: 1024, medium: 8192, high: 24576 };

type ThinkingConfig = NonNullable<NonNullable<LlmAgentConfig["generateContentConfig"]>["thinkingConfig"]>;

/** What the provider is sent for a level: the level itself, or its budget for a model that takes budgets. */
export function thinkingConfig(model: string, effort: string): ThinkingConfig {
  if (geminiName(model).generation < 3) return { thinkingBudget: THINKING_BUDGETS[effort] };
  // The client's own type lists the levels it knew when it was released; the provider takes the name.
  return { thinkingLevel: effort.toUpperCase() as ThinkingConfig["thinkingLevel"] };
}

// ---------------------------------------------------------------- model list

/** Name parts of Gemini models that do something other than answer in text with tools. */
const NOT_A_CHAT_MODEL = /(^|-)(tts|audio|image|imagen|embedding|live|transcribe|banana)(-|$)/;
const MODELS_TTL_MS = 10 * 60_000;
/** One request to the provider, and the whole discovery with all its probes. */
const LIST_TIMEOUT_MS = 15_000;
const DISCOVERY_TIMEOUT_MS = 30_000;
/** How many models are probed at a time; a listing has a few dozen, and the quota is shared with the runs. */
const PROBES_AT_ONCE = 8;

interface Listing {
  models: ModelOption[];
  /** Why the list is empty, stale or possibly incomplete; null when it is complete and current. */
  error: string | null;
}

let listed: { provider: string; at: number; listing: Listing } | null = null;
let discovering: Promise<Listing> | null = null;

/** The message of a provider error: the API answers with JSON, of which only the sentence is of use. */
function reasonOf(error: unknown): string {
  const message = (error as Error)?.message ?? String(error);
  try {
    const parsed = JSON.parse(message) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message.split("\n")[0].slice(0, 300);
  } catch {
    // Not JSON: the message is the sentence.
  }
  return message.split("\n")[0].slice(0, 300);
}

/** Newest generation first, then by name: "gemini-4-x" before "gemini-3.8-flash" before "gemini-3.8-flash-lite". */
function byVersion(a: string, b: string): number {
  const version = (id: string) => Number(/\d+(\.\d+)?/.exec(id)?.[0] ?? 0);
  return version(b) - version(a) || a.localeCompare(b, "en", { numeric: true });
}

/**
 * The Gemini models the configured provider can run, or nothing when it cannot be asked.
 *
 * Vertex AI lists every publisher model, including ones the project cannot call in its location
 * (retired, or not served there), and says nothing else about them. So each candidate is probed with
 * a token count — a call that is not billed and answers 404 for a model the project cannot use.
 * The Gemini API lists what the key may call and which actions each model supports, so no probe is
 * needed there.
 */
async function providerModels(refresh = false): Promise<Listing> {
  if (!usesVertex() && !hasApiKey()) {
    return { models: [], error: "No model provider is configured for Google ADK, so there is nothing to list. Run the agent check for how to set one up." };
  }
  const provider = describeProvider();
  if (!refresh && listed && listed.provider === provider && Date.now() - listed.at < MODELS_TTL_MS) return listed.listing;

  // Requests that arrive while the provider is being asked share the one answer.
  discovering ??= discover().finally(() => (discovering = null));
  try {
    const listing = await discovering;
    listed = { provider, at: Date.now(), listing };
    return listing;
  } catch (e) {
    // While the provider cannot be asked, the last list that worked is better than none.
    if (listed?.provider === provider) {
      return { models: listed.listing.models, error: `The list could not be refreshed (${reasonOf(e)}). This is the last one that was loaded.` };
    }
    return { models: [], error: `The provider could not be asked for its models (${reasonOf(e)}).` };
  }
}

async function discover(): Promise<Listing> {
  const { Gemini } = await loadAdk();
  // The same client a run gets: ADK reads the provider from the environment.
  const client = new Gemini({}).apiClient;
  const config = { httpOptions: { timeout: LIST_TIMEOUT_MS }, abortSignal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS) };

  const found = new Map<string, string>(); // id → display name
  const pager = await client.models.list({ config: { ...config, pageSize: 200, queryBase: true } });
  for await (const model of pager) {
    const id = model.name?.split("/").pop();
    if (!id || !/^gemini-/.test(id) || NOT_A_CHAT_MODEL.test(id)) continue;
    if (model.supportedActions?.length && !model.supportedActions.includes("generateContent")) continue;
    found.set(id, model.displayName?.trim() || id);
  }

  let ids = [...found.keys()];
  let unchecked: { count: number; reason: string } | null = null;
  if (usesVertex()) {
    const usable = new Array<boolean>(ids.length).fill(true);
    let next = 0;
    const probe = async () => {
      for (let i = next++; i < ids.length; i = next++) {
        try {
          await client.models.countTokens({ model: ids[i], contents: "ping", config });
        } catch (e) {
          const status = (e as { status?: number }).status;
          // Not found, or not a text model: leave it out. Anything else (a rate limit, a timeout)
          // says nothing about the model, so it stays in the list and the list says so.
          if (status === 404 || status === 400) usable[i] = false;
          else unchecked = { count: (unchecked?.count ?? 0) + 1, reason: reasonOf(e) };
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PROBES_AT_ONCE, ids.length) }, probe));
    ids = ids.filter((_, i) => usable[i]);
  }

  const models = ids
    .sort(byVersion)
    .map((id): ModelOption => ({ value: id, label: found.get(id) ?? id, description: "", resolved: null, alias: false, group: null, efforts: thinkingLevels(id) }));
  const skipped = unchecked as { count: number; reason: string } | null;
  return {
    models,
    error: skipped
      ? `${skipped.count} of the listed models could not be checked (${skipped.reason}), so the list may include models this project cannot call.`
      : null,
  };
}

// ------------------------------------------------------------------ retries

/**
 * How long to wait before the second, third and fourth attempt of one call to the model. ADK does
 * not retry, and the client under it retries only when asked to, so this is the one place that does:
 * a rate limit or a short outage should cost half a minute, not the minutes of work before it.
 */
const RETRY_DELAYS_MS = [2_000, 8_000, 20_000];

/** A failure that says nothing about the request: the same call may work a moment later. */
function mayPass(error: unknown): boolean {
  const status = (error as { status?: unknown })?.status;
  if (typeof status === "number") return [408, 429, 500, 502, 503, 504].includes(status);
  return /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|overloaded|rate limit|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|socket hang up/i.test(
    (error as Error)?.message ?? "",
  );
}

/** Resolves after `ms`, or at once when the run is cancelled. */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
    if (signal.aborted) done();
  });

type Usage = LlmResponse["usageMetadata"];

/**
 * The same model, with calls that fail before they produce anything tried again. A call that has
 * already delivered part of a response is never repeated: the loop has seen that part.
 * The result inherits from the model, so that ADK still recognises what kind of model it is.
 *
 * This is also where a call to the model is counted: `onCall` is told the usage of every call that
 * ended. The events of the loop cannot say that. A streamed call arrives as several complete
 * events (its thinking, each tool call) followed by one without content that carries the totals.
 */
function withRetries(llm: BaseLlm, run: AgentRun, delays: number[], onCall: (usage: Usage) => void): BaseLlm {
  const retrying = Object.create(llm) as BaseLlm;
  retrying.generateContentAsync = async function* (request, stream, abortSignal) {
    for (let attempt = 1; ; attempt++) {
      let delivered = false;
      let usage: Usage;
      try {
        for await (const response of llm.generateContentAsync(request, stream, abortSignal)) {
          delivered = true;
          if (response.usageMetadata) usage = response.usageMetadata; // counts are running totals: the last one holds
          yield response;
        }
        onCall(usage);
        return;
      } catch (e) {
        const delay = delays[attempt - 1];
        if (delivered || delay === undefined || run.signal.aborted || !mayPass(e)) throw e;
        const delayMs = Math.round(delay * (0.75 + Math.random() * 0.5));
        run.onEvent({ type: "retry", attempt: attempt + 1, attempts: delays.length + 1, delayMs, reason: reasonOf(e) });
        await pause(delayMs, run.signal);
        if (run.signal.aborted) throw e;
      }
    }
  };
  return retrying;
}

/** What a coding harness would tell its model; ADK has no such prompt, so the wiki-writing runs get this one. */
const WORKING_RULES = `You are a software engineering agent that works autonomously through tools. You cannot ask questions, so decide and continue. Text you write between tool calls is shown to the user as progress: keep it to a short line about what you are doing, and say nothing when there is nothing new.

Your tools: read (a file with line numbers, or the entries of a directory), glob (find files by name pattern), grep (search file contents with a regular expression), write (create or replace a file) and edit (replace an exact piece of text in a file). There is no shell and no network access.

How to work:
- Explore before you write: list the top directory, read the manifests and entry points, then follow what matters. Never describe a file you have not read.
- Ask for several files or searches in one step when none of them depends on another's result: each step is a round trip. Make edits that build on each other in separate steps.
- A result that ends with a note in parentheses was cut short. When you need the rest, do what the note says: continue from the offset it gives, or narrow the pattern or the path.
- A tool result that starts with "Error:" says what to change. Adjust the call instead of repeating it.
- In a long session the results of older read, glob and grep calls and the content of older write calls are replaced by a note in parentheses to save space. The files are unchanged: read one again when you need its content, and do not describe it from memory.
- Keep going until the task is complete, then finish with a short plain-text summary of what you did.`;

function systemInstruction(run: AgentRun): string {
  return [
    ...(run.plainSystemPrompt ? [] : [WORKING_RULES, ""]),
    run.instructions,
    "",
    "## Paths in this session",
    `The current working directory is ${run.cwd}. Relative paths given to tools are resolved against it.`,
    ...(run.readDirs?.length ? [`You may also read inside: ${run.readDirs.join(", ")}.`] : []),
    run.writeDir
      ? `You may write only .md files inside ${run.writeDir}. Every other location is read-only or off limits.`
      : "This session is read-only.",
  ].join("\n");
}

/** A run that writes gets all five tools; a read-only run is not even offered the two that write. */
async function buildTools(run: AgentRun) {
  const { FunctionTool } = await loadAdk();
  const files = createFileTools(run, run.onEvent);
  const path = z.string().describe("File path, absolute or relative to the current working directory.");
  const read = [
    new FunctionTool({
      name: "read",
      description: `Reads a text file and returns its lines prefixed with line numbers, at most ${LIMITS.readLines} lines per call. Given a directory, returns its entries (directories end with "/").`,
      parameters: z.object({
        path,
        offset: z.number().int().optional().describe("First line to return, starting at 1."),
        limit: z.number().int().optional().describe("How many lines to return."),
      }),
      execute: (input) => files.read(input),
    }),
    new FunctionTool({
      name: "glob",
      description: `Finds files by glob pattern, for example "**/*.ts" or "src/**/package.json". A pattern without a slash matches file names at any depth. Returns at most ${LIMITS.globResults} paths.`,
      parameters: z.object({
        pattern: z.string().describe("Glob pattern, relative to the searched directory."),
        path: z.string().optional().describe("Directory to search; the current working directory when omitted."),
      }),
      execute: (input) => files.glob(input),
    }),
    new FunctionTool({
      name: "grep",
      description: `Searches file contents with a JavaScript regular expression and returns matching lines as "path:line: text", at most ${LIMITS.grepMatches} matches.`,
      parameters: z.object({
        pattern: z.string().describe("Regular expression to search for."),
        path: z.string().optional().describe("File or directory to search; the current working directory when omitted."),
        include: z.string().optional().describe('Glob that limits which files are searched, for example "*.ts".'),
        ignore_case: z.boolean().optional().describe("Match without regard to letter case."),
      }),
      execute: (input) => files.grep(input),
    }),
  ];
  if (!run.writeDir) return read;
  return [
    ...read,
    new FunctionTool({
      name: "write",
      description: "Creates a file, or replaces its whole content if it exists. Missing directories are created.",
      parameters: z.object({ path, content: z.string().describe("The complete new content of the file.") }),
      // The note that stands in for the content of an old write call is not something to write.
      execute: async (input) =>
        typeof input.content === "string" && input.content.includes(WRITTEN)
          ? "Error: that is the note left in place of content that was removed from the conversation, not the content. Read the file, then write the whole new content."
          : files.write(input),
    }),
    new FunctionTool({
      name: "edit",
      description: "Replaces one exact piece of text in an existing file. The text must occur exactly once unless replace_all is set.",
      parameters: z.object({
        path,
        old_string: z.string().describe("The exact text to replace, including whitespace and line breaks."),
        new_string: z.string().describe("The text to put in its place."),
        replace_all: z.boolean().optional().describe("Replace every occurrence."),
      }),
      execute: (input) => files.edit(input),
    }),
  ];
}

function explain(message: string): string {
  const first = message.split("\n")[0].slice(0, 500).replace(/\.+$/, "");
  if (/credential|unauthenticated|permission|api key|401|403|project must be provided|location must be provided|quota/i.test(message)) {
    return `${first}. Google ADK cannot reach its model provider on this machine: open Settings, run the agent check and follow the hint there.`;
  }
  return first;
}

const OUT_OF_TURNS = "The agent ran out of turns before finishing.";

const NO_MODEL =
  "No model is chosen for the Google ADK backend. Choose one in Settings, for the knowledge bases and for Ask (or Model → Custom model id for one that is not listed), or set ATLAS_ADK_MODEL.";

/**
 * `llm` replaces the real model with another implementation, `retryDelaysMs` the waits between
 * attempts and `contextTokens` the size a conversation may reach; they exist so that the loop can
 * be tested without a provider, without waiting and without a conversation of real length.
 */
export function createAdkBackend(options: { llm?: (model: string) => BaseLlm; retryDelaysMs?: number[]; contextTokens?: number } = {}): AgentBackend {
  // A session that is to be continued (a chat) is kept in the database and outlives the server; a
  // run that nobody continues (a job, a check) has its session in memory and leaves nothing behind.
  let stored: Promise<BaseSessionService> | null = null;
  let passing: Promise<BaseSessionService> | null = null;
  const storedSessions = () => (stored ??= loadAdk().then(({ BaseSessionService }) => createSessionStore(BaseSessionService)));
  const passingSessions = () => (passing ??= loadAdk().then(({ InMemorySessionService }) => new InMemorySessionService()));

  async function run(run: AgentRun): Promise<AgentResult> {
    const started = Date.now();
    if (run.signal.aborted) throw new AgentError("Cancelled by user");
    const modelName = run.model || ADK_MODEL;
    if (!modelName) throw new AgentError(NO_MODEL);
    const effort = applicableEffort(run.effort, thinkingLevels(modelName));

    const { LlmAgent, LLMRegistry, Runner, StreamingMode, isLlmCallsLimitExceededError } = await loadAdk();

    // A session to resume is looked for where sessions are kept; one that is gone starts a new one.
    let service = await storedSessions();
    let sessionId: string | null = null;
    if (run.resume) sessionId = (await service.getSession({ appName: APP, userId: USER, sessionId: run.resume }))?.id ?? null;
    const isNew = !sessionId;
    if (isNew && !run.persistSession) service = await passingSessions();
    sessionId ??= (await service.createSession({ appName: APP, userId: USER })).id;
    const session = sessionId;

    let text = "";
    let turns = 0;
    const tokens: TokenUsage = { input: 0, output: 0 };
    let failure: string | null = null;
    let streamed = 0; // characters of the current text block already sent as deltas
    let inBlock = false;

    const textOf = (event: Event) =>
      (event.content?.parts ?? []).flatMap((part) => (part.text && !part.thought ? [part.text] : [])).join("");

    try {
      const instruction = systemInstruction(run);
      const contextTokens = options.contextTokens ?? ADK_CONTEXT_TOKENS;
      const agent = new LlmAgent({
        name: AGENT,
        description: "Writes and reads architecture knowledge bases.",
        model: withRetries(options.llm ? options.llm(modelName) : LLMRegistry.newLlm(modelName), run, options.retryDelaysMs ?? RETRY_DELAYS_MS, (usage) => {
          turns++;
          tokens.input += usage?.promptTokenCount ?? 0;
          tokens.output += (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
        }),
        instruction,
        ...(effort ? { generateContentConfig: { thinkingConfig: thinkingConfig(modelName, effort) } } : {}),
        tools: await buildTools(run),
        // ADK sends the whole conversation with every step; see adk-context.ts for what is dropped when it grows.
        ...(contextTokens > 0
          ? {
              contextCompactors: [
                contextBudget({
                  limitTokens: contextTokens,
                  overheadChars: instruction.length,
                  onTrim: (removed) => run.onEvent({ type: "context", removed }),
                }),
              ],
            }
          : {}),
      });
      const runner = new Runner({ appName: APP, agent, sessionService: service });
      run.onEvent({ type: "init", sessionId: session, model: modelName, effort });

      const events = runner.runAsync({
        userId: USER,
        sessionId: session,
        newMessage: { role: "user", parts: [{ text: run.prompt }] },
        runConfig: {
          streamingMode: run.streamText ? StreamingMode.SSE : StreamingMode.NONE,
          ...(run.maxTurns ? { maxLlmCalls: run.maxTurns } : {}),
        },
        abortSignal: run.signal,
      });

      for await (const event of events) {
        if (run.signal.aborted) break;
        if (event.errorCode || event.errorMessage) {
          // ADK reports its own turn limit as an error event, not as an exception.
          failure ??= /max number of llm calls/i.test(event.errorMessage ?? "")
            ? OUT_OF_TURNS
            : event.errorMessage || `The model returned an error (${event.errorCode}).`;
          continue;
        }
        if (event.author !== AGENT || event.content?.role !== "model") continue; // tool results travel as "user" content
        const chunk = textOf(event);
        if (event.partial) {
          if (!chunk || !run.streamText) continue;
          if (!inBlock) {
            inBlock = true;
            streamed = 0;
            run.onEvent({ type: "text-start" });
          }
          streamed += chunk.length;
          run.onEvent({ type: "text-delta", text: chunk });
          continue;
        }
        // A complete block of a response. Turns and tokens are counted per call to the model, in withRetries.
        if (chunk.trim()) {
          if (run.streamText) {
            if (!inBlock) run.onEvent({ type: "text-start" });
            // A response that was not streamed in pieces, or only in part, is completed here.
            if (chunk.length > streamed) run.onEvent({ type: "text-delta", text: chunk.slice(streamed) });
          }
          run.onEvent({ type: "text", text: chunk });
          text = chunk;
        }
        inBlock = false;
        streamed = 0;
      }
    } catch (e) {
      if (!run.signal.aborted) {
        failure ??= isLlmCallsLimitExceededError(e) ? OUT_OF_TURNS : ((e as Error).message ?? String(e));
      }
    }

    // A session that nobody can resume is dropped at once: a run that is not persisted, and a new
    // session whose first run failed (the caller never learns its id).
    const failed = run.signal.aborted || !!failure || turns === 0;
    if (!run.persistSession || (isNew && failed)) {
      await service.deleteSession({ appName: APP, userId: USER, sessionId: session }).catch(() => {});
    }

    if (run.signal.aborted) throw new AgentError("Cancelled by user");
    if (failure) throw new AgentError(explain(failure));
    if (turns === 0) throw new AgentError("The agent returned no result.");
    // ADK reports token counts but no price, so no cost is claimed.
    return {
      sessionId: run.persistSession ? session : null,
      text,
      // Gemini does not say which level a model thinks at when none is set.
      effort,
      costUsd: null,
      tokens: tokens.input + tokens.output > 0 ? tokens : null,
      numTurns: turns,
      durationMs: Date.now() - started,
    };
  }

  /**
   * The list is what the provider reports; a model can still be typed in, because the listing may
   * fail (no credentials yet, no network) or miss a model the project has access to.
   */
  /** ADK has no model of its own: one comes from Settings or from ATLAS_ADK_MODEL, or nothing can run. */
  const requiresModel = () => !ADK_MODEL;

  const listModels = async (refresh = false): Promise<ModelList> => ({
    backend: "adk",
    defaultModel: ADK_MODEL ?? null,
    selectionRequired: requiresModel(),
    customAllowed: true,
    defaultEfforts: ADK_MODEL ? thinkingLevels(ADK_MODEL) : [],
    ...(await providerModels(refresh)),
  });

  const version = async (): Promise<string | null> => {
    try {
      return (createRequire(import.meta.url)("@google/adk/package.json") as { version: string }).version;
    } catch {
      return null;
    }
  };

  async function check(model: string | null, effort?: EffortChoice): Promise<AgentCheck> {
    const result: AgentCheck = {
      ok: false,
      backend: "adk",
      model: model || ADK_MODEL || null,
      provider: describeProvider(),
      version: await version(),
      reply: null,
      error: null,
      hint: null,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const answer = await run({
        prompt: "Reply with the single word: ready",
        cwd: KB_DIR, // the least a run can be given: the folder every chat answer may read anyway
        instructions: "You are a connectivity check. Follow the instruction exactly and do not call any tool.",
        plainSystemPrompt: true,
        model,
        effort,
        maxTurns: 2,
        signal: controller.signal,
        onEvent() {},
      });
      result.ok = true;
      result.reply = answer.text;
    } catch (e) {
      result.error = controller.signal.aborted ? "Timed out after 90 seconds." : ((e as Error).message ?? String(e)).slice(0, 800);
      result.hint = HINT;
    } finally {
      clearTimeout(timer);
    }
    return result;
  }

  /** The history of a chat that was deleted, or that moved to another backend, would otherwise stay in the database. */
  async function disposeSession(sessionId: string): Promise<void> {
    deleteStoredSession(sessionId);
  }

  return {
    id: "adk",
    label: "Google ADK",
    run,
    disposeSession,
    requiresModel,
    listModels,
    check,
    describeProvider: async () => describeProvider(),
    version,
  };
}

const HINT =
  "For Google Vertex AI set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` (in the environment " +
  "or in `.env` next to the app) and sign in with `gcloud auth application-default login`, or point `GOOGLE_APPLICATION_CREDENTIALS` " +
  "at a service-account key. For the Gemini API set `GEMINI_API_KEY` instead. Restart the Atlas server after changing the environment, " +
  "then choose a model in Settings.";

export const adkBackend = createAdkBackend();
