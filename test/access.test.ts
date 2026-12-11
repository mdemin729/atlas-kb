import assert from "node:assert/strict";
import { test } from "node:test";
import { pageRefusal } from "../server/access.ts";
import { connections, kbs } from "../server/db.ts";
import { app } from "../server/index.ts";

// Who may reach the API: the app's own page and programs on the machine, never another web page.
// And where a stored token may go: only to the host it was entered for.

const ask = (headers: Record<string, string> = {}, method = "GET", url = "/api/settings") =>
  app.request(url, { method, headers: { "Content-Type": "application/json", ...headers }, body: method === "GET" ? undefined : "{}" });

test("the API answers its own page and a program on the machine, but not another web page", async () => {
  assert.equal((await ask()).status, 200, "a program sends no Origin");
  assert.equal((await ask({ host: "127.0.0.1:4417", origin: "http://127.0.0.1:4417" })).status, 200, "the built app");
  assert.equal((await ask({ host: "localhost:5317", origin: "http://localhost:5317" })).status, 200, "the page of the dev server, which passes its Host on");

  const foreign = await ask({ host: "127.0.0.1:4417", origin: "https://evil.example" });
  assert.equal(foreign.status, 403);
  assert.deepEqual(await foreign.json(), { error: "Cross-origin requests are not allowed." });
  assert.equal((await ask({ host: "evil.example:4417" })).status, 403, "a name that was pointed at this machine");
  assert.equal((await ask({ host: "evil.example:4417", origin: "http://evil.example:4417" })).status, 403, "and its page, which is the same origin to a browser");
});

test("a request from another page changes nothing", async () => {
  const before = kbs.list().length;
  const refused = await app.request("/api/kbs/repos", {
    method: "POST",
    // What a form on a web page can send without the browser asking first.
    headers: { "Content-Type": "text/plain", host: "127.0.0.1:4417", origin: "https://evil.example" },
    body: JSON.stringify({ repos: [{ url: "https://git.test/acme/orders" }] }),
  });
  assert.equal(refused.status, 403);
  assert.equal(kbs.list().length, before);
});

test("beyond loopback any Host is expected, and another page is still refused", () => {
  const request = (headers: Record<string, string>) => new Request("http://atlas.internal:4417/api/kbs", { headers });
  assert.equal(pageRefusal(request({ host: "atlas.internal:4417" }), "0.0.0.0"), null);
  assert.equal(pageRefusal(request({ host: "atlas.internal:4417", origin: "http://atlas.internal:4417" }), "0.0.0.0"), null);
  assert.equal(pageRefusal(request({ host: "atlas.internal:4417", origin: "https://evil.example" }), "0.0.0.0")?.status, 403);
  assert.equal(pageRefusal(request({ host: "atlas.internal:4417" }), "127.0.0.1")?.status, 403);
});

test("a token goes only to the host its connection was made for", () => {
  const make = (host: string) => connections.create({ provider: "github", host, label: host, username: "someone", tokenEnc: "not-a-token", tokenHint: "oken" });
  const older = make("git.test");
  const newer = make("git.test");

  assert.equal(connections.forHost("git.test", older.id)?.id, older.id, "the chosen one, when it is for that host");
  assert.equal(connections.forHost("GIT.test", null)?.id, newer.id, "else the newest one for the host");
  assert.equal(connections.forHost("git.test", "no-such-connection")?.id, newer.id);
  assert.equal(connections.forHost("evil.example", older.id), null, "never the chosen one for another host");
  assert.equal(connections.forHost("git.test.evil.example", older.id), null);
});
