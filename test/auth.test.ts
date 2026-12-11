import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { Me, User } from "../shared/types.ts";
import { forgetFailures, hashPassword, SESSION_COOKIE, setupRefusal, setupTokenForTests, verifyPassword } from "../server/auth.ts";
import { db, users } from "../server/db.ts";
import { app, signInLimit } from "../server/index.ts";
import { can, principal, type Principal } from "../server/policy.ts";

// Accounts: who the server takes a caller for, how the first administrator is made, and what a
// password, a role and a disabled account do to the sessions that exist. The tests of this file
// follow one another: the installation starts without accounts and gets them on the way.

const send = (method: string, url: string, body?: unknown, cookie?: string) =>
  app.request(url, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** The session cookie a response sets, as a browser would send it back. */
const cookieOf = (response: Response) => {
  const header = response.headers.get("set-cookie") ?? "";
  return header.split(";")[0];
};

const signIn = async (username: string, password: string) => {
  const response = await send("POST", "/api/auth/login", { username, password });
  assert.equal(response.status, 200, `${username} signs in`);
  return cookieOf(response);
};

const me = async (cookie?: string) => (await (await send("GET", "/api/auth/me", undefined, cookie)).json()) as Me;

const ADMIN_PASSWORD = "correct horse battery";

// Every request of a test comes from one address, and this file signs in more often than one address may.
beforeEach(() => signInLimit.clear());

test("a password is stored as a salted hash that names its cost, and a stored hash cannot ask for more", async () => {
  const stored = await hashPassword("a long password");
  assert.match(stored, /^scrypt\$ln=17,r=8,p=1\$[\w-]{22}\$[\w-]{43}$/);
  assert.notEqual(stored, await hashPassword("a long password"), "the salt differs");
  assert.equal(await verifyPassword("a long password", stored), true);
  assert.equal(await verifyPassword("a long passwore", stored), false);

  const [, , salt, key] = stored.split("$");
  assert.equal(await verifyPassword("a long password", `scrypt$ln=30,r=8,p=1$${salt}$${key}`), false, "a cost no hash of this app has");
  assert.equal(await verifyPassword("a long password", "not a hash"), false);
  // Nor for more memory or more rounds than a hash of this app takes.
  for (const cost of ["ln=18,r=8,p=1", "ln=17,r=16,p=1", "ln=17,r=8,p=9"]) {
    assert.equal(await verifyPassword("a long password", `scrypt${cost}${salt}${key}`), false, cost);
  }
});

test("without accounts, a server on this machine works as before and whoever reaches it is its administrator", async () => {
  const first = await me();
  assert.deepEqual([first.user, first.role, first.accounts, first.setup], [null, "admin", false, "open"]);
  assert.equal(first.can.includes("settings.manage"), true);
  assert.equal(first.can.includes("users.manage"), false, "there are no accounts to manage yet");
  assert.equal((await send("GET", "/api/settings")).status, 200);

  const local: Principal = { kind: "local" };
  assert.equal(can(local, "settings.manage"), true);
  // Its first account is the administrator the setup makes, not one made beside it.
  assert.equal((await send("POST", "/api/users", { username: "someone", role: "member" })).status, 403);
  assert.equal(users.count(), 0);
});

test("without accounts, a server on a network address takes nobody for its administrator and asks for the token of its log", () => {
  const request = new Request("http://atlas.internal:4417/api/auth/me");
  assert.deepEqual(principal(request, "0.0.0.0"), { kind: "guest" });

  assert.equal(setupRefusal(undefined, "127.0.0.1"), null);
  assert.match(setupRefusal(undefined, "0.0.0.0")!, /setup token/);
  assert.match(setupRefusal("a guess", "0.0.0.0")!, /setup token/);
  assert.equal(setupRefusal(setupTokenForTests(), "0.0.0.0"), null);
});

test("the setup makes the first administrator once and signs them in", async () => {
  assert.equal((await send("POST", "/api/auth/setup", { username: "root", password: "short" })).status, 400);
  assert.equal((await send("POST", "/api/auth/setup", { username: "Not A Name", password: ADMIN_PASSWORD })).status, 400);
  assert.equal(users.count(), 0);

  const made = await send("POST", "/api/auth/setup", { username: "Root", password: ADMIN_PASSWORD });
  assert.equal(made.status, 200);
  const header = made.headers.get("set-cookie")!;
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Lax/);
  const cookie = cookieOf(made);

  const who = await me(cookie);
  assert.deepEqual([who.user?.username, who.role, who.accounts, who.setup], ["root", "admin", true, null]);
  assert.deepEqual([(await me()).role, (await me()).user], ["guest", null], "without the cookie nobody is signed in any more");
  assert.deepEqual((await me()).can.sort(), ["ask", "kb.read"], "what the page offers a guest is what the server allows one");

  assert.equal((await send("POST", "/api/auth/setup", { username: "second", password: ADMIN_PASSWORD })).status, 403);
  assert.equal(users.count(), 1);

  // The database has the hash of the token, and nothing a reader of it could sign in with.
  const token = cookie.slice(SESSION_COOKIE.length + 1);
  const rows = db.prepare("SELECT token_hash FROM sessions").all() as { token_hash: string }[];
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].token_hash, token);
  assert.equal(JSON.stringify(await (await send("GET", "/api/users", undefined, cookie)).json()).includes("scrypt"), false, "no hash in an answer");
});

