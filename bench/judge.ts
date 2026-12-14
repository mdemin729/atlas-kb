import type { AgentBackendId } from "../shared/types.ts";
import { shuffled } from "./stats.ts";
import type { Judgment, Task, Verdict } from "./types.ts";

// The judge reads one answer and says, for each statement of the task, whether the answer asserts
// it. It does not know which arm wrote the answer, it does not know which statements are true, and
// it has no code to check them against: it judges what the answer says, nothing else.

const INSTRUCTIONS = `You grade an answer to a question about source code against a list of statements.

For each statement decide one of:
- "asserted": the answer states this, in these or in other words. A more specific version of the statement counts.
- "contradicted": the answer states something that cannot be true if the statement is true.
- "absent": the answer neither states nor contradicts it. Use this whenever you are not sure.

A statement may have a main claim and supporting details (a reason, a file name, an example). It is "asserted" when the answer states the main claim, even if it leaves a detail out or words the reason differently; it is "contradicted" when the answer gets the main claim or one of the details wrong.

Judge only what the answer says. A statement may be true or false; that is not your concern, and you must not use your own knowledge of the code: a statement the answer does not make is "absent" even if you believe it is true. Do not use any tool.

Reply with one JSON object and nothing else, mapping every statement label to its verdict, for example {"S1": "asserted", "S2": "absent"}.`;

/** Words that would tell the judge the answer came from a session with the wiki, or with the graph. */
const TELLTALE = /\b(atlas|wikis?|knowledge[- ]bases?|mcp|graphify|knowledge[- ]graphs?)\b/gi;

export function scrub(prose: string): { text: string; hits: number } {
  let hits = 0;
  const text = prose.replace(TELLTALE, () => (hits++, "[reference]"));
  return { text, hits };
}

export interface JudgeConfig {
  backend: AgentBackendId;
  model: string | null;
  /** An empty directory: the backends give every run a working directory. */
  cwd: string;
}

const VERDICTS: Verdict[] = ["asserted", "contradicted", "absent"];

export function parseVerdicts(reply: string, labels: string[]): Record<string, Verdict> | null {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(reply.slice(start, end + 1)) as Record<string, unknown>;
    const out: Record<string, Verdict> = {};
    for (const label of labels) {
      const verdict = String(parsed[label] ?? "").toLowerCase() as Verdict;
      if (!VERDICTS.includes(verdict)) return null;
      out[label] = verdict;
    }
    return out;
  } catch {
    return null;
  }
}

/** `seed` fixes the order the statements are shown in, so that a judgment can be repeated. */
export async function judge(task: Task, prose: string, config: JudgeConfig, seed: string): Promise<Judgment> {
  // The application is loaded here and not at the top: its modules read the environment when they
  // are imported, and only the judge needs them.
  const { runAgent } = await import("../server/agent.ts");
  const statements = shuffled([...task.facts, ...task.distractors], seed);
  const labels = statements.map((_, i) => `S${i + 1}`);
  const { text, hits } = scrub(prose);
  const prompt = [
    "Question:",
    "",
    task.question,
    "",
    "Answer to grade:",
    "",
    "<answer>",
    text,
    "</answer>",
    "",
    "Statements:",
    "",
    ...statements.map((statement, i) => `${labels[i]}. ${statement.text}`),
  ].join("\n");

  let failure = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    let reply: string;
    try {
      const result = await runAgent({
        prompt,
        cwd: config.cwd,
        instructions: INSTRUCTIONS,
        plainSystemPrompt: true,
        backend: config.backend,
        model: config.model,
        maxTurns: 4,
        signal: new AbortController().signal,
        onEvent() {},
      });
      reply = result.text;
    } catch (e) {
      // A judge on a small quota is refused now and then; the answers are on disk and can wait.
      failure = (e as Error).message.slice(0, 300);
      await new Promise((resolve) => setTimeout(resolve, 30_000 * (attempt + 1)));
      continue;
    }
    const byLabel = parseVerdicts(reply, labels);
    if (byLabel) {
      return {
        judgeBackend: config.backend,
        judgeModel: config.model,
        verdicts: Object.fromEntries(statements.map((statement, i) => [statement.id, byLabel[labels[i]]])),
        scrubbed: hits,
      };
    }
    failure = reply.slice(0, 300);
  }
  throw new Error(`The judge did not return a verdict for every statement: ${failure}`);
}
