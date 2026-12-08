import path from "node:path";
import type { AgentBackendId, ChatStep, ChatStreamEvent, Kb } from "../shared/types.ts";
import { agentSelection, disposeSession, runAgent } from "./agent.ts";
import { KB_DIR } from "./config.ts";
import { chats, kbs } from "./db.ts";
import { writeCatalog } from "./kb.ts";
import { chatInstructions } from "./prompts.ts";

// Question answering is the same agent with a different job: read-only access to
// the folder of knowledge bases, no retrieval index. The agent navigates
// CATALOG.md -> <kb>/index.md -> page, exactly as an external agent would.

// An answer keeps being written even if the browser tab goes away; only an explicit stop cancels it.
const activeChats = new Map<string, { controller: AbortController; backend: AgentBackendId }>();

export const isChatBusy = (chatId: string) => activeChats.has(chatId);

/**
 * The backend that is writing an answer in this chat; null when none is being written. It is the
 * one the chat will belong to when the answer ends, which the chat's row says only then: the first
 * answer after a change of backend runs on the new one while the row still names the old.
 */
export const answeringBackend = (chatId: string): AgentBackendId | null => activeChats.get(chatId)?.backend ?? null;

export function stopAnswer(chatId: string): boolean {
  const active = activeChats.get(chatId);
  active?.controller.abort();
  return !!active;
}

type ChatPatch = Parameters<typeof chats.update>[1];

/** Updates a chat and frees the agent session it stops pointing to (another backend took over, or a new session began). */
export function updateChat(chatId: string, patch: ChatPatch): void {
  const before = chats.sessionRef(chatId);
  chats.update(chatId, patch);
  const after = chats.sessionRef(chatId);
  if (before && (before.backend !== after?.backend || before.sessionId !== after?.sessionId)) disposeSession(before.backend, before.sessionId);
}

/** Deletes a chat together with its agent session; an answer still being written is stopped. */
export function removeChat(chatId: string): void {
  stopAnswer(chatId);
  const session = chats.sessionRef(chatId);
  chats.remove(chatId);
  if (session) disposeSession(session.backend, session.sessionId);
}

export async function answer(
  chatId: string,
  question: string,
  send: (event: ChatStreamEvent) => void,
  /**
   * `ownChoice: false` answers with the model and effort of Settings whatever the chat has stored:
   * the asker may not choose them (any more), and a chat keeps what was chosen in it.
   */
  { ownChoice = true }: { ownChoice?: boolean } = {},
): Promise<void> {
  const chat = chats.get(chatId);
  if (!chat) throw new Error("Chat not found");
  if (activeChats.has(chatId)) throw new Error("An answer is already being prepared in this chat");
  const controller = new AbortController();
  const signal = controller.signal;
  // Read once, together with the chat above: the session, the model and the run all belong to this
  // backend, whatever happens to Settings while the answer is being prepared. The defaults are the
  // ones chosen for Ask; the model and effort that write the knowledge bases play no part here.
  const { backend, model: defaultModel, effort: defaultEffort } = agentSelection("ask");
  activeChats.set(chatId, { controller, backend });

  const isFirst = chats.messages(chatId).length === 0;
  const userMessage = chats.addMessage(chatId, { role: "user", content: question });
  if (isFirst) chats.update(chatId, { title: question.replace(/\s+/g, " ").slice(0, 80) });
  send({ type: "start", messageId: userMessage.id });

  const all = kbs.list().filter((kb) => kb.pageCount > 0);
  const scope = chat.scope.map((id) => all.find((kb) => kb.id === id)).filter((kb): kb is Kb => !!kb);
  const steps: ChatStep[] = [];
  let streamed = "";
  let usedModel: string | null = null;
  let usedEffort: string | null = null;
  const started = Date.now();

  const rel = (p: unknown) => {
    if (typeof p !== "string" || !p) return "";
    const r = path.relative(KB_DIR, path.resolve(KB_DIR, p));
    return r.startsWith("..") ? p : r.split(path.sep).join("/");
  };

  try {
    await writeCatalog();
    const result = await runAgent({
      prompt: question,
      cwd: KB_DIR,
      instructions: chatInstructions({ scope, all }),
      plainSystemPrompt: true,
      // A chat can pick its own model; the session is resumed with it, so it may change between questions.
      // Both belong to the backend that made them: after a switch in Settings the chat starts a new
      // session with the default model, and the new agent does not see the earlier questions.
      backend,
      model: (ownChoice && chat.model) || defaultModel,
      // The same goes for the effort: the chat's own level first, then the one Settings have for Ask. The
      // backend takes the first that the model in use accepts, which is what the picker in Ask shows.
      effort: [ownChoice ? chat.effort : null, defaultEffort].filter((level): level is string => !!level),
      resume: chats.session(chatId, backend),
      persistSession: true,
      maxTurns: 60,
      streamText: true,
      signal,
      onEvent(event) {
        if (event.type === "init") {
          usedModel = event.model;
          usedEffort = event.effort;
        } else if (event.type === "text-start") {
          // Text written before a tool call and the text after it are separate blocks.
          if (streamed && !streamed.endsWith("\n\n")) {
            streamed += "\n\n";
            send({ type: "delta", text: "\n\n" });
          }
        } else if (event.type === "text-delta") {
          streamed += event.text;
          send({ type: "delta", text: event.text });
        } else if (event.type === "tool") {
          const step: ChatStep = {
            tool: event.tool,
            detail:
              event.tool === "Read"
                ? rel(event.path)
                : event.tool === "Grep"
                  ? `${event.pattern ?? ""}${event.path && rel(event.path) ? ` · ${rel(event.path)}` : ""}`
                  : (event.pattern ?? ""),
          };
          steps.push(step);
          send({ type: "step", step });
        }
      },
    });
    if (!chats.get(chatId)) {
      // The chat was deleted while the answer was being written; nobody will resume its session.
      if (result.sessionId) disposeSession(backend, result.sessionId);
      return;
    }
    const message = chats.addMessage(chatId, {
      role: "assistant",
      content: (streamed.trim() || result.text).trim(),
      steps,
      costUsd: result.costUsd,
      tokens: result.tokens,
      durationMs: Date.now() - started,
      model: usedModel,
      // What the run says it was at when it ended; a backend may only know then (the model's own default).
      effort: result.effort ?? usedEffort,
    });
    updateChat(chatId, { sessionId: result.sessionId, backend });
    send({ type: "done", message, chat: chats.get(chatId)! });
  } catch (e) {
    if (!chats.get(chatId)) return; // deleted in the meantime, which also stopped the answer
    const text = e instanceof Error ? e.message : String(e);
    // Keep whatever was already written: a partial answer is more useful than none.
    const message = chats.addMessage(chatId, {
      role: "assistant",
      content: streamed.trim(),
      steps,
      durationMs: Date.now() - started,
      model: usedModel,
      effort: usedEffort,
      error: text,
    });
    chats.update(chatId, {});
    send({ type: "done", message, chat: chats.get(chatId)! });
  } finally {
    activeChats.delete(chatId);
  }
}