test("a wrong password and a name nobody has are one answer, and repeated failures have to wait", async () => {
  const wrong = await send("POST", "/api/auth/login", { username: "root", password: "not the password" });
  const unknown = await send("POST", "/api/auth/login", { username: "nobody", password: "not the password" });
  assert.deepEqual([wrong.status, unknown.status], [401, 401]);
  assert.deepEqual(await wrong.json(), await unknown.json());
  assert.equal(wrong.headers.get("set-cookie"), null);

  for (let attempt = 0; attempt < 4; attempt++) await send("POST", "/api/auth/login", { username: "root", password: "not the password" });
  const slowed = await send("POST", "/api/auth/login", { username: "ROOT", password: ADMIN_PASSWORD });
  assert.equal(slowed.status, 429, "even the right password waits");
  assert.ok(Number(slowed.headers.get("retry-after")) >= 1);
  forgetFailures();
  await signIn("root", ADMIN_PASSWORD);
});

test("a new account has a temporary password and may do nothing but replace it", async () => {
  const admin = await signIn("root", ADMIN_PASSWORD);
  assert.equal((await send("POST", "/api/users", { username: "ed", role: "editor" })).status, 401, "a guest is asked to sign in");
  assert.equal((await send("POST", "/api/users", { username: "ed", role: "owner" }, admin)).status, 400);

  const created = await send("POST", "/api/users", { username: "ed", role: "editor", displayName: "Ed" }, admin);
  assert.equal(created.status, 201);
  const { user, temporaryPassword } = (await created.json()) as { user: User; temporaryPassword: string };
  assert.deepEqual([user.username, user.displayName, user.role, user.mustChangePassword], ["ed", "Ed", "editor", true]);
  assert.equal((await send("POST", "/api/users", { username: "ED", role: "member" }, admin)).status, 409);
  // The same name asked for twice at once: one account, and the other request is told the name is taken.
  const twice = await Promise.all([1, 2].map(() => send("POST", "/api/users", { username: "twin", role: "member" }, admin)));
  assert.deepEqual(twice.map((response) => response.status).sort(), [201, 409]);
  assert.equal(users.list().filter((other) => other.username === "twin").length, 1);

  const ed = await signIn("ed", temporaryPassword);
  const editor: Principal = { kind: "user", user };
  assert.equal(can(editor, "kb.manage"), false, "not before the password is their own");
  assert.equal(can(editor, "account"), true);

  assert.equal((await send("POST", "/api/auth/password", { current: "a wrong guess", password: "a password of my own" }, ed)).status, 400);
  assert.equal((await send("POST", "/api/auth/password", { current: temporaryPassword, password: temporaryPassword }, ed)).status, 400);
  const changed = await send("POST", "/api/auth/password", { current: temporaryPassword, password: "a password of my own" }, ed);
  assert.equal(changed.status, 200);
  assert.equal(((await changed.json()) as Me).user?.mustChangePassword, false);

  const now: Principal = { kind: "user", user: users.get(user.id)! };
  assert.deepEqual([can(now, "kb.manage"), can(now, "connections.list"), can(now, "connections.manage"), can(now, "users.manage")], [true, true, false, false]);
  assert.equal((await send("GET", "/api/users", undefined, ed)).status, 403, "signed in, and still not an administrator");
});

