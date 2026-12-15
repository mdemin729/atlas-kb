import type { StoreManifest } from "./store.ts";
import type { Arm, Suite, Task } from "./types.ts";

// The one prompt of the benchmark. Every arm gets the same text, except for the sentence that says
// where the checkouts are: in place, to be fetched, or not available. The prompt does not mention the
// knowledge bases: an arm that has them learns it from the MCP server, as any agent would. The two
// arms that are `told` are the exception, and exist to measure what that sentence changes.
//
// An open suite has a prompt of its own: it names no repository, says how many there are, and asks
// the task's `openQuestion`. Finding the repositories a question concerns is then part of the work.

export const ARMS: Record<Arm["id"], Arm> = {
  /** No files and no tools: what the model answers from memory. Tasks it solves measure nothing. */
  closed: { id: "closed", clones: false, fetch: false, mcp: false },
  /** The control: the checkouts and the tools to read them. */
  clones: { id: "clones", clones: true, fetch: false, mcp: false },
  /** The treatment: the same, plus the Atlas MCP server. */
  kb: { id: "kb", clones: true, fetch: false, mcp: true },
  /** No checkout to start with: the session fetches the repositories it decides it needs. */
  fetch: { id: "fetch", clones: false, fetch: true, mcp: false },
  /** The same, plus the Atlas MCP server: the wiki as the map of what to fetch. */
  "fetch-kb": { id: "fetch-kb", clones: false, fetch: true, mcp: true },
  /**
   * The two arms with the knowledge bases again, with one sentence more in the prompt: what a team
   * would put in its agent instructions. They show what the wikis are worth when they are used.
   */
  "kb-told": { id: "kb-told", clones: true, fetch: false, mcp: true, told: true },
  "fetch-kb-told": { id: "fetch-kb-told", clones: false, fetch: true, mcp: true, told: true },
  /** The wikis and no code at all: how far their content alone carries an answer. */
  "kb-only": { id: "kb-only", clones: false, fetch: false, mcp: true, told: true },
  /**
   * No checkout and no way to get one: the wikis, and the code as the same MCP server serves it.
   * What an agent has that is pointed at Atlas and at nothing else.
   */
  "kb-code": { id: "kb-code", clones: false, fetch: false, mcp: true, told: true, code: true },
  /**
   * The arms of another tool in place of the wikis: a Graphify graph of the same checkouts over an
   * MCP server of its own. `graph` and `graph-told` are `kb` and `kb-told` with that server instead
   * of Atlas, `graph-only` is `kb-only`.
   */
  graph: { id: "graph", clones: true, fetch: false, mcp: false, graph: true },
  "graph-told": { id: "graph-told", clones: true, fetch: false, mcp: false, graph: true, told: true },
  "graph-only": { id: "graph-only", clones: false, fetch: false, mcp: false, graph: true, told: true },
  /** `kb-code` with the graph next to it: Atlas serves the code, the graph is one more way to find the place. */
  "graph-code": { id: "graph-code", clones: false, fetch: false, mcp: true, code: true, graph: true, told: true },
  /** The wikis and the graph and no code: whether the two kinds of content add up. */
  "kb-graph-only": { id: "kb-graph-only", clones: false, fetch: false, mcp: true, graph: true, told: true },
  /**
   * Graphify as it installs itself into Claude Code, in place of its MCP server: its block of
   * instructions, its hooks and its command line, over a graph with named communities and the
   * report. The prompt of the task is that of `clones`: what the session knows about the graph it
   * knows from Graphify. `-strict` has the hooks refuse the first search or read once, `-only` has no code.
   */
  "graph-installed": { id: "graph-installed", clones: true, fetch: false, mcp: false, installed: true },
  "graph-installed-strict": { id: "graph-installed-strict", clones: true, fetch: false, mcp: false, installed: true, strict: true },
  "graph-installed-only": { id: "graph-installed-only", clones: false, fetch: false, mcp: false, installed: true },
};

/** The sentence of the arms that are told. It names no tool: the MCP server describes its own. */
export const TOLD =
  "Architecture wikis of these repositories and of the system as a whole are served by the `atlas` tools. Start with them to find where the answer lies, then confirm the details in the code.";

/** The same for the arm that has the wikis and nothing else. */
export const TOLD_ONLY = "Architecture wikis of these repositories and of the system as a whole are served by the `atlas` tools.";

/** The same for the arm that reads the code through the server as well. It names no tool either. */
export const TOLD_CODE =
  "Architecture wikis of these repositories and of the system as a whole are served by the `atlas` tools, and so is their code. Start with the wikis to find where the answer lies, then confirm the details in the code.";
export const TOLD_OPEN_CODE =
  "Architecture wikis of these repositories and of the systems they form are served by the `atlas` tools, and so is their code. Start with the wikis to find where the answer lies, then confirm the details in the code.";
