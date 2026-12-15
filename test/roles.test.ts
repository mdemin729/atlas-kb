import assert from "node:assert/strict";
import { test } from "node:test";
import type { Role, SystemInfo, UserRole } from "../shared/types.ts";
import { SESSION_COOKIE, startSession } from "../server/auth.ts";
import { DATA_DIR, INSTANCE_ID } from "../server/config.ts";
import { chats, kbs, users } from "../server/db.ts";
import { app } from "../server/index.ts";

// What each role may ask of the API. Every route is in the table below with the lowest role it is
// open to, and a route that is added without a line here fails the first test: nothing is served
// before someone decided for whom.

/** A session of a new account, as the cookie a browser sends. No password is hashed for it. */
function account(username: string, role: UserRole, mustChangePassword = false): string {
  const user = users.create({ username, role, passwordHash: "never compared", mustChangePassword });
  return `${SESSION_COOKIE}=${startSession(user.id)}`;
}

const cookies: Record<Role, string | undefined> = {
  guest: undefined,
  member: account("member", "member"),
  editor: account("editor", "editor"),
  admin: account("admin", "admin"),
};
const RANK: Role[] = ["guest", "member", "editor", "admin"];

const send = (method: string, url: string, cookie?: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(url, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/**
 * [method and path, lowest role, what to send]. Allowed requests are sent so that they start nothing:
 * an id nobody has, or a body the route refuses. "never" marks the ones that would reach a model, a
 * provider or a program on this machine whatever they are sent, and the one that would end the
 * session the next request needs; they are only tried as refused.
 */
const ROUTES: [string, Role | "anyone", (object | "never")?][] = [
  ["GET /api/health", "anyone"],
  ["GET /api/auth/me", "anyone"],
  ["POST /api/auth/setup", "anyone"],
  ["POST /api/auth/login", "anyone"],
  ["POST /api/auth/logout", "anyone", "never"],
  ["POST /api/auth/password", "member"],
  ["GET /api/users", "admin"],
  ["POST /api/users", "admin"],
  ["PATCH /api/users/:id", "admin"],
  ["POST /api/users/:id/reset-password", "admin"],
  ["GET /api/system", "editor"],
  ["POST /api/system/agent-check", "admin", { purpose: "none" }],
  ["GET /api/models", "editor", "never"],
  ["GET /api/ask/models", "guest", "never"],
  ["GET /api/settings", "editor"],
  ["PUT /api/settings", "admin"],
  ["GET /api/connections", "editor"],
  ["POST /api/connections", "admin"],
  ["POST /api/connections/import-gh", "admin", "never"],
  ["DELETE /api/connections/:id", "admin"],
  ["GET /api/connections/:id/repos", "editor"],
  ["GET /api/kbs", "guest"],
  ["POST /api/kbs/repos", "editor"],
  ["POST /api/kbs/systems", "editor"],
  ["GET /api/kbs/:id", "guest"],
  ["GET /api/kbs/:id/page", "guest"],
  ["POST /api/kbs/:id/refresh", "editor"],
  ["PATCH /api/kbs/:id", "editor"],
  ["DELETE /api/kbs/:id", "editor"],
  ["GET /api/jobs", "editor"],
  ["GET /api/jobs/:id", "editor"],
  ["POST /api/jobs/:id/cancel", "editor"],
  ["GET /api/jobs/:id/events", "editor"],
  ["GET /api/chats", "guest"],
  ["POST /api/activity", "guest"],
  ["POST /api/chats", "guest"],
  ["GET /api/chats/:id", "guest"],
  ["PATCH /api/chats/:id", "guest"],
  ["DELETE /api/chats/:id", "guest"],
  ["POST /api/chats/:id/messages", "guest"],
  ["POST /api/chats/:id/stop", "guest"],
];

test("every route of the API has a line that says whom it is for", () => {
  const served = new Set(app.routes.filter((route) => route.path.startsWith("/api/") && route.method !== "ALL").map((route) => `${route.method} ${route.path}`));
  assert.deepEqual([...served].sort(), ROUTES.map(([route]) => route).sort());
});

test("a route answers the roles it is for, asks a guest to sign in and tells a lower role that it may not", async () => {
  for (const [route, needs, sends] of ROUTES) {
    const [method, path] = route.split(" ");
    const url = path.replace(":id", "nobody-has-this-id");
    const body = method === "GET" ? undefined : sends && sends !== "never" ? sends : {};
    for (const role of RANK) {
      const allowed = needs === "anyone" || RANK.indexOf(role) >= RANK.indexOf(needs);
      if (allowed && sends === "never") continue;
      const status = (await send(method, url, cookies[role], body)).status;
      if (allowed) assert.ok(status !== 401 && status !== 403, `${route} as ${role}: ${status}`);
      else assert.equal(status, role === "guest" ? 401 : 403, `${route} as ${role}`);
    }
  }
  // The requests above were made to start nothing.
  assert.equal(kbs.list().length, 0);
});

test("an account with a temporary password reads nothing before the password is its own", async () => {
  const fresh = account("fresh", "admin", true);
  for (const url of ["/api/kbs", "/api/chats", "/api/users", "/api/settings"]) assert.equal((await send("GET", url, fresh)).status, 403, url);
  assert.equal((await send("GET", "/api/auth/me", fresh)).status, 200);
});

test("where the data is on the server is told to its administrator only", async () => {
  const seen = async (role: Role) => ((await (await send("GET", "/api/system", cookies[role])).json()) as SystemInfo).dataDir;
  assert.equal(await seen("admin"), DATA_DIR);
  assert.equal(await seen("editor"), "");
  // What a backup asks before it restores names the installation and no path.
  assert.deepEqual(await (await send("GET", "/api/health")).json(), { ok: true, instance: INSTANCE_ID });
  assert.equal(DATA_DIR.includes(INSTANCE_ID), false);
});

test("choosing the model or the effort of a chat is not for a guest or a member", async () => {
  for (const role of ["guest", "member"] as const) {
    assert.equal((await send("POST", "/api/chats", cookies[role], { model: "a-costly-model" })).status, 403, role);
    assert.equal((await send("POST", "/api/chats", cookies[role], { effort: "max" })).status, 403, role);
    const made = await send("POST", "/api/chats", cookies[role], { model: null, effort: "" });
    assert.equal(made.status, 201, "following Settings is no choice");
    const { id } = (await made.json()) as { id: string };
    // A guest's chat is found by the cookie its browser was given with it.
    const owner = cookies[role] ?? made.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await send("PATCH", `/api/chats/${id}`, owner, { effort: "max" })).status, 403, role);
    assert.equal((await send("PATCH", `/api/chats/${id}`, owner, { title: "Renamed" })).status, 200, role);
    assert.deepEqual([chats.get(id)!.title, chats.get(id)!.effort], ["Renamed", null]);
  }
  // An editor picks from the models Settings list, and there are none; the effort is the administrator's.
  assert.equal((await send("POST", "/api/chats", cookies.editor, { model: "a-costly-model" })).status, 403);
  assert.equal((await send("POST", "/api/chats", cookies.editor, { effort: "max" })).status, 403);
  assert.equal((await send("POST", "/api/chats", cookies.admin, { model: "a-costly-model", effort: "max" })).status, 201);
});

