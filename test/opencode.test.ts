import assert from "node:assert/strict";
import path from "node:path";
import { after, test } from "node:test";
import type { PermissionRule } from "@opencode-ai/sdk/v2/client";
import { pathGuard } from "../server/agents/guard.ts";
import { permitted, serverConfig, SESSION_RULES, variantEfforts } from "../server/agents/opencode.ts";
import { makeFixture } from "./fixture.ts";

// What Atlas tells OpenCode, without starting it: the rules of its agents and sessions, and the
// answers it gives to OpenCode's permission questions. Whether OpenCode itself honours the rules is
// what the live test checks (test/live).

const fx = makeFixture();
after(() => fx.cleanup());

type Action = PermissionRule["action"];
type RuleConfig = Action | Record<string, Action>;

/** OpenCode 1.x turns a permission block into rules in the order it is written (permission/index.ts, fromConfig). */
function toRules(config: Record<string, RuleConfig>): PermissionRule[] {
  return Object.entries(config).flatMap(([permission, value]) =>
    typeof value === "string"
      ? [{ permission, pattern: "*", action: value }]
      : Object.entries(value).map(([pattern, action]) => ({ permission, pattern, action })),
  );
}

const wildcard = (text: string, pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "s").test(text);

/** ...and answers with the last rule that matches; a question nobody answers is asked (permission/index.ts, evaluate). */
function evaluate(rules: PermissionRule[], permission: string, pattern: string): Action {
  return rules.findLast((rule) => wildcard(permission, rule.permission) && wildcard(pattern, rule.pattern))?.action ?? "ask";
}

const config = serverConfig();
const agents = config.agent ?? {};
const TRUNCATED_OUTPUT = "/home/user/.local/share/opencode/tool-output/*";
/** The rules a session of an Atlas agent ends up with: the agent's, what OpenCode appends to every agent, then the session's. */
const effective = (agent: string) => [
  ...toRules(agents[agent]!.permission as Record<string, RuleConfig>),
  { permission: "external_directory", pattern: TRUNCATED_OUTPUT, action: "allow" as const },
  ...SESSION_RULES,
];

test("Atlas defines its four agents, and each denies everything before it allows anything", () => {
  assert.deepEqual(Object.keys(agents).sort(), ["atlas-code-ro", "atlas-code-rw", "atlas-plain-ro", "atlas-plain-rw"]);
  for (const [name, agent] of Object.entries(agents)) {
    const permission = agent!.permission as Record<string, RuleConfig>;
    assert.equal(Object.keys(permission)[0], "*", `${name}: the catch-all rule comes first, so that the later ones win`);
    assert.equal(permission["*"], "deny");
    const allowed = Object.entries(permission).flatMap(([key, value]) => (value === "allow" || (typeof value === "object" && Object.values(value).includes("allow")) ? [key] : []));
    assert.deepEqual(allowed.sort(), ["glob", "grep", "read"], `${name}: only reading and searching are allowed outright`);
    assert.equal(permission.external_directory, "ask", `${name}: access outside the working directory is asked, so that the guard answers`);
    assert.equal(permission.edit, name.endsWith("-rw") ? "ask" : "deny");
    assert.equal(agent!.mode, "primary");
  }
  assert.ok(agents["atlas-plain-ro"]!.prompt && !agents["atlas-code-rw"]!.prompt, "the plain agents replace OpenCode's coding prompt");
});

test("the same rules apply to every other agent, and the server shares nothing", () => {
  assert.deepEqual(config.permission, agents["atlas-code-rw"]!.permission);
  assert.equal(config.share, "disabled");
  assert.equal(config.snapshot, false);
  assert.equal(config.autoupdate, false);
  assert.equal(config.experimental?.continue_loop_on_deny, true, "a refused call must not end the turn in silence");
});