/** The sentences of the arms with a Graphify graph. They say what the graph holds, as the others say what the wikis are. */
const GRAPH = "A knowledge graph of the code of these repositories (their classes and methods, and the calls, imports and inheritance between them) is served by the `graphify` tools.";
export const TOLD_GRAPH = `${GRAPH} Start with it to find where the answer lies, then confirm the details in the code.`;
export const TOLD_GRAPH_ONLY = GRAPH;
export const TOLD_GRAPH_CODE = `${GRAPH} Their code is served by the \`atlas\` tools. Start with the graph to find where the answer lies, then confirm the details in the code.`;
/** Which of them an arm with the graph gets. */
const toldGraph = (arm: Arm) => (arm.code ? TOLD_GRAPH_CODE : arm.clones || arm.fetch ? TOLD_GRAPH : arm.mcp ? `${TOLD_ONLY} ${GRAPH}` : TOLD_GRAPH_ONLY);
/** Where the code is, for that arm. */
const NOT_CHECKED_OUT = "None of them is checked out in this session.";

/** The same two for an open suite, where the wikis cover an organisation and not one system. */
export const TOLD_OPEN =
  "Architecture wikis of these repositories and of the systems they form are served by the `atlas` tools. Start with them to find where the answer lies, then confirm the details in the code.";
export const TOLD_OPEN_ONLY = "Architecture wikis of these repositories and of the systems they form are served by the `atlas` tools.";

/** The in-process server and the tool a session without checkouts gets them from. */
export const WORKSPACE_SERVER = "workspace";
export const FETCH_TOOL = "fetch_repository";
/** The tool of an open suite that says which repositories there are. */
export const LIST_TOOL = "list_repositories";

/** The opening of a prompt in an open suite: how many repositories there are, and nothing about which matter. */
function openPrompt(suite: Suite, task: Task, arm: Arm): string[] {
  if (!task.openQuestion) throw new Error(`Task ${task.id} has no openQuestion, and suite ${suite.id} is open.`);
  const listed = arm.clones || arm.fetch || arm.mcp || arm.graph || arm.installed;
  return [
    `You are helping an engineer in an organisation with ${suite.repos.length} git repositories.` +
      (listed ? " The tool `" + LIST_TOOL + "` lists them with their descriptions." : ""),
    "",
    arm.clones
      ? "The checkouts of all of them are in `repos/<name>` under the current directory."
      : arm.fetch
        ? "None of them is checked out yet. The tool `" + FETCH_TOOL + "` puts the checkout of one repository into `repos/<name>` under the current directory."
        : arm.code
          ? NOT_CHECKED_OUT
          : arm.mcp || arm.graph || arm.installed
            ? "You have no access to their code in this session."
            : "You have no access to their code in this session; answer from what you know.",
    ...(arm.told ? ["", arm.graph ? toldGraph(arm) : arm.code ? TOLD_OPEN_CODE : arm.clones || arm.fetch ? TOLD_OPEN : TOLD_OPEN_ONLY] : []),
    "",
    "Question:",
    "",
    task.openQuestion,
  ];
}

/**
 * The sentence of a run with a step limit. It is the run's, not an arm's: every arm of such a run
 * gets it, and a run without a limit gets the prompt it always had.
 */
export const stepLimit = (steps: number) =>
  `You have at most ${steps} steps for this. A step is one response of yours, whether it calls tools or not, and it may call several tools at once. Your last step must be the answer: a session that is still calling tools at step ${steps} is stopped without one.`;

export function taskPrompt(suite: Suite, manifest: StoreManifest, task: Task, arm: Arm, steps?: number): string {
  const repos = suite.repos.map((id) => {
    const kb = manifest.kbs.find((candidate) => candidate.id === id);
    return `- ${id}: ${kb?.url ?? "unknown remote"} at commit ${kb?.commit?.slice(0, 12) ?? "unknown"}`;
  });
  const opening = suite.open
    ? openPrompt(suite, task, arm)
    : [
        "You are helping an engineer who works on a system made of these git repositories:",
        "",
        ...repos,
        "",
        arm.clones
          ? "Their checkouts are in `repos/<name>` under the current directory, at exactly these commits."
          : arm.fetch
            ? "None of them is checked out yet. The tool `" + FETCH_TOOL + "` puts the checkout of one repository, at exactly this commit, into `repos/<name>` under the current directory."
            : arm.code
              ? NOT_CHECKED_OUT
              : arm.mcp || arm.graph || arm.installed
                ? "You have no access to their code in this session."
                : "You have no access to their code in this session; answer from what you know.",
        ...(arm.told ? ["", arm.graph ? toldGraph(arm) : arm.code ? TOLD_CODE : arm.clones || arm.fetch ? TOLD : TOLD_ONLY] : []),
        "",
        "Question:",
        "",
        task.question,
      ];
  return [
    ...opening,
    ...(steps === undefined ? [] : ["", stepLimit(steps)]),
    "",
    "Write the answer for an engineer who will act on it:",
    "",
    `- Be specific and correct for ${suite.open ? "the code as it is checked out" : "these commits"}. Say what you could not establish instead of guessing.`,
    "- Name the repositories, files and identifiers involved, and cite source code as `<repo>/<path>:<line>`.",
    "- Describe the code, not how you found the answer: do not mention tools, searches or documents you consulted.",
    "- At most 350 words of prose.",
    "- End with a fenced `json` block of this shape, and nothing after it:",
    '  {"repos": ["<each repository the answer involves>"], "files": ["<repo>/<path>", "up to 8 source files that are the evidence"]}',
  ].join("\n");
}
