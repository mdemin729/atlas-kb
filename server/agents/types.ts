import type { AgentBackendId, AgentCheck, ModelList, TokenUsage } from "../../shared/types.ts";
import type { EffortChoice } from "./effort.ts";

// What every agent backend has in common. Jobs and chat see only this: a small event stream
// and a final result. A backend is one harness (Claude Code, OpenCode, …) driven headlessly.

/** Tool names as the rest of the app knows them, whatever the harness calls its own tools. */
export type ToolName = "Read" | "Glob" | "Grep" | "Write" | "Edit";

export type AgentEvent =
  /** The run has started. `effort` is the level it runs at; null when the model is left at its own default. */
  | { type: "init"; sessionId: string; model: string; effort: string | null }
  /** A text block started (used to separate paragraphs while streaming). */
  | { type: "text-start" }
  | { type: "text-delta"; text: string }
  /** A complete text block from the agent. */
  | { type: "text"; text: string }
  /**
   * A call to the model failed in a way that may pass (a rate limit, an overloaded provider) and is
   * tried again after `delayMs`. `attempt` is the one that follows, out of `attempts`.
   */
  | { type: "retry"; attempt: number; attempts: number; delayMs: number; reason: string }
  /**
   * The backend shortened the conversation to keep it within its budget: `removed` older tool calls
   * lost their content (what a read or a search returned, what a write carried). The agent may read
   * some files again because of it.
   */
  | { type: "context"; removed: number }
  /** The agent called a tool. `path` is absolute; `pattern` is the glob or the search expression. */
  | { type: "tool"; tool: ToolName | (string & {}); path: string | null; pattern: string | null };

export interface AgentRun {
  prompt: string;
  /** Working directory; the agent may read anything inside it. */
  cwd: string;
  /** Extra directories the agent may read. */
  readDirs?: string[];
  /** The only directory the agent may write to (Markdown files only). Omit for a read-only agent. */
  writeDir?: string;
  /** Added to the harness's own system prompt, or used alone when `plainSystemPrompt` is set. */
  instructions: string;
  /** Use only `instructions` as the system prompt (for the Q&A agent, which is not a coding task). */
  plainSystemPrompt?: boolean;
  /**
   * The backend to run on; the one chosen in Settings when omitted. A caller that passes a session
   * or a model reads the backend once and passes it here, so that all three belong together even
   * if Settings change in between.
   */
  backend?: AgentBackendId;
  /** Model for this run, in the backend's notation; when omitted, the backend's own default is used. */
  model?: string | null;
  /**
   * How hard the model should think: a level the backend lists for a model (`ModelOption.efforts`),
   * or several in order of preference. A backend applies the first one the model in use takes, and
   * without one leaves the model at its own default, as it does when this is omitted.
   */
  effort?: EffortChoice;
  /** Session id returned by an earlier run of the same backend. */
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
  /**
   * The effort level the run was at, as far as the harness says: the one that was applied, or the
   * model's own default when the harness names it. Null when the model ran at a default nobody names.
   */
  effort: string | null;
  /** What the harness reports; null when it reports nothing, 0 when it knows no price for the model. */
  costUsd: number | null;
  /** Null when the harness reports no token counts. */
  tokens: TokenUsage | null;
  numTurns: number | null;
  durationMs: number | null;
}

export class AgentError extends Error {}

export interface AgentBackend {
  id: AgentBackendId;
  /** Name shown in the UI. */
  label: string;
  /** Runs one prompt to completion. `run.model` is already resolved: a model, or null for the harness default. */
  run(run: AgentRun): Promise<AgentResult>;
  /**
   * Forgets a session that was returned by a persisted run and will not be resumed (its chat was
   * deleted, or moved to another backend). Optional: a backend with nothing to free leaves it out.
   */
  disposeSession?(sessionId: string): Promise<void>;
  /**
   * True when a run without a model cannot work, because the harness has no default of its own and
   * none is configured. Must be cheap: it is asked before every job and answer. Left out by a
   * backend that always has a default.
   */
  requiresModel?(): boolean;
  /**
   * The models the harness offers on this machine. Must not cost model usage. A backend may remember
   * its answer; `refresh` asks again. A list that cannot be loaded is reported in `ModelList.error`
   * or thrown — the caller turns an exception into an empty list with that error.
   */
  listModels(refresh?: boolean): Promise<ModelList>;
  /** A one-turn round trip that proves the harness can start and reach its model provider, at the effort a run would use. */
  check(model: string | null, effort?: EffortChoice): Promise<AgentCheck>;
  /** Which model provider the harness will use, as far as it can be told without calling a model. */
  describeProvider(): Promise<string>;
  /** Version of the harness installed on this machine; null when it cannot be found. */
  version(): Promise<string | null>;
}
