import path from "node:path";
import type { ChatStep, ChatStreamEvent, Kb } from "../shared/types.ts";
import { activeBackendId, runAgent } from "./agent.ts";
import { KB_DIR } from "./config.ts";
import { chats, kbs } from "./db.ts";
import { writeCatalog } from "./kb.ts";
import { chatInstructions } from "./prompts.ts";

// Question answering is the same agent with a different job: read-only access to
// the folder of knowledge bases, no retrieval index. The agent navigates
// CATALOG.md -> <kb>/index.md -> page, exactly as an external agent would.

// An answer keeps being written even if the browser tab goes away; only an explicit stop cancels it.
const activeChats = new Map<string, AbortController>();

export const isChatBusy = (chatId: string) => activeChats.has(chatId);

export function stopAnswer(chatId: string): boolean {
  const controller = activeChats.get(chatId);
  controller?.abort();
  return !!controller;
}

export async function answer(
  chatId: string,
  question: string,
  send: (event: ChatStreamEvent) => void,
): Promise<void> {
  const chat = chats.get(chatId);
  if (!chat) throw new Error("Chat not found");
  if (activeChats.has(chatId)) throw new Error("An answer is already being prepared in this chat");
  const controller = new AbortController();
  const signal = controller.signal;
  activeChats.set(chatId, controller);

  const isFirst = chats.messages(chatId).length === 0;
  const userMessage = chats.addMessage(chatId, { role: "user", content: question });
  if (isFirst) chats.update(chatId, { title: question.replace(/\s+/g, " ").slice(0, 80) });
  send({ type: "start", messageId: userMessage.id });

  const all = kbs.list().filter((kb) => kb.pageCount > 0);
  const scope = chat.scope.map((id) => all.find((kb) => kb.id === id)).filter((kb): kb is Kb => !!kb);
  const steps: ChatStep[] = [];
  let streamed = "";
  let usedModel: string | null = null;
  const started = Date.now();
  const backend = activeBackendId();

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
      model: chat.model,
      resume: chats.session(chatId, backend),
      persistSession: true,
      maxTurns: 60,
      streamText: true,
      signal,
      onEvent(event) {
        if (event.type === "init") {
          usedModel = event.model;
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
    const message = chats.addMessage(chatId, {
      role: "assistant",
      content: (streamed.trim() || result.text).trim(),
      steps,
      costUsd: result.costUsd,
      durationMs: Date.now() - started,
      model: usedModel,
    });
    chats.update(chatId, { sessionId: result.sessionId, backend });
    send({ type: "done", message, chat: chats.get(chatId)! });
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e);
    // Keep whatever was already written: a partial answer is more useful than none.
    const message = chats.addMessage(chatId, {
      role: "assistant",
      content: streamed.trim(),
      steps,
      durationMs: Date.now() - started,
      model: usedModel,
      error: text,
    });
    chats.update(chatId, {});
    send({ type: "done", message, chat: chats.get(chatId)! });
  } finally {
    activeChats.delete(chatId);
  }
}
