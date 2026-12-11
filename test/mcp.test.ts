import assert from "node:assert/strict";
import { test } from "node:test";
import { handleMcp, mcpRefusal, type McpAccess } from "../server/mcp.ts";

// Who may call the MCP endpoint: nobody from a web page, anybody on the machine while the server
// listens on loopback, and beyond loopback only a caller with the token.

const TOKEN = "a-token-for-the-tests-0123456789";
const local: McpAccess = { host: "127.0.0.1" };
const localWithToken: McpAccess = { host: "127.0.0.1", token: TOKEN };
const network: McpAccess = { host: "0.0.0.0" };
const networkWithToken: McpAccess = { host: "0.0.0.0", token: TOKEN };

function request(headers: Record<string, string> = {}, body?: unknown, method = "POST"): Request {
  return new Request("http://127.0.0.1:4417/mcp", {
    method,
    headers: { host: "127.0.0.1:4417", "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

test("on loopback without a token the endpoint is open, but not to a web page", () => {
  assert.equal(mcpRefusal(request(), local), null);
  assert.equal(mcpRefusal(request({ host: "localhost:4417" }), local), null);
  assert.equal(mcpRefusal(request({ host: "[::1]:4417" }), { host: "::1" }), null);
  assert.equal(mcpRefusal(request({ origin: "http://127.0.0.1:4417" }), local), null, "the app's own page is the same origin");
  assert.deepEqual(mcpRefusal(request({ origin: "https://evil.example" }), local), { status: 403, message: "Cross-origin requests are not allowed." });
  assert.equal(mcpRefusal(request({ host: "evil.example:4417" }), local)?.status, 403, "a name that was pointed at this machine");
});

test("with a token every caller must present it", () => {
  assert.equal(mcpRefusal(request(), localWithToken)?.status, 401);
  assert.equal(mcpRefusal(request(bearer("something-else")), localWithToken)?.status, 401);
  assert.equal(mcpRefusal(request(bearer(TOKEN.slice(0, -1))), localWithToken)?.status, 401, "a prefix of the token is not the token");
  assert.equal(mcpRefusal(request(bearer(`${TOKEN}x`)), localWithToken)?.status, 401);
  assert.equal(mcpRefusal(request({ authorization: `Basic ${TOKEN}` }), localWithToken)?.status, 401);
  assert.equal(mcpRefusal(request({ authorization: TOKEN }), localWithToken)?.status, 401);
  assert.equal(mcpRefusal(request(bearer(TOKEN)), localWithToken), null);
  assert.equal(mcpRefusal(request({ authorization: `bearer   ${TOKEN}` }), localWithToken), null, "the scheme is not case-sensitive");
  // The token does not replace the checks that keep a browser out.
  assert.equal(mcpRefusal(request({ ...bearer(TOKEN), origin: "https://evil.example" }), localWithToken)?.status, 403);
  assert.equal(mcpRefusal(request({ ...bearer(TOKEN), host: "evil.example" }), localWithToken)?.status, 403);
});

test("beyond loopback the endpoint is closed until a token is set", () => {
  const closed = mcpRefusal(request({ host: "atlas.internal:4417" }), network);
  assert.equal(closed?.status, 403);
  assert.match(closed?.message ?? "", /ATLAS_MCP_TOKEN/);
  assert.equal(mcpRefusal(request(), network)?.status, 403, "also for a caller on the machine itself");
  assert.equal(mcpRefusal(request({ host: "atlas.internal:4417" }), networkWithToken)?.status, 401);
  assert.equal(mcpRefusal(request({ host: "atlas.internal:4417", ...bearer(TOKEN) }), networkWithToken), null, "any Host is expected there");
  assert.equal(mcpRefusal(request({ host: "atlas.internal:4417", origin: "https://evil.example", ...bearer(TOKEN) }), networkWithToken)?.status, 403);
});

test("a refused request gets an error an MCP client can show, and an accepted one reaches the server", async () => {
  const initialize = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } };

  const denied = await handleMcp(request({}, initialize), localWithToken);
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get("www-authenticate"), "Bearer");
  const error = (await denied.json()) as { error: { message: string } };
  assert.match(error.error.message, /Authorization: Bearer/);
  assert.ok(!JSON.stringify(error).includes(TOKEN), "the answer never repeats the token");

  assert.equal((await handleMcp(request({}, initialize), network)).status, 403);
  assert.equal((await handleMcp(request(bearer(TOKEN), undefined, "GET"), localWithToken)).status, 405, "there is no stream to open");

  const accepted = await handleMcp(request(bearer(TOKEN), initialize), localWithToken);
  assert.equal(accepted.status, 200);
  const hello = (await accepted.json()) as { result: { serverInfo: { name: string } } };
  assert.ok(hello.result.serverInfo.name);

  // What the endpoint offers is a fixed set of tools that only read: the wikis, and for a caller
  // who may read code (test/code.test.ts) the clones behind them.
  const listed = await handleMcp(request({}, { jsonrpc: "2.0", id: 2, method: "tools/list" }), { ...local, code: false });
  assert.equal(listed.status, 200);
  const tools = (await listed.json()) as { result: { tools: { name: string; annotations?: { readOnlyHint?: boolean } }[] } };
  assert.deepEqual(tools.result.tools.map((tool) => tool.name).sort(), ["find_knowledge_base", "get_overview", "get_relationships", "read_page", "search"]);
  const withCode = (await (await handleMcp(request({}, { jsonrpc: "2.0", id: 3, method: "tools/list" }), { ...local, code: true })).json()) as typeof tools;
  assert.equal(withCode.result.tools.length, 8);
  assert.ok(withCode.result.tools.every((tool) => tool.annotations?.readOnlyHint === true));
});
