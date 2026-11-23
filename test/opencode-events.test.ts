import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import type { Event } from "@opencode-ai/sdk/v2/client";
import { createTurnReducer, type TurnAction } from "../server/agents/opencode-events.ts";

// The reading of OpenCode's event stream, tested by replaying events: no server and no model.
// The events here have the fields the reducer looks at, in the shape OpenCode 1.x sends them.

const SESSION = "ses_this";
const CWD = path.resolve("/work/repo");

const event = (type: string, properties: Record<string, unknown>) => ({ type, properties }) as unknown as Event;
const message = (id: string, role = "assistant", sessionID = SESSION) =>
  event("message.updated", { sessionID, info: { id, role, providerID: "provider", modelID: "model" } });
const part = (fields: Record<string, unknown>, sessionID = SESSION) => event("message.part.updated", { sessionID, part: { messageID: "msg_a", ...fields } });
const tool = (id: string, name: string, status: string, input: Record<string, unknown> = {}) =>
  part({ id, type: "tool", tool: name, state: { status, input } });
const text = (id: string, content: string, done = false) => part({ id, type: "text", text: content, ...(done ? { time: { start: 1, end: 2 } } : { time: { start: 1 } }) });
const delta = (partID: string, piece: string, field = "text") => event("message.part.delta", { sessionID: SESSION, messageID: "msg_a", partID, field, delta: piece });
const stepFinish = (reason: string) => part({ id: `step_${Math.random()}`, type: "step-finish", reason });
const status = (type: string, sessionID = SESSION) => event("session.status", { sessionID, status: { type } });

/** Replays events and shows what each one called for, in a line per action. */
function replay(events: Event[], options: { streamText?: boolean; maxTurns?: number } = { streamText: true }) {
  const reducer = createTurnReducer({ session: SESSION, cwd: CWD, ...options });
  const show = (action: TurnAction): string => {
    if (action.do === "answer") return `answer ${action.question.id}`;
    if (action.do === "fail") return `fail ${action.reason}`;
    if (action.do !== "emit") return action.do;
    const e = action.event;
    if (e.type === "tool") return `tool ${e.tool} ${e.path ? path.relative(CWD, e.path).split(path.sep).join("/") || "." : "-"} ${e.pattern ?? "-"}`;
    if (e.type === "text" || e.type === "text-delta") return `${e.type} ${JSON.stringify(e.text)}`;
    if (e.type === "init") return `init ${e.sessionId} ${e.model}${e.effort ? ` at ${e.effort}` : ""}`;
    return e.type;
  };
  const lines = events.map((one) => {
    const actions = reducer.handle(one);
    return actions === null ? "not this session" : actions.map(show).join(" | ");
  });
  return { lines, steps: reducer.steps };
}

test("a turn is announced with the variant OpenCode writes the message with", () => {
  const withVariant = event("message.updated", { sessionID: SESSION, info: { id: "msg_a", role: "assistant", providerID: "provider", modelID: "model", variant: "high" } });
  assert.deepEqual(replay([withVariant]).lines, ["init ses_this provider/model at high"]);
  assert.deepEqual(replay([message("msg_a")]).lines, ["init ses_this provider/model"], "a message without a variant runs at the model's own default");
});

test("a turn is announced once, each tool call is reported once, and streamed text arrives in its pieces", () => {
  const { lines, steps } = replay([
    status("busy"),
    message("msg_u", "user"),
    part({ id: "prt_u", messageID: "msg_u", type: "text", text: "the question", time: { start: 1, end: 2 } }),
    message("msg_a"),
    message("msg_a"),
    tool("prt_1", "read", "pending"),
    tool("prt_1", "read", "running", { filePath: "src/app.js" }),
    tool("prt_1", "read", "completed", { filePath: "src/app.js" }),
    tool("prt_2", "grep", "running", { pattern: "TODO", path: CWD }),
    tool("prt_3", "apply_patch", "running", { filePath: path.join(CWD, "notes.md") }),
    tool("prt_4", "bash", "running", { command: "ls" }),
    stepFinish("tool-calls"),
    text("prt_5", ""),
    delta("prt_5", "Hel"),
    delta("prt_5", "lo"),
    delta("prt_5", "ignored", "reasoning"),
    text("prt_5", "Hello", true),
    text("prt_5", "Hello", true),
    delta("prt_5", " late"),
    stepFinish("stop"),
    status("idle"),
  ]);
  assert.deepEqual(lines, [
    "",
    "", // the user's own message is not the agent
    "", // and neither is its text
    "init ses_this provider/model",
    "", // a message is updated many times
    "", // a call whose input is not known yet
    "tool Read src/app.js -",
    "", // the same call with its output
    "tool Grep . TODO",
    "tool Edit notes.md -",
    "tool bash - -", // an unknown tool keeps its own name, so that a refused call is visible
    "",
    "text-start",
    'text-delta "Hel"',
    'text-delta "lo"',
    "", // only the text of a part is streamed
    'text "Hello"', // everything was streamed already: nothing is sent twice
    "", // a finished block is finished
    "",
    "",
    "finish",
  ]);
  assert.equal(steps, 2, "every call to the model that ended is a step");
});

