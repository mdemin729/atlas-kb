// Effort is how hard a model thinks before it answers. Every harness has its own word for it and
// every model its own set of levels: Claude Code calls it effort, OpenCode a variant of the model,
// Gemini a thinking level. A backend lists the levels of each model (`ModelOption.efforts`) in the
// words its harness uses, and applies a level to a run only when the model takes it.

/** The level names in use, lowest first; a name that is not here sorts after them, in the order it came. */
const ORDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];

export function sortEfforts(levels: Iterable<string>): string[] {
  const rank = (level: string) => {
    const index = ORDER.indexOf(level);
    return index < 0 ? ORDER.length : index;
  };
  return [...new Set(levels)].sort((a, b) => rank(a) - rank(b));
}

/**
 * The level a run applies: the one asked for when the model takes it, and none otherwise. Settings
 * hold one default for every model, and a chat may keep a level from the model it had before, so a
 * level that does not fit is an ordinary case: the model then runs at its own default.
 */
export const applicableEffort = (effort: string | null | undefined, levels: readonly string[]): string | null =>
  effort && levels.includes(effort) ? effort : null;
