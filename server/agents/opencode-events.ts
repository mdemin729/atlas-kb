import type { Event } from "@opencode-ai/sdk/v2/client";
import { resolveToolPath } from "./guard.ts";
import type { AgentEvent, ToolName } from "./types.ts";

// What the event stream of an OpenCode server says about one prompt in one session, read without
// doing anything: an event goes in, and what the backend must do about it comes out. The stream
// carries the events of every session of the server, repeats a part each time it changes, and
// delivers text either in pieces or whole, depending on the provider; all of that is settled here,
// so that it can be tested by replaying events, without a server and without a model.
//
// It reports progress only. The record of a turn — its text, cost and token counts — is read
// from the stored messages when the turn is over (see opencode.ts).

export type PermissionQuestion = Extract<Event, { type: "permission.asked" }>["properties"];

/** What the backend must do about an event. */
export type TurnAction =
  /** Pass progress on to the caller of the run. */
  | { do: "emit"; event: AgentEvent }
  /** OpenCode asks whether a tool may touch a path, and waits for the reply. */
  | { do: "answer"; question: PermissionQuestion }
  /** The run has failed; the first reason given is the one to report. */
  | { do: "fail"; reason: string }
  /** Stop the session: it must not go on. */
  | { do: "abort" }
  /** The prompt has been dealt with; nothing more will come. */
  | { do: "finish" };

export interface TurnReducer {
  /** The actions an event calls for, in order; null for an event that is not about this session. */
  handle(event: Event): TurnAction[] | null;
  /** How many calls to the model have ended so far. */
  readonly steps: number;
}

const TOOL_NAMES: Record<string, ToolName> = {
  read: "Read",
  glob: "Glob",
  grep: "Grep",
  write: "Write",
  edit: "Edit",
  apply_patch: "Edit",
};

export const errorText = (error: unknown): string => {
  const e = error as { name?: string; data?: { message?: string }; message?: string } | undefined;
  return e?.data?.message || e?.message || e?.name || "unknown error";
};

export function createTurnReducer(options: { session: string; cwd: string; streamText?: boolean; maxTurns?: number | null }): TurnReducer {
  const assistantMessages = new Set<string>();
  const textParts = new Map<string, number>(); // part id -> characters already streamed
  const finishedText = new Set<string>();
  const reportedTools = new Set<string>();
  let announced = false;
  let sawBusy = false;
  let steps = 0;

  function handle(event: Event): TurnAction[] | null {
    if (!("properties" in event) || (event.properties as { sessionID?: string }).sessionID !== options.session) return null;
    const actions: TurnAction[] = [];
    const emit = (agentEvent: AgentEvent) => void actions.push({ do: "emit", event: agentEvent });

    if (event.type === "permission.asked") {
      actions.push({ do: "answer", question: event.properties });
    } else if (event.type === "message.updated") {
      const info = event.properties.info;
      if (info.role !== "assistant") return actions;
      assistantMessages.add(info.id);
      if (!announced) {
        announced = true;
        // The variant is the one OpenCode says the message is written with, not the one that was asked for.
        emit({ type: "init", sessionId: options.session, model: `${info.providerID}/${info.modelID}`, effort: info.variant || null });
      }
    } else if (event.type === "message.part.updated") {
      const part = event.properties.part;
      // Parts of the user's own message, and of messages from before this prompt, are not progress.
      if (!assistantMessages.has(part.messageID)) return actions;
      if (part.type === "tool") {
        // A call is reported once, as soon as its input is known; later updates carry its output.
        const state = part.state;
        if (state.status === "pending" || reportedTools.has(part.id)) return actions;
        reportedTools.add(part.id);
        const input = state.input as Record<string, unknown>;
        const raw = input.filePath ?? input.path;
        emit({
          type: "tool",
          tool: TOOL_NAMES[part.tool] ?? part.tool,
          path: raw ? resolveToolPath(raw, options.cwd) : null,
          pattern: typeof input.pattern === "string" ? input.pattern : null,
        });
      } else if (part.type === "text") {
        if (!textParts.has(part.id)) {
          textParts.set(part.id, 0);
          if (options.streamText) emit({ type: "text-start" });
        }
        if (part.time?.end && !finishedText.has(part.id)) {
          finishedText.add(part.id);
          // Some providers deliver a block whole; whatever was not streamed is sent now.
          const streamed = textParts.get(part.id) ?? 0;
          if (options.streamText && part.text.length > streamed) emit({ type: "text-delta", text: part.text.slice(streamed) });
          if (part.text.trim()) emit({ type: "text", text: part.text });
        }
      } else if (part.type === "step-finish") {
        steps++;
        // The limit ends a run only when the model wants to go on; a last step that answers is a result.
        if (options.maxTurns && steps >= options.maxTurns && part.reason === "tool-calls") {
          actions.push({ do: "fail", reason: "The agent ran out of turns before finishing." }, { do: "abort" });
        }
      }
    } else if (event.type === "message.part.delta") {
      const { partID, field, delta } = event.properties;
      if (field !== "text" || !textParts.has(partID) || finishedText.has(partID)) return actions;
      textParts.set(partID, (textParts.get(partID) ?? 0) + delta.length);
      if (options.streamText) emit({ type: "text-delta", text: delta });
    } else if (event.type === "session.error") {
      // An abort is how a cancellation and the turn limit end a session, not a failure of its own.
      const error = event.properties.error;
      if (error?.name !== "MessageAbortedError") actions.push({ do: "fail", reason: errorText(error) });
    } else if (event.type === "session.status") {
      // "idle" is only the end of this prompt once the session has been busy with it.
      if (event.properties.status.type !== "idle") sawBusy = true;
      else if (sawBusy) actions.push({ do: "finish" });
    }
    return actions;
  }

  return {
    handle,
    get steps() {
      return steps;
    },
  };
}
