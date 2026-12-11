import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { AgentResult, AgentRun } from "../server/agent.ts";
import { claudeBackend } from "../server/agents/claude.ts";
import { GUEST_COOKIE, SESSION_COOKIE, startSession } from "../server/auth.ts";
import { chats, db, getSettings, saveSettings, users } from "../server/db.ts";
import { app, guestChatLimit, guestQuestionLimit, signInLimit } from "../server/index.ts";
import { mcpRefusal } from "../server/mcp.ts";
import type { Chat, UserRole } from "../shared/types.ts";

// Whose a chat is, what someone who is not signed in may do, and how much of it. The agent is a
// script in place of the backend's `run`, so a question that is let through costs nothing.

let answered = 0;
const runs: AgentRun[] = [];
mock.method(claudeBackend, "run", async (run: AgentRun): Promise<AgentResult> => {
  answered++;
  runs.push(run);
  run.onEvent({ type: "init", sessionId: "a-session", model: "the-default", effort: null });
  return { sessionId: "a-session", text: "An answer.", effort: null, costUsd: 0, tokens: null, numTurns: 1, durationMs: 1 };
});

const send = (method: string, url: string, cookie?: string, body?: unknown) =>
  app.request(url, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

function account(username: string, role: UserRole): string {
  const user = users.create({ username, role, passwordHash: "never compared", mustChangePassword: false });
  return `${SESSION_COOKIE}=${startSession(user.id)}`;
}

const listed = async (cookie?: string) => ((await (await send("GET", "/api/chats", cookie)).json()) as Chat[]).map((chat) => chat.id);
const newChat = async (cookie?: string) => {
  const response = await send("POST", "/api/chats", cookie, {});
  assert.equal(response.status, 201);
  return { id: ((await response.json()) as Chat).id, response };
};
/** Asks a question and waits for the stream to end, as the page does. */
const ask = async (chatId: string, cookie: string | undefined, text = "How do the services talk?") => {
  const response = await send("POST", `/api/chats/${chatId}/messages`, cookie, { text });
  await response.text();
  return response;
};

// Before any account exists: the single user of the installation asks something.
const early = (await newChat()).id;
assert.deepEqual(await listed(), [early]);
const admin = account("admin", "admin");
const member = account("member", "member");

test("what was asked before there were accounts belongs to the first account", async () => {
  assert.deepEqual(await listed(admin), [early]);
  assert.deepEqual(await listed(member), []);
  assert.deepEqual(await listed(), [], "and is no guest's");
});

test("a chat is its owner's alone: to everyone else, an administrator included, it does not exist", async () => {
  const mine = (await newChat(member)).id;
  assert.deepEqual(await listed(member), [mine]);
  assert.deepEqual(await listed(admin), [early]);

  for (const other of [admin, undefined]) {
    assert.equal((await send("GET", `/api/chats/${mine}`, other)).status, 404);
    assert.equal((await send("PATCH", `/api/chats/${mine}`, other, { title: "Taken" })).status, 404);
    assert.equal((await send("POST", `/api/chats/${mine}/messages`, other, { text: "And then?" })).status, 404);
    assert.equal((await send("POST", `/api/chats/${mine}/stop`, other)).status, 404);
    assert.equal((await send("DELETE", `/api/chats/${mine}`, other)).status, 404);
  }
  assert.equal(answered, 0);
  assert.equal(chats.get(mine)?.title, "New chat");
  assert.equal((await send("GET", `/api/chats/${mine}`, member)).status, 200);
  assert.equal((await ask(mine, member)).status, 200);
  assert.equal(answered, 1);
});

test("a guest's chats belong to their browser, which carries a cookie the database has only the hash of", async () => {
  const { id, response } = await newChat();
  const header = response.headers.get("set-cookie")!;
  assert.match(header, new RegExp(`^${GUEST_COOKIE}=`));
  assert.match(header, /HttpOnly/);
  const cookie = header.split(";")[0];

  assert.deepEqual(await listed(cookie), [id]);
  const second = await newChat(cookie);
  // The same cookie again, for another week: it lasts as long as the chats, counted from the last use.
  assert.equal(second.response.headers.get("set-cookie")!.split(";")[0], cookie);
  assert.match(second.response.headers.get("set-cookie")!, /Max-Age=604800/);
  assert.equal((await ask(id, cookie)).headers.get("set-cookie")!.split(";")[0], cookie, "and a question renews it too");
  assert.deepEqual((await listed(cookie)).sort(), [id, second.id].sort());

  const another = (await newChat()).response.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await send("GET", `/api/chats/${id}`, another)).status, 404, "another guest");
  assert.equal((await send("GET", `/api/chats/${id}`)).status, 404, "a browser without a cookie");
  assert.equal((await send("GET", `/api/chats/${id}`, member)).status, 404);
  assert.equal((await send("GET", `/api/chats/${id}`, `${GUEST_COOKIE}=`)).status, 404);

  const stored = chats.owner(id)!;
  assert.equal(stored.ownerId, null);
  assert.notEqual(stored.guestId, cookie.slice(GUEST_COOKIE.length + 1));
});

