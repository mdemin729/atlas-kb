import type { Kb } from "@shared/types";

// Finding a knowledge base by name, shared by the sidebar and the pickers.

/** "owner/name" of a repository knowledge base, which tells apart repositories with the same name. */
export const repoPath = (kb: Kb) => (kb.repoUrl ?? "").replace(/^[a-z]+:\/\/[^/]+\//i, "").replace(/\.git$/, "");

export const searchTokens = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Knowledge bases whose title, id or repository path contains every token. A title that starts
 * with what was typed comes first, then titles that contain it, then the other matches; within
 * a rank the given order is kept.
 */
export function searchKbs(kbs: Kb[], tokens: string[]): Kb[] {
  if (tokens.length === 0) return kbs;
  const phrase = tokens.join(" ");
  return kbs
    .map((kb, position) => {
      const title = kb.title.toLowerCase();
      return {
        kb,
        position,
        text: `${title} ${kb.id} ${repoPath(kb)}`.toLowerCase(),
        rank: title.startsWith(phrase) ? 0 : title.includes(phrase) ? 1 : 2,
      };
    })
    .filter((entry) => tokens.every((token) => entry.text.includes(token)))
    .sort((a, b) => a.rank - b.rank || a.position - b.position)
    .map((entry) => entry.kb);
}