test("a changed password signs the account out everywhere but in the browser that changed it", async () => {
  const here = await signIn("ed", "a password of my own");
  const elsewhere = await signIn("ed", "a password of my own");
  assert.equal((await send("POST", "/api/auth/password", { current: "a password of my own", password: "another one of mine" }, here)).status, 200);
  assert.equal((await me(here)).user?.username, "ed");
  assert.equal((await me(elsewhere)).user, null);
  assert.equal((await send("POST", "/api/auth/login", { username: "ed", password: "a password of my own" })).status, 401);
});

test("a role and a disabled account take effect at once, and a session does not outlive them", async () => {
  const admin = await signIn("root", ADMIN_PASSWORD);
  const ed = users.credentials("ed")!.user;
  let cookie = await signIn("ed", "another one of mine");

  assert.equal((await send("PATCH", `/api/users/${ed.id}`, { role: "member" }, admin)).status, 200);
  assert.equal((await me(cookie)).user, null, "the role changed: sign in again");
  cookie = await signIn("ed", "another one of mine");
  assert.equal((await me(cookie)).role, "member");

  assert.equal((await send("PATCH", `/api/users/${ed.id}`, { disabled: true }, admin)).status, 200);
  assert.equal((await me(cookie)).user, null);
  assert.equal((await send("POST", "/api/auth/login", { username: "ed", password: "another one of mine" })).status, 401);
  forgetFailures();

  // A disabled account keeps its row: what it made keeps an owner.
  assert.equal(users.get(ed.id)?.username, "ed");
  assert.equal((await send("PATCH", `/api/users/${ed.id}`, { disabled: false }, admin)).status, 200);
  assert.equal((await send("PATCH", "/api/users/nobody", { role: "admin" }, admin)).status, 404);
});

test("the last administrator who can sign in stays one", async () => {
  const admin = await signIn("root", ADMIN_PASSWORD);
  const root = users.credentials("root")!.user;
  const ed = users.credentials("ed")!.user;

  assert.equal((await send("PATCH", `/api/users/${root.id}`, { role: "editor" }, admin)).status, 409);
  assert.equal((await send("PATCH", `/api/users/${root.id}`, { disabled: true }, admin)).status, 409);
  assert.equal((await me(admin)).role, "admin");

  // A disabled administrator does not count as one who can sign in.
  users.update(ed.id, { role: "admin", disabled: true });
  assert.equal((await send("PATCH", `/api/users/${root.id}`, { role: "editor" }, admin)).status, 409);
  users.update(ed.id, { disabled: false });
  assert.equal((await send("PATCH", `/api/users/${root.id}`, { role: "editor" }, admin)).status, 200, "with a second one it may");
  users.update(root.id, { role: "admin" });
  users.update(ed.id, { role: "member" });
});

test("an administrator resets a password to a temporary one, which signs the account out", async () => {
  const admin = await signIn("root", ADMIN_PASSWORD);
  const ed = users.credentials("ed")!.user;
  const before = await signIn("ed", "another one of mine");

  const reset = await send("POST", `/api/users/${ed.id}/reset-password`, undefined, admin);
  assert.equal(reset.status, 200);
  const { temporaryPassword } = (await reset.json()) as { temporaryPassword: string };
  assert.equal((await me(before)).user, null);
  assert.equal((await send("POST", "/api/auth/login", { username: "ed", password: "another one of mine" })).status, 401);
  assert.equal((await me(await signIn("ed", temporaryPassword))).user?.mustChangePassword, true);
});

test("signing out ends the session, and a session ends by itself when it is old or was left unused", async () => {
  const first = await signIn("root", ADMIN_PASSWORD);
  const second = await signIn("root", ADMIN_PASSWORD);
  const out = await send("POST", "/api/auth/logout", {}, first);
  assert.match(out.headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal((await me(first)).user, null);
  assert.equal((await me(second)).user?.username, "root", "another browser stays signed in");

  const third = await signIn("root", ADMIN_PASSWORD);
  assert.equal((await send("POST", "/api/auth/logout", { everywhere: true }, third)).status, 200);
  assert.equal((await me(second)).user, null);

  const old = await signIn("root", ADMIN_PASSWORD);
  db.prepare("UPDATE sessions SET expires_at = ?").run(new Date(Date.now() - 1000).toISOString());
  assert.equal((await me(old)).user, null, "a month after it began");

  const unused = await signIn("root", ADMIN_PASSWORD);
  db.prepare("UPDATE sessions SET last_seen_at = ?").run(new Date(Date.now() - 8 * 24 * 3600_000).toISOString());
  assert.equal((await me(unused)).user, null, "a week without use");
  assert.equal((await me(`${SESSION_COOKIE}=made-up`)).user, null);
});