test("evaluated the way OpenCode does, a session can only read, search and ask", () => {
  for (const agent of Object.keys(agents)) {
    const rules = effective(agent);
    for (const tool of ["bash", "webfetch", "websearch", "task", "todowrite", "skill", "lsp", "atlas_search", "some_mcp_tool"]) {
      assert.equal(evaluate(rules, tool, "*"), "deny", `${agent}: ${tool}`);
    }
    assert.equal(evaluate(rules, "read", "src/app.js"), "allow");
    assert.equal(evaluate(rules, "read", ".env"), "allow", "the path guard, not a name pattern, decides which files are readable");
    assert.equal(evaluate(rules, "glob", "**/*.ts"), "allow");
    assert.equal(evaluate(rules, "grep", "TODO"), "allow");
    assert.equal(evaluate(rules, "read", "mcp:atlas:*"), "deny", "resources of the user's MCP servers share the read permission");
    assert.equal(evaluate(rules, "external_directory", "/somewhere/else/*"), "ask");
    assert.equal(evaluate(rules, "external_directory", TRUNCATED_OUTPUT), "ask", "OpenCode's own allowance for its truncated output is overruled by the session");
    assert.equal(evaluate(rules, "edit", "page.md"), agent.endsWith("-rw") ? "ask" : "deny", "a session rule never loosens the agent's");
  }
  // Without the session rules the appended allowance would stand: this is why they exist.
  const agentOnly = effective("atlas-code-rw").slice(0, -SESSION_RULES.length);
  assert.equal(evaluate(agentOnly, "external_directory", TRUNCATED_OUTPUT), "allow");
});

test("permission questions are answered by the path guard", async () => {
  const guard = pathGuard({ cwd: fx.repo, writeDir: fx.out });
  const workdir = path.join(fx.base, "workdir");
  const ask = (permission: string, metadata: Record<string, unknown>, patterns: string[] = []) =>
    permitted(guard, { id: "per_1", sessionID: "ses_1", permission, patterns, metadata, always: [] }, workdir);

  // Reading outside OpenCode's own working directory: the repository is such a place.
  assert.equal(await ask("external_directory", { filepath: path.join(fx.repo, "README.md"), parentDir: fx.repo }), true);
  assert.equal(await ask("external_directory", { parentDir: path.join(fx.repo, "src") }), true, "a directory search carries only the directory");
  assert.equal(await ask("external_directory", {}, [`${path.join(fx.repo, "src")}${path.sep}*`]), true, "or only the pattern");
  assert.equal(await ask("external_directory", { filepath: fx.secretFile, parentDir: fx.secretDir }), false);
  assert.equal(await ask("external_directory", { filepath: path.join(fx.repo, "linked", "secret.txt") }), false, "a link out of the repository");
  assert.equal(await ask("external_directory", {}), false, "a question about nothing is refused");
  assert.equal(await ask("external_directory", { filepath: "relative.txt" }), false, "a relative path is relative to the empty working directory");

  // Edits: one file, or the several files of a patch.
  assert.equal(await ask("edit", { filepath: path.join(fx.out, "page.md") }), true);
  assert.equal(await ask("edit", { filepath: path.join(fx.out, "page.txt") }), false);
  assert.equal(await ask("edit", { filepath: path.join(fx.repo, "hack.md") }), false);
  assert.equal(await ask("edit", { filepath: path.join(fx.out, "linked", "page.md") }), false);
  assert.equal(await ask("edit", { files: [{ filePath: path.join(fx.out, "a.md") }, { filePath: path.join(fx.out, "b.md") }] }), true);
  assert.equal(await ask("edit", { files: [{ filePath: path.join(fx.out, "a.md") }, { filePath: path.join(fx.repo, "b.md") }] }), false, "one file outside spoils the patch");
  assert.equal(await ask("edit", { files: [{ filePath: path.join(fx.out, "a.md"), movePath: path.join(fx.repo, "a.md") }] }), false, "a move out of the write directory");
  assert.equal(await ask("edit", { something: "else" }), false, "an edit in a shape Atlas does not know is refused");

  // Anything else that asks is refused.
  assert.equal(await ask("bash", { command: "ls" }), false);
  assert.equal(await ask("read", { filepath: path.join(fx.repo, "README.md") }), false);

  const readOnly = pathGuard({ cwd: fx.repo });
  assert.equal(await permitted(readOnly, { id: "per_2", sessionID: "ses_1", permission: "edit", patterns: [], metadata: { filepath: path.join(fx.out, "page.md") }, always: [] }, workdir), false);
});

test("the effort levels of a model are its variants, lowest first", () => {
  assert.deepEqual(variantEfforts({ max: { reasoningEffort: "max" }, low: { reasoningEffort: "low" }, high: { reasoningEffort: "high" } }), ["low", "high", "max"]);
  assert.deepEqual(
    variantEfforts({ xhigh: {}, none: {}, medium: {}, minimal: {}, thinking: {}, low: { disabled: true } }),
    ["none", "minimal", "medium", "xhigh", "thinking"],
    "a variant that is switched off is not offered, and a name of the provider's own comes last",
  );
  assert.deepEqual(variantEfforts({}), []);
  assert.deepEqual(variantEfforts(undefined), [], "a model without variants has no levels");
});
