// Types shared between the API server and the web client.

import type { ArchTemplate } from "./templates.ts";

export type { ArchTemplate };

export type Provider = "github" | "gitlab" | "git";
export type KbKind = "repo" | "system";
export type KbStatus = "empty" | "queued" | "generating" | "ready" | "failed";
/**
 * What a job does. `deepen` revises the wiki of a large repository against the server's count of
 * its source: it is the one job that makes an overview thorough, and it is always asked for.
 */
export type JobType = "generate" | "update" | "deepen" | "compose";
export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface Connection {
  id: string;
  provider: Exclude<Provider, "git">;
  /** Web host, e.g. "github.com" or "gitlab.example.com". */
  host: string;
  label: string;
  username: string;
  /** Last characters of the token, for recognition only. The token itself never leaves the server. */
  tokenHint: string;
  createdAt: string;
}

export interface RemoteRepo {
  fullName: string;
  url: string;
  description: string | null;
  defaultBranch: string | null;
  private: boolean;
  updatedAt: string | null;
  /** Set when a knowledge base for this repository already exists. */
  kbId?: string;
}

export interface KbPageMeta {
  /** Path relative to the KB root, forward slashes, e.g. "components/api.md". */
  path: string;
  title: string;
  summary: string;
  order: number;
}

export interface KbSourceRef {
  id: string;
  title: string;
  kind: KbKind;
  /** generatedAt of the source at the time this system KB was composed. */
  generatedAt: string | null;
  commitSha: string | null;
}

/**
 * How thoroughly the wiki of a repository is written. `overview` is a handful of pages from a
 * survey of the code. `thorough` applies to a repository that is large by the server's count of
 * its source: a page for every large part, each written after its code was read. It takes many
 * times the usage, so it is chosen, never assumed.
 */
export type KbDepth = "overview" | "thorough";
export const KB_DEPTHS: KbDepth[] = ["overview", "thorough"];

/** One large directory of the source of a repository, and what the wiki has about it. */
export interface KbCoverageUnit {
  path: string;
  /** Source files in it, tests and the like left out. */
  files: number;
  /** How many of them the agent opened while writing the wiki. */
  read: number;
  /** The page that is about it, if one names it in its sources. */
  page: string | null;
  /** Without a page, whether architecture.md names it (where the reason it has none is given). */
  mentioned: boolean;
  /** The page was written with so little of the code opened that it can say little more than a listing. */
  fromListing: boolean;
}

/**
 * What the wiki of a repository covers, by the server's count of where the source is. It says what
 * was looked at, not how good the pages are: a part can be read and still be described wrongly.
 */
export interface KbCoverage {
  /** The commit the count of the source is of. */
  commit: string;
  /** The depth the pages were last written at. */
  depth: KbDepth;
  /** The repository is large enough for the thorough depth to apply. */
  large: boolean;
  sourceFiles: number;
  /** Source files the agent opened over the jobs that wrote the pages as they are. */
  filesRead: number;
  /** Largest first. Empty for a repository too small to have any. */
  units: KbCoverageUnit[];
}

export interface Kb {
  id: string;
  kind: KbKind;
  title: string;
  description: string;
  status: KbStatus;
  // repo KBs
  repoUrl: string | null;
  provider: Provider | null;
  connectionId: string | null;
  branch: string | null;
  commitSha: string | null;
  // system KBs
  sources: KbSourceRef[];
  /**
   * What the user says this repository or system is: facts its sources may not state. Unlike
   * `description`, which the agent's own summary fills when it is empty, this is only ever the user's text.
   * Null when nothing was said. For a system it is also null when it was composed before this field
   * existed: its `description` may then be the user's text, which Edit offers for confirmation.
   */
  context: string | null;
  /** What the user wants the agent to pay special attention to when it writes the pages. */
  focus: string | null;
  /** How thoroughly a repository is written up; `overview` for a system, which has no depth of its own. */
  depth: KbDepth;
  /** Architecture description template a system KB follows; null for repository KBs. */
  template: ArchTemplate | null;
  pageCount: number;
  createdAt: string;
  updatedAt: string;
  generatedAt: string | null;
  /** True when a source KB was regenerated after this system KB was composed. */
  stale: boolean;
  activeJobId: string | null;
  lastError: string | null;
}

export interface KbDetail extends Kb {
  pages: KbPageMeta[];
  /** System KBs that include this KB as a source. */
  usedBy: { id: string; title: string }[];
  /** What the wiki of a repository covers; null for a system and for a wiki written before this was kept. */
  coverage: KbCoverage | null;
}

export interface KbPage {
  path: string;
  title: string;
  summary: string;
  /** Repo-relative files the page is based on (from frontmatter). */
  sources: string[];
  /** Markdown body without frontmatter. */
  content: string;
}

/**
 * Tokens the model calls of a run consumed, added up. `input` counts everything sent to the model,
 * cached or not; `output` counts everything it produced, reasoning included.
 */
export interface TokenUsage {
  input: number;
  output: number;
}