test("a guest's chat is removed a week after its last question; an account's chat is kept", async () => {
  const { id, response } = await newChat();
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const kept = (await newChat(member)).id;
  const longAgo = new Date(Date.now() - 8 * 24 * 3600_000).toISOString();
  db.prepare("UPDATE chats SET updated_at = ? WHERE id IN (?, ?)").run(longAgo, id, kept);

  assert.equal((await listed(cookie)).includes(id), false);
  assert.equal(chats.get(id), null);
  assert.ok(chats.get(kept));
});

test("what a guest may do is the administrator's choice: nothing, read, or read and ask", async () => {
  const statuses = async () => [(await send("GET", "/api/kbs")).status, (await send("GET", "/api/chats")).status];
  assert.equal(getSettings().guestAccess, "ask", "until it is chosen, on a server that listens on this machine only");
  assert.deepEqual(await statuses(), [200, 200]);

  assert.equal((await send("PUT", "/api/settings", member, { guestAccess: "off" })).status, 403);
  assert.equal((await send("PUT", "/api/settings", admin, { guestAccess: "everything" })).status, 400);
  assert.equal((await send("PUT", "/api/settings", admin, { guestAccess: "read" })).status, 200);
  assert.deepEqual(await statuses(), [200, 401]);
  assert.equal((await send("PUT", "/api/settings", admin, { guestAccess: "off" })).status, 200);
  assert.deepEqual(await statuses(), [401, 401]);
  assert.equal((await send("GET", "/api/chats", member)).status, 200, "an account is no guest");

  // A value that is none of the three (a restored backup may hold anything) allows nothing.
  saveSettings({ guestAccess: "all" as never });
  assert.deepEqual(await statuses(), [401, 401]);
  saveSettings({ guestAccess: "ask" });
});

test("another agent without a token is a guest: where guests may not read, the MCP endpoint is closed to it", () => {
  const request = () => new Request("http://127.0.0.1:4417/mcp", { method: "POST", headers: { host: "127.0.0.1:4417" } });
  const withToken = () => new Request("http://127.0.0.1:4417/mcp", { method: "POST", headers: { host: "127.0.0.1:4417", authorization: "Bearer the-token-of-the-installation" } });
  assert.equal(mcpRefusal(request(), { host: "127.0.0.1" }), null);
  saveSettings({ guestAccess: "off" });
  assert.equal(mcpRefusal(request(), { host: "127.0.0.1" })?.status, 403);
  assert.equal(mcpRefusal(withToken(), { host: "127.0.0.1", token: "the-token-of-the-installation" }), null, "the token still opens it");
  saveSettings({ guestAccess: "read" });
  assert.equal(mcpRefusal(request(), { host: "127.0.0.1" }), null);
  saveSettings({ guestAccess: "ask" });
});