test("text that a provider delivers whole, or only partly in pieces, is completed when the block ends", () => {
  assert.deepEqual(replay([message("msg_a"), text("prt_1", "All at once.", true)]).lines.slice(1), ['text-start | text-delta "All at once." | text "All at once."']);
  assert.deepEqual(replay([message("msg_a"), text("prt_1", ""), delta("prt_1", "Half"), text("prt_1", "Half and half.", true)]).lines.slice(1), [
    "text-start",
    'text-delta "Half"',
    'text-delta " and half." | text "Half and half."',
  ]);
  assert.deepEqual(replay([message("msg_a"), text("prt_1", "  \n", true)]).lines.slice(1), ['text-start | text-delta "  \\n"'], "a block of white space is not a text of the agent");
  assert.deepEqual(
    replay([message("msg_a"), text("prt_1", ""), delta("prt_1", "Quiet"), text("prt_1", "Quiet", true)], { streamText: false }).lines.slice(1),
    ["", "", 'text "Quiet"'],
    "a run that does not stream gets whole blocks only",
  );
});

test("events of other sessions and of the server itself are not this turn's", () => {
  const { lines, steps } = replay([
    { type: "server.connected", properties: {} } as unknown as Event,
    { type: "server.heartbeat" } as unknown as Event,
    status("busy"),
    message("msg_x", "assistant", "ses_other"),
    part({ id: "prt_x", messageID: "msg_x", type: "text", text: "from another run", time: { start: 1, end: 2 } }, "ses_other"),
    part({ id: "prt_y", type: "step-finish", reason: "stop" }, "ses_other"),
    status("idle", "ses_other"),
    event("session.error", { sessionID: "ses_other", error: { name: "UnknownError", data: { message: "theirs" } } }),
    event("permission.asked", { id: "per_x", sessionID: "ses_other", permission: "edit", patterns: [], metadata: {} }),
    // A part of a message this turn never saw (an earlier turn of a resumed session) is not progress either.
    part({ id: "prt_old", messageID: "msg_old", type: "text", text: "an old answer", time: { start: 1, end: 2 } }),
    status("idle"),
  ]);
  assert.deepEqual(lines, ["not this session", "not this session", "", ...Array<string>(6).fill("not this session"), "", "finish"]);
  assert.equal(steps, 0, "another session's steps are not counted");
});

test("the session being idle ends the turn only after it was busy with it", () => {
  assert.deepEqual(replay([status("idle"), status("idle"), status("busy"), status("idle")]).lines, ["", "", "", "finish"], "idle before the prompt is the state it was sent in");
  assert.deepEqual(replay([status("retry"), status("idle")]).lines, ["", "finish"], "waiting for the provider is being busy");
});

test("a permission question is handed on to be answered, and an error fails the run unless it is the abort itself", () => {
  const { lines } = replay([
    event("permission.asked", { id: "per_1", sessionID: SESSION, permission: "external_directory", patterns: ["/x/*"], metadata: {} }),
    event("session.error", { sessionID: SESSION, error: { name: "MessageAbortedError", data: { message: "aborted" } } }),
    event("session.error", { sessionID: SESSION, error: { name: "ProviderAuthError", data: { message: "the key is not valid" } } }),
    event("session.error", { sessionID: SESSION, error: { name: "UnknownError" } }),
    event("session.error", { sessionID: SESSION }),
  ]);
  assert.deepEqual(lines, ["answer per_1", "", "fail the key is not valid", "fail UnknownError", "fail unknown error"]);
});

test("the turn limit stops a run that wants to go on, and not one that has just answered", () => {
  const more = () => stepFinish("tool-calls");
  assert.deepEqual(replay([message("msg_a"), more(), more(), more()], { maxTurns: 2 }).lines.slice(1), [
    "",
    "fail The agent ran out of turns before finishing. | abort",
    "fail The agent ran out of turns before finishing. | abort",
  ]);
  const answered = replay([message("msg_a"), more(), stepFinish("stop"), status("busy"), status("idle")], { maxTurns: 2 });
  assert.deepEqual(answered.lines.slice(1), ["", "", "", "finish"], "the last step allowed may be the answer");
  assert.equal(answered.steps, 2);
  assert.deepEqual(replay([message("msg_a"), more(), more(), more()]).lines.slice(1), ["", "", ""], "without a limit nothing stops it");
});