test("a reader gets a knowledge base without what it is made with", async () => {
  kbs.create({ id: "billing", kind: "repo", title: "billing", repoUrl: "https://git.test/acme/billing", context: "The billing backend.", focus: "Refunds.", connectionId: "a-connection" });
  kbs.update("billing", { lastError: "fatal: unable to access 'https://git.internal/acme/billing': Could not resolve host" });
  type Seen = { connectionId: string | null; context: string | null; focus: string | null; lastError: string | null; repoUrl: string };
  const seen = async (role: Role, url: string) => {
    const body = (await (await send("GET", url, cookies[role])).json()) as Seen | Seen[];
    const kb = Array.isArray(body) ? body[0] : body;
    return [kb.connectionId, kb.context, kb.focus, kb.lastError, kb.repoUrl];
  };
  for (const url of ["/api/kbs", "/api/kbs/billing"]) {
    for (const role of ["guest", "member"] as const) {
      assert.deepEqual(await seen(role, url), [null, null, null, "The last job failed.", "https://git.test/acme/billing"], `${url} as ${role}`);
    }
    assert.deepEqual((await seen("editor", url)).slice(0, 3), ["a-connection", "The billing backend.", "Refunds."], url);
    assert.match((await seen("editor", url))[3]!, /git\.internal/);
  }
  kbs.remove("billing");
});

test("a page is read through its knowledge base, and one that does not exist has no pages", async () => {
  assert.equal((await send("GET", "/api/kbs/..%2F..%2Fstaging/page?path=index.md")).status, 404);
  assert.equal((await send("GET", "/api/kbs/nothing/page")).status, 404);
});

test("a request that changes something is JSON, and one a browser marks as from another site is refused", async () => {
  const form = (type: string) =>
    app.request("/api/auth/logout", { method: "POST", headers: { "Content-Type": type, cookie: cookies.member! }, body: "{}" });
  assert.equal((await form("text/plain")).status, 415);
  assert.equal((await form("application/x-www-form-urlencoded")).status, 415);
  assert.equal((await send("GET", "/api/auth/me", cookies.member)).status, 200, "and it changed nothing: still signed in");
  assert.equal((await form("application/json; charset=utf-8")).status, 200);

  assert.equal((await send("GET", "/api/kbs", undefined, undefined, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await send("GET", "/api/kbs", undefined, undefined, { "sec-fetch-site": "same-origin" })).status, 200);
});
