import assert from "node:assert/strict";
import path from "node:path";
import { after, test } from "node:test";
import type { ModelList, ModelOption } from "../shared/types.ts";
import { effortFor, sandboxOptions } from "../server/agents/claude.ts";
import { makeFixture } from "./fixture.ts";

// What Atlas tells Claude Code, without starting it: the tools of a run, the settings it may load
// and the answers of the permission callback. Whether Claude Code honours them is what the live
// test checks (test/live).

const fx = makeFixture();
after(() => fx.cleanup());

const writing = sandboxOptions({ cwd: fx.repo, writeDir: fx.out });
const reading = sandboxOptions({ cwd: fx.repo });
const decide = async (options: typeof writing, tool: string, input: Record<string, unknown>) =>
  (await options.canUseTool(tool, input, { signal: new AbortController().signal } as Parameters<typeof options.canUseTool>[2]))?.behavior;

test("a run has file tools only, and loads nothing from the repository", () => {
  assert.deepEqual(writing.tools, ["Read", "Glob", "Grep", "Write", "Edit"]);
  assert.deepEqual(reading.tools, ["Read", "Glob", "Grep"], "a read-only run is not given the tools that write");
  for (const options of [writing, reading]) {
    assert.ok(!options.settingSources?.some((source) => source !== "user"), "project and local settings are never loaded: they come with the repository");
    assert.equal(options.strictMcpConfig, true, "no MCP server other than the ones passed in, and none are");
    assert.equal(options.permissionMode, "default", "nothing is allowed without the callback");
    assert.equal(options.cwd, fx.repo);
  }
  assert.deepEqual(writing.additionalDirectories, [fx.out]);
  // Claude Code reads inside a directory of its own without asking; a directory a run may only read stays the guard's to answer for.
  assert.deepEqual(sandboxOptions({ cwd: fx.repo, readDirs: [fx.secretDir] }).additionalDirectories, []);
});

test("the permission callback answers with the path guard", async () => {
  assert.equal(await decide(writing, "Read", { file_path: path.join(fx.repo, "README.md") }), "allow");
  assert.equal(await decide(writing, "Read", { file_path: "src/app.js" }), "allow", "a relative path is relative to the repository");
  assert.equal(await decide(writing, "Grep", { pattern: "TODO" }), "allow", "a search without a path is about the working directory");
  assert.equal(await decide(writing, "Glob", { pattern: "*.ts", path: path.join(fx.repo, "src") }), "allow");
  assert.equal(await decide(writing, "Read", { file_path: fx.secretFile }), "deny");
  assert.equal(await decide(writing, "Read", { file_path: "../secret/secret.txt" }), "deny");
  assert.equal(await decide(writing, "Read", { file_path: path.join(fx.repo, "linked", "secret.txt") }), "deny", "a link out of the repository");
  assert.equal(await decide(writing, "Grep", { pattern: "TOP", path: fx.secretDir }), "deny");

  assert.equal(await decide(writing, "Write", { file_path: path.join(fx.out, "page.md") }), "allow");
  assert.equal(await decide(writing, "Edit", { file_path: path.join(fx.out, "sub", "page.md") }), "allow");
  assert.equal(await decide(writing, "Write", { file_path: path.join(fx.out, "page.txt") }), "deny");
  assert.equal(await decide(writing, "Write", { file_path: path.join(fx.repo, "hack.md") }), "deny");
  assert.equal(await decide(writing, "Write", { file_path: path.join(fx.out, "linked", "page.md") }), "deny");
  assert.equal(await decide(writing, "Write", {}), "deny", "a write without a path is a write to the repository directory");
});

test("a tool that is not one of the five is refused whatever it asks", async () => {
  for (const tool of ["Bash", "WebFetch", "WebSearch", "Task", "NotebookEdit", "mcp__atlas__search"]) {
    assert.equal(await decide(writing, tool, { file_path: path.join(fx.repo, "README.md"), command: "ls" }), "deny", tool);
  }
  assert.equal(await decide(reading, "Write", { file_path: path.join(fx.out, "page.md") }), "deny", "a read-only run cannot write, even where a writing run could");
  assert.equal(await decide(reading, "Read", { file_path: path.join(fx.out, "page.md") }), "deny", "nor read a directory it was not given");
});

test("a run is given an effort only when its model takes that level", async () => {
  const option = (value: string, resolved: string | null, efforts: string[]): ModelOption => ({ value, label: value, description: "", resolved, alias: !!resolved, group: null, efforts });
  const list: ModelList = {
    backend: "claude",
    defaultModel: "Newest",
    selectionRequired: false,
    customAllowed: true,
    defaultEfforts: ["low", "medium", "high"],
    error: null,
    models: [option("opus", "claude-opus-9", ["low", "medium", "high", "xhigh", "max"]), option("claude-haiku-1", null, [])],
  };
  const effort = (model: string | null, level: string | string[] | null | undefined) => effortFor(model, level, Promise.resolve(list));
  assert.equal(await effort("opus", "xhigh"), "xhigh");
  assert.equal(await effort("Opus", "max"), "max", "an alias is not case-sensitive");
  assert.equal(await effort("claude-opus-9", "xhigh"), "xhigh", "the id an alias stands for has the levels of the alias");
  assert.equal(await effort("claude-haiku-1", "high"), null, "a model without levels runs at its own default");
  assert.equal(await effort(null, "high"), "high", "without a model the levels are those of the default model");
  assert.equal(await effort(null, "max"), null);
  assert.equal(await effort("opus", null), null);
  assert.equal(await effort("opus", ""), null);
  assert.equal(await effort(null, ["max", "medium"]), "medium", "of several levels, the first one the model takes");
  assert.equal(await effort("claude-haiku-1", ["max", "medium"]), null);
  assert.equal(await effort("opus", []), null);
  assert.equal(await effort("a-model-typed-by-hand", "max"), "max", "an unlisted model is left to Claude Code, which lowers a level it does not take");
  assert.equal(await effort("a-model-typed-by-hand", "turbo"), null, "but only a level Claude Code knows is passed on");
});
