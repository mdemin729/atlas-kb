import type { Judgment, Score, Task } from "./types.ts";

// What an answer is worth. Two parts need no judge: which repositories and which files the answer
// names in its JSON block. The rest comes from a judge's verdict on each statement of the task.

export interface ParsedAnswer {
  /** The answer without its JSON block. */
  prose: string;
  repos: string[];
  files: string[];
  structured: boolean;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** Takes the last fenced JSON block of an answer apart from its prose. */
export function parseAnswer(text: string): ParsedAnswer {
  const blocks = [...text.matchAll(/```(?:json)?\s*\n?(\{[\s\S]*?\})\s*```/g)];
  for (const block of blocks.reverse()) {
    try {
      const parsed = JSON.parse(block[1]) as Record<string, unknown>;
      if (!("repos" in parsed) && !("files" in parsed)) continue;
      const prose = (text.slice(0, block.index) + text.slice(block.index + block[0].length)).trim();
      return { prose, repos: strings(parsed.repos), files: strings(parsed.files), structured: true };
    } catch {
      // Not the block we asked for; an earlier one may be.
    }
  }
  return { prose: text.trim(), repos: [], files: [], structured: false };
}

/** `repos/fastify/lib/x.js:12` and `fastify\lib\x.js` name the same file. */
export const normalizeFile = (file: string) =>
  file
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^repos\//, "")
    .replace(/:\d+(-\d+)?$/, "")
    .toLowerCase();

export function repoF1(expected: string[], given: string[]): number {
  const want = new Set(expected.map((r) => r.trim().toLowerCase()));
  const got = new Set(given.map((r) => r.trim().toLowerCase()));
  if (want.size === 0 && got.size === 0) return 1;
  const hits = [...got].filter((r) => want.has(r)).length;
  if (hits === 0) return 0;
  const precision = hits / got.size;
  const recall = hits / want.size;
  return (2 * precision * recall) / (precision + recall);
}

export function fileRecall(expected: string[][], given: string[]): number {
  if (expected.length === 0) return 1;
  const got = new Set(given.map(normalizeFile));
  return expected.filter((group) => group.some((file) => got.has(normalizeFile(file)))).length / expected.length;
}

const VITAL_WEIGHT = 2;

export function score(task: Task, answer: ParsedAnswer, judgment: Judgment): Score {
  const weight = (fact: Task["facts"][number]) => (fact.vital ? VITAL_WEIGHT : 1);
  const total = task.facts.reduce((sum, fact) => sum + weight(fact), 0);
  const asserted = task.facts.filter((fact) => judgment.verdicts[fact.id] === "asserted");
  const recall = total === 0 ? 0 : asserted.reduce((sum, fact) => sum + weight(fact), 0) / total;
  const falseClaims =
    task.facts.filter((fact) => judgment.verdicts[fact.id] === "contradicted").length +
    task.distractors.filter((d) => judgment.verdicts[d.id] === "asserted").length;
  const statements = task.facts.length + task.distractors.length;
  return {
    recall,
    falseClaims,
    score: Math.max(0, recall - (statements === 0 ? 0 : falseClaims / statements)),
    correct: falseClaims === 0 && task.facts.filter((fact) => fact.vital).every((fact) => judgment.verdicts[fact.id] === "asserted"),
    repoF1: repoF1(task.repos, answer.repos),
    fileRecall: fileRecall(task.files, answer.files),
    structured: answer.structured,
  };
}