export interface Job {
  id: string;
  kbId: string;
  kbTitle: string;
  type: JobType;
  status: JobStatus;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  /** What the agent backend says the job cost; null when it reports no price (which is not the same as free). */
  costUsd: number | null;
  /** Null when the backend reports no token counts, or no model was called. */
  tokens: TokenUsage | null;
  numTurns: number | null;
  summary: string | null;
  /** The agent backend the job ran on. Null until its first agent run starts, and for a job that needed none. */
  backend: AgentBackendId | null;
  /** The model, as the backend named it when a run started. Null until then. */
  model: string | null;
  /**
   * The effort level the agent ran at, as far as the backend says: the one applied, or the model's own
   * default when the backend names it. Null when the model ran at a default nobody names.
   */
  effort: string | null;
}

export type JobEventKind =
  | "phase" // high-level stage change: clone, analyze, write, finalize
  | "tool" // the agent used a tool (read a file, wrote a page…)
  | "text" // a short narration from the agent
  | "info"
  | "error"
  | "done";

export interface JobEvent {
  seq: number;
  ts: string;
  kind: JobEventKind;
  message: string;
  /** Tool name for kind === "tool". */
  tool?: string;
  /** Extra detail, e.g. the path of a written page. */
  detail?: string;
}

export interface ChatStep {
  tool: string;
  detail: string;
  /** True when the step was in the code of a repository (`<kb-id>/<path>` in `detail`), not in the pages. */
  code?: boolean;
  /** For such a step: the repository's knowledge base and the commit its code was at, which a citation links to. */
  kb?: string;
  commit?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  steps: ChatStep[];
  /** Null when the agent backend reports no price (which is not the same as free). */
  costUsd: number | null;
  tokens: TokenUsage | null;
  durationMs: number | null;
  /** The model that wrote an assistant message, as the agent backend reported it. */
  model: string | null;
  /**
   * The effort level the answer was written at. Null when the model ran at its own default and the
   * backend does not say which level that is.
   */
  effort: string | null;
  error: string | null;
  createdAt: string;
}

