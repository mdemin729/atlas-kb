// The data the benchmark keeps on disk: what a suite is, what a task is, and what one run leaves behind.

/** A set of repositories with their knowledge bases, and the tasks asked about them. */
export interface Suite {
  id: string;
  /** The Atlas data directory the knowledge bases and clones are taken from, relative to the project root. */
  source: string;
  /** Repository knowledge bases; the id is also the folder name of the clone under `repos/`. */
  repos: string[];
  /** System knowledge bases served next to them. Every source of each must be in `repos` or here. */
  systems: string[];
  /** Folder with the task files, relative to `bench/`. */
  tasks: string;
  /** Port the store of this suite is served on. */
  port: number;
  /**
   * An open suite does not tell a session which repositories a question concerns: the prompt lists
   * none, a tool lists them all with their descriptions, and a task is asked by its `openQuestion`.
   * Such a suite holds many more repositories than its tasks need.
   */
  open?: boolean;
  /** What the listing tool of an open suite says about each repository: its description on the git host. */
  descriptions?: Record<string, string>;
}

/**
 * What a task asks for. The first four are the kinds of the first corpus. The others came with a
 * corpus that has large monorepos: a mechanism inside one build module, the dependencies between
 * the modules of one repository, where a change has to be made, and how one repository uses a
 * contract of another.
 */
export type TaskCategory = "lookup" | "single-how" | "cross-flow" | "impact" | "module-internal" | "module-deps" | "where-change" | "extension-contract";

/** The kinds of task that need more than one repository. */
export const CROSS_REPO: TaskCategory[] = ["cross-flow", "impact", "extension-contract"];

export interface Statement {
  id: string;
  text: string;
  evidence?: string[];
}

export interface Task {
  id: string;
  category: TaskCategory;
  question: string;
  /** The same question for an open suite: it names no repository of the suite. */
  openQuestion?: string;
  reference: string;
  /** What a correct answer says. A vital fact weighs twice. */
  facts: (Statement & { vital: boolean })[];
  /** Plausible statements that are false; an answer that makes one is penalised. */
  distractors: (Statement & { why_false?: string })[];
  /** Repositories a correct answer involves. */
  repos: string[];
  /** Evidence files; each entry lists paths that are equally good. */
  files: string[][];
}

/** What a session is given. The model, the prompt and the limits are the same in every arm. */
export type ArmId =
  | "closed"
  | "clones"
  | "kb"
  | "fetch"
  | "fetch-kb"
  | "kb-told"
  | "fetch-kb-told"
  | "kb-only"
  | "kb-code"
  | "graph"
  | "graph-told"
  | "graph-only"
  | "graph-code"
  | "kb-graph-only"
  | "graph-installed"
  | "graph-installed-strict"
  | "graph-installed-only";

export interface Arm {
  id: ArmId;
  /** The checkouts are in the working directory and the file tools are offered. */
  clones: boolean;
  /**
   * No checkout is in the working directory when the session starts: it asks for one repository at
   * a time through a tool, as an agent that has to clone what it needs. The file tools are offered.
   */
  fetch: boolean;
  /** The Atlas MCP server is attached. */
  mcp: boolean;
  /** The prompt says that the knowledge bases exist and asks to start with them. */
  told?: boolean;
  /**
   * The MCP server also serves the code of the repositories (its tools that search and read a
   * clone). Every other arm with the server declines them, and is given what it was given before
   * those tools existed.
   */
  code?: boolean;
  /**
   * A Graphify MCP server is attached: a graph of the symbols of the same checkouts (classes, methods,
   * calls, imports, inheritance) built by tree-sitter without a model. It serves no code and no prose.
   */
  graph?: boolean;
  /**
   * Graphify as `graphify install` sets it up for Claude Code, in place of its MCP server: the block
   * it writes into CLAUDE.md, its hooks before a search or a read, and its command line. The graph is
   * in `graphify-out/` of the working directory, with named communities and the report.
   */
  installed?: boolean;
  /** The hooks are installed with `--strict`: the first search or read of a session is refused once. */
  strict?: boolean;
}

export type RunStatus = "ok" | "max_turns" | "max_budget" | "error";

/** Tokens of one model as the harness counts them; the four classes are priced differently. */
export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  costUsd: number;
}

export interface RunRecord {
  suite: string;
  run: string;
  task: string;
  arm: ArmId;
  trial: number;
  startedAt: string;
  /** Model and effort that were asked for; null leaves the choice to the harness. */
  requestedModel: string | null;
  requestedEffort: string | null;
  status: RunStatus;
  error: string | null;
  /** What the session really started with, as the harness reports it. */
  model: string | null;
  harnessVersion: string | null;
  tools: string[];
  mcpServers: { name: string; status: string }[];
  skills: number;
  plugins: number;
  costUsd: number | null;
  usage: Record<string, Usage>;
  /**
   * Cached input the first model call of the run could read. It was written by an earlier run with
   * the same prefix, so it says how much of the cost depends on the order of the runs.
   */
  firstCallCacheRead: number;
  /** Wall-clock time of the whole session, and the part of it spent waiting for the model. */
  wallMs: number;
  durationMs: number | null;
  durationApiMs: number | null;
  numTurns: number | null;
  modelCalls: number;
  toolCalls: Record<string, number>;
  /** Repositories the session fetched a checkout of, in order; absent in a record written before the arms that fetch. */
  fetched?: string[];
  denials: number;
  retries: number;
  /** What Graphify's hooks did in a session of an arm that has them: reminders added, calls refused. */
  /** The step limit of the run, when it had one: the most responses of the model, the answer among them. */
  maxCalls?: number;
  hookNudges?: number;
  hookDenials?: number;
  answer: string;
}

export type Verdict = "asserted" | "contradicted" | "absent";

export interface Judgment {
  judgeBackend: string;
  judgeModel: string | null;
  /** Verdict per statement id (facts and distractors). */
  verdicts: Record<string, Verdict>;
  /** Words that could tell the judge which arm wrote the answer, replaced before judging. */
  scrubbed: number;
}

export interface Score {
  /** Weighted share of the facts the answer asserts, 0 to 1. */
  recall: number;
  /** Facts the answer contradicts plus distractors it asserts. */
  falseClaims: number;
  /** Recall less the share of statements the answer got wrong, not below 0. The primary measure. */
  score: number;
  /** All vital facts asserted and nothing false. */
  correct: boolean;
  /** F1 of the repositories named in the answer's JSON block. */
  repoF1: number;
  /** Share of the evidence files the JSON block names. */
  fileRecall: number;
  /** The answer ended with a readable JSON block. */
  structured: boolean;
}