test("a guest asks short questions and a limited number of them from one address; an account is not counted", async () => {
  guestQuestionLimit.clear();
  const { id, response } = await newChat();
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const before = answered;

  assert.equal((await ask(id, cookie, "x".repeat(2001))).status, 400);
  assert.equal((await send("POST", `/api/chats/${id}/messages`, cookie, { text: "" })).status, 400);
  for (let n = 1; n <= 20; n++) assert.equal((await ask(id, cookie)).status, 200, `question ${n}`);
  assert.equal(answered, before + 20, "the refused ones were not counted");

  const refused = await ask(id, cookie);
  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get("retry-after")) > 0);
  // Another browser at the same address is the same caller: a new cookie is no new allowance.
  const other = await newChat();
  assert.equal((await ask(other.id, other.response.headers.get("set-cookie")!.split(";")[0])).status, 429);
  assert.equal(answered, before + 20);

  const mine = (await newChat(member)).id;
  assert.equal((await ask(mine, member, "x".repeat(2001))).status, 200);
  assert.equal(answered, before + 21);
  guestQuestionLimit.clear();
});

test("a guest's address starts no more chats in an hour than it may ask questions", async () => {
  guestChatLimit.clear();
  for (let n = 1; n <= 20; n++) await newChat();
  const refused = await send("POST", "/api/chats", undefined, {});
  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get("retry-after")) > 0);
  assert.equal((await send("POST", "/api/chats", member, {})).status, 201, "an account is not counted");
  guestChatLimit.clear();
});

test("a model chosen in a chat counts only while the chat's owner may choose one", async () => {
  guestQuestionLimit.clear();
  saveSettings({ askModel: "model-of-ask", askEffort: "low" });
  const editor = users.create({ username: "editor", role: "editor", passwordHash: "never compared", mustChangePassword: false });
  const session = () => `${SESSION_COOKIE}=${startSession(editor.id)}`;
  saveSettings({ askModels: ["a-listed-model"] });
  const made = await send("POST", "/api/chats", session(), { model: "a-listed-model" });
  const { id } = (await made.json()) as Chat;
  await ask(id, session());
  assert.deepEqual([runs.at(-1)!.model, runs.at(-1)!.effort], ["a-listed-model", ["low"]]);

  // The editor becomes a member: the chat is still theirs and still says what was chosen in it.
  users.update(editor.id, { role: "member" });
  await ask(id, session());
  assert.deepEqual([runs.at(-1)!.model, runs.at(-1)!.effort], ["model-of-ask", ["low"]], "answered with what Settings have for Ask");
  assert.equal(chats.get(id)!.model, "a-listed-model", "the choice is kept for when they may make it again");
  saveSettings({ askModel: "", askEffort: "", askModels: [] });
  users.update(editor.id, { role: "editor" });
});

