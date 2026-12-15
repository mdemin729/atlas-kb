import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseVerdicts, scrub } from "../bench/judge.ts";
import { BENCH_DIR, loadSuite, loadTasks } from "../bench/paths.ts";
import { ARMS, stepLimit, taskPrompt } from "../bench/prompt.ts";
import { kbCalls } from "../bench/report.ts";
import { fileRecall, normalizeFile, parseAnswer, repoF1, score } from "../bench/scoring.ts";
import { paired, shuffled, signFlipP } from "../bench/stats.ts";
import type { StoreManifest } from "../bench/store.ts";
import type { Judgment, RunRecord, Task } from "../bench/types.ts";

// The parts of the benchmark that decide a score, without a model: how an answer is taken apart,
// how verdicts become a number, and the statistics of the report.

const task: Task = {
  id: "t1",
  category: "impact",
  question: "?",
  reference: "",
  facts: [
    { id: "f1", text: "a", vital: true },
    { id: "f2", text: "b", vital: true },
    { id: "f3", text: "c", vital: false },
  ],
  distractors: [{ id: "d1", text: "x" }],
  repos: ["fastify", "fastify-plugin"],
  files: [["fastify/lib/pluginUtils.js"], ["fastify-plugin/plugin.js", "fastify-plugin/lib/plugin.js"]],
};

const judgment = (verdicts: Judgment["verdicts"]): Judgment => ({ judgeBackend: "adk", judgeModel: null, verdicts, scrubbed: 0 });

test("an answer is split into prose and its JSON block", () => {
  const answer = parseAnswer('It works.\n\n```json\n{"repos": ["fastify"], "files": ["repos/fastify/lib/a.js:12"]}\n```\n');
  assert.equal(answer.prose, "It works.");
  assert.deepEqual(answer.repos, ["fastify"]);
  assert.deepEqual(answer.files, ["repos/fastify/lib/a.js:12"]);
  assert.equal(answer.structured, true);
});

test("the last JSON block with the asked shape is the one that counts", () => {
  const answer = parseAnswer('```json\n{"example": 1}\n```\ntext\n```json\n{"repos": ["a"], "files": []}\n```');
  assert.deepEqual(answer.repos, ["a"]);
  assert.match(answer.prose, /example/);
});

test("an answer without a JSON block keeps its prose and names nothing", () => {
  const answer = parseAnswer("Just prose.");
  assert.equal(answer.structured, false);
  assert.equal(answer.prose, "Just prose.");
  assert.deepEqual(answer.files, []);
});

test("file names are compared whatever way they are written", () => {
  assert.equal(normalizeFile("repos\\fastify\\lib\\A.js:10-20"), "fastify/lib/a.js");
  assert.equal(fileRecall(task.files, ["./repos/fastify/lib/pluginUtils.js:3", "fastify-plugin/lib/plugin.js"]), 1);
  assert.equal(fileRecall(task.files, ["fastify/lib/pluginUtils.js"]), 0.5);
});

test("repositories are scored for both misses and extras", () => {
  assert.equal(repoF1(["a", "b"], ["a", "b"]), 1);
  assert.equal(repoF1(["a", "b"], ["c"]), 0);
  assert.ok(Math.abs(repoF1(["a", "b"], ["a", "b", "c", "d"]) - 2 / 3) < 1e-9);
});

test("vital facts weigh twice and a false claim costs a share of the statements", () => {
  const answer = parseAnswer("x");
  const all = score(task, answer, judgment({ f1: "asserted", f2: "asserted", f3: "asserted", d1: "absent" }));
  assert.equal(all.score, 1);
  assert.equal(all.correct, true);

  const partial = score(task, answer, judgment({ f1: "asserted", f2: "absent", f3: "asserted", d1: "absent" }));
  assert.equal(partial.recall, 3 / 5);
  assert.equal(partial.correct, false);

  const wrong = score(task, answer, judgment({ f1: "asserted", f2: "asserted", f3: "contradicted", d1: "asserted" }));
  assert.equal(wrong.falseClaims, 2);
  assert.equal(wrong.score, 4 / 5 - 2 / 4);
  assert.equal(wrong.correct, false);
});

test("a judge's reply is accepted only when it rules on every statement", () => {
  assert.deepEqual(parseVerdicts('Here: {"S1": "asserted", "S2": "ABSENT"}', ["S1", "S2"]), { S1: "asserted", S2: "absent" });
  assert.equal(parseVerdicts('{"S1": "asserted"}', ["S1", "S2"]), null);
  assert.equal(parseVerdicts('{"S1": "maybe"}', ["S1"]), null);
  assert.equal(parseVerdicts("no json", ["S1"]), null);
});

test("words that give the arm away are replaced before judging", () => {
  const { text, hits } = scrub("The Atlas wiki says so; the knowledge base agrees, and mcp too. Graphify and its knowledge graph as well.");
  assert.equal(hits, 6);
  assert.doesNotMatch(text, /atlas|wiki|knowledge base|mcp|graphify|knowledge graph/i);
});

test("the sign-flip test is exact for a handful of tasks", () => {
  // Three differences of one sign: of the eight sign patterns, only two are as far from zero.
  assert.equal(signFlipP([0.2, 0.2, 0.2]), 0.25);
  assert.equal(signFlipP([0.1, -0.1]), 1);
});

test("a paired interval is centred on the mean difference", () => {
  const result = paired([0.1, 0.2, 0.3]);
  assert.ok(Math.abs(result.mean - 0.2) < 1e-12);
  assert.ok(result.lo < 0.2 && result.hi > 0.2);
  // t for 2 degrees of freedom is 4.303, the standard error is 0.1 / sqrt(3).
  assert.ok(Math.abs(result.hi - (0.2 + (4.303 * 0.1) / Math.sqrt(3))) < 1e-9);
});

