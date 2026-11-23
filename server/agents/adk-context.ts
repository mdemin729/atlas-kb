import type { BaseContextCompactor, Event } from "@google/adk";

// The context budget of an ADK run. ADK sends the whole conversation to the model with every step,
// and most of a conversation here is file content: what a tool returned, and the pages the model
// wrote. Without a limit the cost of a run grows with the square of its length, and a long run ends
// at the model's context window.
//
// When the conversation passes the budget, the oldest of that content is replaced by one-line
// notes until half of the budget is left: the results of read, glob and grep calls, and the content
// that write calls carried (the file has it). The calls themselves stay, so the model still sees
// what it looked at and what it wrote, and can read either again. Nothing is summarised by a model:
// that would cost a call, and would put text into the conversation that neither the user nor a
// tool produced.

/** The tools whose results are worth removing: file content and listings. write and edit answer in one line. */
const BULKY = new Set(["read", "glob", "grep"]);
/** What the model finds in place of a removed result. */
export const REMOVED = "(This result was removed from the conversation to save space. Call the tool again if you need it.)";
/** What the model finds in place of the content of an old write call. It must never be written to a file. */
export const WRITTEN = "(The content of this call was removed from the conversation to save space. The file has it: read the file if you need it.)";
/** A rough size of a token, for text the provider has not counted yet. Code is a little denser. */
const CHARS_PER_TOKEN = 4;
/**
 * The part of the budget that is left after a trim. Trimming changes the start of the conversation,
 * which a provider that caches request prefixes must then read again in full, so it should be rare:
 * a trim makes room for as much again as it leaves.
 */
const KEEP = 0.5;
/**
 * The least a trim must free, as a part of the budget. When what cannot be removed is over the
 * budget by itself, no trim brings the conversation under it; without this floor every step would
 * then remove the one result the model has just seen.
 */
const WORTH_TRIMMING = 0.1;
/** Content shorter than this is left alone: the note would save next to nothing. */
const WORTH_CHARS = 1000;

type Part = NonNullable<NonNullable<Event["content"]>["parts"]>[number];

interface Removable {
  /** How many characters the conversation loses. */
  chars: number;
  remove(): void;
}

const partChars = (part: Part) =>
  (part.text?.length ?? 0) +
  (part.functionCall ? JSON.stringify(part.functionCall).length : 0) +
  (part.functionResponse ? JSON.stringify(part.functionResponse).length : 0);

const eventChars = (event: Event) => (event.content?.parts ?? []).reduce((sum, part) => sum + partChars(part), 0);

/** What can be taken out of a part, if anything: the result of a search or a read, or the content of a write. */
function removable(part: Part): Removable | null {
  const response = part.functionResponse;
  if (response && BULKY.has(response.name ?? "")) {
    const result = (response.response as { result?: unknown } | undefined)?.result;
    if (typeof result !== "string" || result.length < WORTH_CHARS) return null;
    return { chars: result.length - REMOVED.length, remove: () => void (part.functionResponse = { ...response, response: { result: REMOVED } }) };
  }
  const call = part.functionCall;
  if (call?.name === "write") {
    const content = call.args?.content;
    if (typeof content !== "string" || content.length < WORTH_CHARS) return null;
    return { chars: content.length - WRITTEN.length, remove: () => void (part.functionCall = { ...call, args: { ...call.args, content: WRITTEN } }) };
  }
  return null;
}

/**
 * The size of the next request in tokens: what the provider counted for the last request plus an
 * estimate of what was added since, or an estimate of everything when that is more. The second
 * covers a session that is resumed: its stored history may be longer than the last request was.
 */
function requestTokens(events: Event[], sizes: number[], overheadChars: number): number {
  const estimated = (overheadChars + sizes.reduce((sum, size) => sum + size, 0)) / CHARS_PER_TOKEN;
  for (let i = events.length - 1; i >= 0; i--) {
    const counted = events[i].usageMetadata?.promptTokenCount;
    if (counted === undefined) continue;
    const since = sizes.slice(i).reduce((sum, size) => sum + size, 0);
    return Math.max(estimated, counted + since / CHARS_PER_TOKEN);
  }
  return estimated;
}

/**
 * How many of the leading events the model has certainly been sent, judged from the events alone:
 * everything before the question that its last response belongs to. Whatever came after that
 * question may not have been sent yet — a response can be followed by results it never saw when
 * the run ended there, and a streamed call spreads over several events with results in between.
 */
export function sentBefore(events: Event[]): number {
  let response = -1;
  for (let i = events.length - 1; i >= 0 && response < 0; i--) if (events[i].content?.role === "model") response = i;
  for (let i = response - 1; i >= 0; i--) if (events[i].author === "user") return i;
  return 0;
}

/**
 * What to remove so that the next request fits the budget, oldest first; nothing when it fits, or
 * when too little would be gained. Only the first `sent` events are candidates: the ones the model
 * has been sent already.
 */
export function trimPlan(events: Event[], limitTokens: number, sent: number, overheadChars = 0): Removable[] {
  const sizes = events.map(eventChars);
  const before = requestTokens(events, sizes, overheadChars);
  if (before <= limitTokens) return [];
  const chars = overheadChars + sizes.reduce((sum, size) => sum + size, 0);
  const perChar = chars > 0 ? before / chars : 1 / CHARS_PER_TOKEN;

  const target = limitTokens * KEEP;
  const plan: Removable[] = [];
  let tokens = before;
  for (let i = 0; i < Math.min(sent, events.length) && tokens > target; i++) {
    for (const part of events[i].content?.parts ?? []) {
      const found = removable(part);
      if (!found) continue;
      plan.push(found);
      tokens -= found.chars * perChar;
      if (tokens <= target) break;
    }
  }
  return before - tokens >= limitTokens * WORTH_TRIMMING ? plan : [];
}

/**
 * A compactor for `LlmAgent.contextCompactors` that keeps a conversation within `limitTokens`.
 * `overheadChars` is the size of what every request carries besides the conversation (the
 * instructions), and `onTrim` is told how many tool calls lost their content in a trim.
 *
 * Events are changed in place and none is added or replaced: ADK treats an event it has not seen
 * in the session before as a new one and appends it again.
 *
 * A result is never removed before the model has been sent it. ADK asks a compactor once before
 * every call to the model, so the events that were there at the previous question are the ones the
 * previous call carried; the object returned here remembers that, and belongs to one run.
 */
export function contextBudget(options: { limitTokens: number; overheadChars?: number; onTrim?: (removed: number) => void }): BaseContextCompactor {
  /** How many events the previous call to the model carried; before the first call of a run it is judged from the session. */
  let carried: number | null = null;
  let sent = 0;
  const plan = (events: Event[]) => trimPlan(events, options.limitTokens, sent, options.overheadChars);
  return {
    shouldCompact(context) {
      const events = context.session.events;
      sent = carried ?? sentBefore(events);
      carried = events.length; // the call that follows carries everything that is there now
      return plan(events).length > 0;
    },
    compact(context) {
      const found = plan(context.session.events);
      for (const item of found) item.remove();
      if (found.length > 0) options.onTrim?.(found.length);
    },
  };
}