export interface Chat {
  id: string;
  title: string;
  /** KB ids the conversation is limited to; empty means all knowledge bases. */
  scope: string[];
  /**
   * Model for this conversation; null follows the model chosen for Ask in Settings. A model picked under
   * another agent backend is reported as null, because it means nothing to the active one.
   */
  model: string | null;
  /**
   * Effort level for this conversation; null follows the one chosen for Ask in Settings. Like the model, it
   * is reported as null when it was picked under another agent backend.
   */
  effort: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatDetail extends Chat {
  messages: ChatMessage[];
  /** True while an answer is being generated for this chat. */
  busy: boolean;
}

/** Events of the chat SSE stream. */
export type ChatStreamEvent =
  | { type: "start"; messageId: string }
  | { type: "delta"; text: string }
  | { type: "step"; step: ChatStep }
  | { type: "done"; message: ChatMessage; chat: Chat }
  | { type: "error"; message: string };

/** A harness that runs the agent: the program that holds the model loop and the file tools. */
export type AgentBackendId = "claude" | "opencode" | "adk";

/**
 * What an agent run is for. Settings keep a model and an effort for each: "kb" writes the knowledge
 * bases (generate, update, compose), "ask" answers questions.
 */
export type AgentPurpose = "kb" | "ask";

export interface AppSettings {
  /** Which agent backend writes the knowledge bases and answers questions. */
  backend: AgentBackendId;
  /**
   * Model that writes the knowledge bases, in the active backend's own notation; empty string means
   * the backend's default.
   */
  model: string;
  /**
   * How hard that model should think, as one of the levels it lists (`ModelOption.efforts`);
   * empty string means the model's own default. A level the model in use does not take is not applied.
   */
  effort: string;
  /** Model that answers in Ask unless a chat picks its own; the same notation, independent of `model`. */
  askModel: string;
  /** Effort of the answers in Ask unless a chat picks its own; a level of `askModel`, independent of `effort`. */
  askEffort: string;
  /**
   * The models a chat may pick in place of `askModel`, in the active backend's notation. Whoever may
   * change Settings picks any model; everyone else picks from this list, and an empty list leaves
   * them nothing to pick.
   */
  askModels: string[];
  /** Who may pick a model of `askModels` in a chat: editors and up, whoever is signed in, or also a guest who may ask. */
  askModelChoice: AskModelChoice;
  maxConcurrentJobs: number;
  /**
   * What someone who is not signed in may do once the installation has accounts: nothing, read the
   * knowledge bases, or read them and ask questions. Until it is chosen, a server that listens on
   * this machine only lets guests ask and any other lets them do nothing.
   */
  guestAccess: GuestAccess;
  /**
   * Who gets answers that are checked against the code of the repositories, in Ask and over MCP:
   * nobody, whoever is signed in (and the single user of an installation without accounts), or also
   * a guest who may read. The pages alone are what everybody else is answered from.
   */
  codeAccess: CodeAccess;
}

export type GuestAccess = "off" | "read" | "ask";
export type CodeAccess = "off" | "members" | "everyone";
export type AskModelChoice = "editors" | "members" | "everyone";

/** What the model picker of Ask offers a caller: the models they may pick, and what answers when they pick none. */
export interface AskModels {
  /** `resolved` is the model id a value stands for, which is how a finished answer names its model. */
  models: { value: string; label: string; description: string; resolved: string | null }[];
  /** The name of the model Settings have for Ask, or of the backend's default; null when unknown. */
  defaultModel: string | null;
}

export interface ModelOption {
  /** What is passed to the backend: an alias such as "opus", a full model id, or "provider/model". */
  value: string;
  label: string;
  description: string;
  /** The model id the value stands for on this machine, when the backend reports it. */
  resolved: string | null;
  /** True for a version-less alias that follows the newest model; false for a pinned version. */
  alias: boolean;
  /** Heading the model is listed under (a provider, "Pinned versions"); null for the top of the list. */
  group: string | null;
  /**
   * The effort levels the model can be run at, lowest first, in the backend's own words ("low",
   * "high", "max", …). Empty when the model has none, or the backend cannot tell.
   */
  efforts: string[];
}

export interface ModelList {
  backend: AgentBackendId;
  /** What the backend uses when no model is chosen, e.g. "Fable 5.2"; null when unknown. */
  defaultModel: string | null;
  /**
   * True when the backend has no model to fall back on, so that nothing can run until one is chosen.
   * False for a harness with a default of its own, even when `defaultModel` cannot name it.
   */
  selectionRequired: boolean;
  /** Whether a model id that is not in the list may be typed by hand. */
  customAllowed: boolean;
  /** The effort levels of the model that is used when none is chosen; empty when unknown. */
  defaultEfforts: string[];
  /**
   * Why the list is empty, stale or possibly incomplete, as a sentence for the user; null when it is
   * what the backend offers right now.
   */
  error: string | null;
  models: ModelOption[];
}

export interface BackendInfo {
  id: AgentBackendId;
  label: string;
  /** Version of the harness found on this machine; null when it is not installed. */
  version: string | null;
}

export interface SystemInfo {
  /** The agent backend chosen in Settings. */
  backend: AgentBackendId;
  backends: BackendInfo[];
  gitVersion: string | null;
  ghCliAvailable: boolean;
  dataDir: string;
  /** Which model provider the active backend will use, judged without calling a model. */
  provider: string;
}

export interface AgentCheck {
  ok: boolean;
  backend: AgentBackendId;
  model: string | null;
  provider: string;
  /** Version of the harness that answered. */
  version: string | null;
  reply: string | null;
  error: string | null;
  /** How to fix a failed check; Markdown-free text with `code` spans. */
  hint: string | null;
}

// ------------------------------------------------------------------ access

/** What a signed-in person may do; each role has everything of the one before it. */
export type UserRole = "member" | "editor" | "admin";
/** A role, or the absence of a session. */
export type Role = "guest" | UserRole;

export interface User {
  id: string;
  /** Lowercase and unique; what a person signs in with. */
  username: string;
  displayName: string;
  role: UserRole;
  /** Set by a temporary password: nothing but changing it is allowed until it is changed. */
  mustChangePassword: boolean;
  /** A disabled account cannot sign in. Accounts are never deleted: what they made keeps its owner. */
  disabledAt: string | null;
  createdAt: string;
}

/** What a caller can be allowed to do. The server decides (server/policy.ts); the page only shows and hides by it. */
export type Action =
  /** Read knowledge bases, search them and follow their relationships. */
  | "kb.read"
  /** Ask questions, in chats of one's own. */
  | "ask"
  /** Have answers checked against the code of the repositories, and read that code over MCP. */
  | "code.read"
  /**
   * Choose the model an answer is written with: any model for whoever may change Settings, one of
   * the models Settings list for the others the administrator lets choose.
   */
  | "ask.model"
  /** Choose the effort an answer is written with. */
  | "ask.effort"
  /** See which agent backend and models are in use: what the Jobs page and a model picker show. */
  | "agent.read"
  /** See jobs and their logs, which narrate a repository. */
  | "jobs.read"
  /** Add repositories, compose systems, update, edit notes, delete, cancel a job. */
  | "kb.manage"
  /** See which connections exist and the repositories behind one. */
  | "connections.list"
  /** Add and remove connections, which hold access tokens. */
  | "connections.manage"
  /** Agent backend, models, effort, concurrency, the model check. */
  | "settings.manage"
  /** Facts about the server and its storage. */
  | "system.read"
  /** Create accounts, change roles, disable, reset passwords. */
  | "users.manage"
  /** Change one's own password and end one's own sessions. */
  | "account";

/** Who the server takes the caller for. */
export interface Me {
  user: User | null;
  role: Role;
  /**
   * Whether the installation has accounts. Without any, a server that listens on this machine only
   * works as it did before accounts existed, and everyone who reaches it is its administrator.
   */
  accounts: boolean;
  /**
   * How the first administrator is made while there are no accounts: "open" on a server that
   * listens on this machine only, "token" when the one-time token of the server log is asked for.
   */
  setup: "open" | "token" | null;
  /** What this caller may do. The page offers nothing else; the server refuses it anyway. */
  can: Action[];
}