test("a shuffle depends on its seed alone", () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffled(items, "a"), shuffled(items, "a"));
  assert.notDeepEqual(shuffled(items, "a"), shuffled(items, "b"));
  assert.deepEqual([...shuffled(items, "a")].sort(), items);
});

test("the prompt of an open suite names no repository of the suite", () => {
  for (const file of readdirSync(path.join(BENCH_DIR, "suites"))) {
    const suite = loadSuite(file.replace(/\.json$/, ""));
    if (!suite.open) continue;
    const manifest: StoreManifest = { suite: suite.id, createdAt: "", atlasCommit: null, kbs: [] };
    const tasks = loadTasks(suite);
    assert.ok(tasks.length > 0);
    for (const task of tasks) {
      for (const arm of Object.values(ARMS)) {
        const prompt = taskPrompt(suite, manifest, task, arm).toLowerCase();
        for (const repo of suite.repos) assert.ok(!prompt.includes(repo.toLowerCase()), `${task.id} / ${arm.id} names ${repo}`);
        // An arm that is given something to look at is told how to find out what there is.
        assert.equal(prompt.includes("list_repositories"), arm.id !== "closed");
      }
    }
  }
});

test("only the arm that reads code through the MCP server is told that the code is served", () => {
  const suite = loadSuite("hmpps");
  const manifest: StoreManifest = { suite: suite.id, createdAt: "", atlasCommit: null, kbs: [] };
  const task = loadTasks(suite)[0];
  for (const arm of Object.values(ARMS)) {
    const prompt = taskPrompt(suite, manifest, task, arm);
    assert.equal(prompt.includes("and so is their code"), arm.id === "kb-code", arm.id);
    // It has no checkout and is not told that it has no access to the code, which it has.
    if (arm.code) assert.ok(prompt.includes("None of them is checked out in this session.") && !prompt.includes("no access to their code"));
    // An arm with the Graphify graph that is told is told about the graph, and no other arm is.
    assert.equal(prompt.includes("`graphify` tools"), !!(arm.graph && arm.told), arm.id);
    if (arm.graph && arm.id !== "kb-graph-only") assert.ok(!prompt.includes("wikis"), arm.id);
  }
  assert.deepEqual(
    Object.values(ARMS).filter((arm) => arm.code).map((arm) => arm.id),
    ["kb-code", "graph-code"],
    "every other arm declines the code tools, and is given what the recorded runs were given",
  );
});

test("a session that went to the code is not counted as one that consulted the wikis", () => {
  const calls = (toolCalls: Record<string, number>) => kbCalls({ toolCalls } as RunRecord);
  assert.equal(calls({ mcp__atlas__find_knowledge_base: 2, mcp__atlas__search_code: 5, mcp__atlas__read_file: 7 }), 0, "finding the id of a repository for a code tool reads no page");
  assert.equal(calls({ mcp__atlas__find_knowledge_base: 1, mcp__atlas__read_page: 2, mcp__atlas__read_file: 7 }), 2);
  assert.equal(calls({ mcp__atlas__find_knowledge_base: 1, Read: 4 }), 1, "without the code tools the count is what it was in the recorded runs");
});

test("an installed Graphify changes nothing in the prompt of a task, and runs only commands that read", async () => {
  const { INSTALLED_BLOCK, INSTALLED_PROMPT, readCommand, splitCommand } = await import("../bench/graphify-installed.ts");
  const suite = loadSuite("micronaut");
  const manifest: StoreManifest = { suite: suite.id, createdAt: "", atlasCommit: null, kbs: [] };
  const task = loadTasks(suite)[0];
  // What such a session knows about the graph it knows from Graphify's own block, not from the task.
  assert.equal(taskPrompt(suite, manifest, task, ARMS["graph-installed"]), taskPrompt(suite, manifest, task, ARMS.clones));
  assert.equal(taskPrompt(suite, manifest, task, ARMS["graph-installed-strict"]), taskPrompt(suite, manifest, task, ARMS.clones));
  assert.ok(taskPrompt(suite, manifest, task, ARMS["graph-installed-only"]).includes("You have no access to their code in this session.\n"));
  assert.ok(INSTALLED_BLOCK.startsWith("## graphify") && INSTALLED_PROMPT.startsWith(INSTALLED_BLOCK));

  assert.deepEqual(splitCommand(`query "how is a bean made" --budget 4000`), ["query", "how is a bean made", "--budget", "4000"]);
  assert.deepEqual(readCommand("graphify callers Foo.bar --depth 3"), { args: ["callers", "Foo.bar", "--depth", "3"] });
  for (const line of ["update .", "extract . --code-only", "hook-guard read", "install", "add https://example.com", "save-result --question q", "", "def Foo --graph /elsewhere/graph.json", "query x --graph=other.json"]) {
    assert.ok("refused" in readCommand(line), line);
  }
});

test("a step limit is a sentence of the run, and a run without one keeps its prompt", () => {
  const suite = loadSuite("micronaut");
  const first = loadTasks(suite)[0];
  const none: StoreManifest = { suite: suite.id, createdAt: "", atlasCommit: null, kbs: [] };
  for (const id of ["clones", "kb-told", "graph-told", "graph-installed"] as const) {
    const plain = taskPrompt(suite, none, first, ARMS[id]);
    const limited = taskPrompt(suite, none, first, ARMS[id], 14);
    assert.ok(!plain.includes("steps"), id);
    // The same prompt with one paragraph more, before the instructions for the answer.
    assert.equal(limited.replace(`\n\n${stepLimit(14)}`, ""), plain, id);
    assert.ok(limited.indexOf(stepLimit(14)) < limited.indexOf("Write the answer"), id);
  }
});
