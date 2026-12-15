import path from "node:path";
import type { AgentBackendId, ChatStep, ChatStreamEvent, Kb } from "../shared/types.ts";
import { agentSelection, disposeSession, runAgent } from "./agent.ts";
import { KB_DIR, REPO_DIR } from "./config.ts";
import { chats, kbs } from "./db.ts";
import { writeCatalog } from "./kb.ts";
import { isInside } from "./paths.ts";
import { chatInstructions } from "./prompts.ts";
import { expandScope } from "./search.ts";
import { sourcesOf, type Source } from "./source.ts";
import { record } from "./telemetry.ts";

// Question answering is the same agent with a different job: read-only access to
// the folder of knowledge bases, no retrieval index. The agent navigates
// CATALOG.md -> <kb>/index.md -> page, exactly as an external agent would.
//
// For an asker who may read code, the agent also gets the clones of the repositories in scope. The
// pages alone lose the details an answer across repositories needs (bench/results/REPORT.md: a fifth
// of the score); with the code to confirm them in, the pages are the map and the agent decides
// itself when a question needs more than the map.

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
   * `ownModel: false` and `ownEffort: false` answer with the model and the effort of Settings
   * whatever the chat has stored: the asker may not choose that one (any more), and a chat keeps
   * what was chosen in it.
   * `code` lets the agent read the clones of the repositories in scope: the caller decides it from
   * the asker's rights, before the agent starts.
   */
  { ownModel = true, ownEffort = true, code = false }: { ownModel?: boolean; ownEffort?: boolean; code?: boolean } = {},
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
  record.answerStarted();
  // How the answer ended, for the metrics; until it is known, it has failed.
  let outcome: "answered" | "failed" | "stopped" | "dropped" = "failed";

  const earlier = chats.messages(chatId);
  const isFirst = earlier.length === 0;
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

  /** The clones this run may read; none until they are known, and none for an asker who may not read code. */
  let sources: Source[] = [];
  /** Whether the run goes on in the session the chat holds, and whether that one has read code before. */
  let resumed = false;
  let continuesCode = false;
  /**
   * Where a tool call went, as the asker may see it: a path in the library, or `<kb-id>/<path>` in
   * the code, with the clone it is in. Only a clone the run was given is code: a call anywhere else
   * under the folder of the clones was refused, and read nothing.
   */
  const place = (p: unknown): { text: string; source: Source | null } => {
    if (typeof p !== "string" || !p) return { text: "", source: null };
    const full = path.resolve(KB_DIR, p);
    const source = sources.find((candidate) => isInside(candidate.dir, full)) ?? null;
    const r = path.relative(source ? REPO_DIR : KB_DIR, full);
    // A path outside both was refused; where this server keeps its data is not the asker's to see.
    return { text: r.startsWith("..") || path.isAbsolute(r) ? path.basename(full) : r.split(path.sep).join("/"), source };
  };
  const readCode = () => steps.some((step) => step.code);

  try {
    await writeCatalog();
    // The clones of the repositories the chat is about: of every one, or of those its scope names
    // and the systems in it are composed from. Only clones that exist and are what they should be.
    const inScope = scope.length > 0 ? new Set(expandScope(scope.map((kb) => kb.id))) : null;
    sources = code ? await sourcesOf(all.filter((kb) => !inScope || inScope.has(kb.id))) : [];
    // A session that has read code is not continued for an asker who may not read code (any more):
    // what it read is still in it. The chat goes on in a new session, which has only the question,
    // and that one is the chat's from then on.
    const kept = chats.session(chatId, backend);
    const resume = sources.length === 0 && chats.sessionReadCode(chatId) ? null : kept;
    resumed = !!resume;
    continuesCode = resumed && chats.sessionReadCode(chatId);
    const result = await runAgent(
      {
        prompt: question,
        cwd: KB_DIR,
        readDirs: sources.map((source) => source.dir),
        instructions: chatInstructions({
          scope,
          all,
          sources: { root: REPO_DIR, ids: sources.map((source) => source.kb.id), ahead: sources.filter((source) => !source.current).map((source) => source.kb.id) },
        }),
        plainSystemPrompt: true,
        // A chat can pick its own model; the session is resumed with it, so it may change between questions.
        // Both belong to the backend that made them: after a switch in Settings the chat starts a new
        // session with the default model, and the new agent does not see the earlier questions.
        backend,
        model: (ownModel && chat.model) || defaultModel,
        // The same goes for the effort: the chat's own level first, then the one Settings have for Ask. The
        // backend takes the first that the model in use accepts, which is what the picker in Ask shows.
        effort: [ownEffort ? chat.effort : null, defaultEffort].filter((level): level is string => !!level),
        resume,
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
            const at = place(event.path);
            const step: ChatStep = {
              tool: event.tool,
              detail:
                event.tool === "Read"
                  ? at.text
                  : event.tool === "Grep"
                    ? `${event.pattern ?? ""}${at.text ? ` · ${at.text}` : ""}`
                    : `${event.pattern ?? ""}${at.source && at.text ? ` · ${at.text}` : ""}`,
              ...(at.source ? { code: true, kb: at.source.kb.id, commit: at.source.commit } : {}),
            };
            steps.push(step);
            send({ type: "step", step });
          }
        },
      },
      "ask",
    );
    if (!chats.get(chatId)) {
      // The chat was deleted while the answer was being written; nobody will resume its session.
      if (result.sessionId) disposeSession(backend, result.sessionId);
      outcome = "dropped";
      return;
    }
    outcome = "answered";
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
    updateChat(chatId, { sessionId: result.sessionId, backend, sessionReadCode: continuesCode || readCode() });
    send({ type: "done", message, chat: chats.get(chatId)! });
  } catch (e) {
    outcome = !chats.get(chatId) ? "dropped" : signal.aborted ? "stopped" : "failed";
    if (outcome === "dropped") return; // deleted in the meantime, which also stopped the answer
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
    // The chat keeps the session it had. If this answer went on in it, it holds what was read before the failure.
    chats.update(chatId, resumed && readCode() ? { sessionReadCode: true } : {});
    send({ type: "done", message, chat: chats.get(chatId)! });
  } finally {
    activeChats.delete(chatId);
    record.answerEnded(outcome, (Date.now() - started) / 1000);
  }
}