test("a chat is answered by a model of the list in Settings, for those the administrator lets pick", async () => {
  guestQuestionLimit.clear();
  guestChatLimit.clear();
  saveSettings({ askModel: "model-of-ask", askEffort: "low", askModels: ["a-cheap-model"], askModelChoice: "editors" });
  const editor = account("picker", "editor");
  const pick = (cookie: string | undefined, model: string) => send("POST", "/api/chats", cookie, { model });
  const used = async (id: string, cookie: string | undefined) => {
    await ask(id, cookie);
    return [runs.at(-1)!.model, runs.at(-1)!.effort];
  };

  // Outside the list there is nothing for an editor, and the effort is never theirs.
  assert.equal((await pick(editor, "a-costly-model")).status, 403);
  assert.equal((await send("POST", "/api/chats", editor, { model: "a-cheap-model", effort: "max" })).status, 403);
  const { id } = (await (await pick(editor, "a-cheap-model")).json()) as Chat;
  assert.deepEqual(await used(id, editor), ["a-cheap-model", ["low"]]);
  assert.equal((await send("PATCH", `/api/chats/${id}`, editor, { model: "a-costly-model" })).status, 403);

  // The list changes after the choice was made: the next question no longer gets that model.
  saveSettings({ askModels: ["another-model"] });
  assert.deepEqual(await used(id, editor), ["model-of-ask", ["low"]]);
  assert.equal(chats.get(id)!.model, "a-cheap-model");
  saveSettings({ askModels: [] });
  assert.equal((await pick(editor, "a-cheap-model")).status, 403, "an empty list is no choice, not every model");

  // An administrator could make any model the default, so they pick any, and an effort with it.
  const own = (await (await send("POST", "/api/chats", admin, { model: "a-costly-model", effort: "max" })).json()) as Chat;
  assert.deepEqual(await used(own.id, admin), ["a-costly-model", ["max", "low"]]);

  // Who else picks from the list is the administrator's word; one that is not among the three is "editors".
  saveSettings({ askModels: ["a-cheap-model"] });
  const statuses = async () => [(await pick(undefined, "a-cheap-model")).status, (await pick(member, "a-cheap-model")).status, (await pick(editor, "a-cheap-model")).status];
  assert.deepEqual(await statuses(), [403, 403, 201]);
  saveSettings({ askModelChoice: "members" });
  assert.deepEqual(await statuses(), [403, 201, 201]);
  saveSettings({ askModelChoice: "everyone" });
  assert.deepEqual(await statuses(), [201, 201, 201]);
  assert.equal((await pick(undefined, "a-costly-model")).status, 403, "and a guest picks from the list like everyone else");
  saveSettings({ guestAccess: "read" });
  assert.equal((await pick(undefined, "a-cheap-model")).status, 401, "a guest who may not ask picks nothing");
  saveSettings({ guestAccess: "ask", askModelChoice: "all" as never });
  assert.deepEqual(await statuses(), [403, 403, 201]);

  // The list belongs to the backend it was made for.
  saveSettings({ backend: "opencode" });
  assert.deepEqual(getSettings().askModels, []);
  assert.equal((await pick(editor, "a-cheap-model")).status, 403);
  saveSettings({ backend: "claude" });
  assert.deepEqual(getSettings().askModels, ["a-cheap-model"]);
  saveSettings({ askModel: "", askEffort: "", askModels: [], askModelChoice: "editors" });
  guestChatLimit.clear();
});

test("the picker of Ask is told the models of the list, and nothing when its caller has no choice", async () => {
  const listed = mock.method(claudeBackend, "listModels", async () => ({
    backend: "claude" as const,
    defaultModel: "The Default",
    selectionRequired: false,
    customAllowed: true,
    defaultEfforts: [],
    error: null,
    models: [{ value: "cheap", label: "Cheap 1", description: "Fast.", resolved: "cheap-1-0", alias: true, group: null, efforts: ["low", "high"] }],
  }));
  const offered = async (cookie?: string) => (await (await send("GET", "/api/ask/models", cookie)).json()) as { models: unknown[]; defaultModel: string | null };
  saveSettings({ askModels: ["cheap", "typed-by-hand"], askModelChoice: "members" });

  assert.deepEqual(await offered(), { models: [], defaultModel: null });
  assert.equal(listed.mock.callCount(), 0, "the backend is not asked for a caller who has no choice");
  assert.deepEqual(await offered(member), {
    models: [
      { value: "cheap", label: "Cheap 1", description: "Fast.", resolved: "cheap-1-0" },
      { value: "typed-by-hand", label: "typed-by-hand", description: "", resolved: null },
    ],
    defaultModel: "The Default",
  });
  saveSettings({ askModel: "cheap" });
  assert.equal((await offered(member)).defaultModel, "Cheap 1", "what answers when nothing is picked is the model for Ask");
  saveSettings({ askModel: "", askModels: [], askModelChoice: "editors" });
  listed.mock.restore();
});

test("one address may try to sign in twenty times a minute, whatever names it tries", async () => {
  signInLimit.clear();
  const attempt = (n: number) => send("POST", "/api/auth/login", undefined, { username: `name-${n}`, password: "not a password" });
  const first = await Promise.all(Array.from({ length: 20 }, (_, n) => attempt(n)));
  assert.deepEqual([...new Set(first.map((response) => response.status))], [401]);
  const next = await attempt(20);
  assert.equal(next.status, 429);
  assert.ok(Number(next.headers.get("retry-after")) > 0);
  signInLimit.clear();
});
