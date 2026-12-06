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

/** What a run asks for: one level, or several in order of preference (a chat's own, then the one Settings have for Ask). */
export type EffortChoice = string | readonly string[] | null | undefined;

/**
 * The level a run applies: the first one asked for that the model takes, and none when there is no
 * such level. Settings hold a level next to a model that may since have changed, and a chat may keep a level from the model
 * it had before, so a level that does not fit is an ordinary case: the next one is tried, and
 * without one the model runs at its own default.
 */
export function applicableEffort(effort: EffortChoice, levels: readonly string[]): string | null {
  const wanted = typeof effort === "string" ? [effort] : (effort ?? []);
  return wanted.find((level) => !!level && levels.includes(level)) ?? null;
}
