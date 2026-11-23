import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { createFileTools, globToRegExp, LIMITS } from "../server/agents/file-tools.ts";
import type { AgentEvent } from "../server/agents/types.ts";
import { makeFixture, SECRET } from "./fixture.ts";

// The five tools Atlas implements for a backend that has none of its own.

const fx = makeFixture();
after(() => fx.cleanup());
const used: AgentEvent[] = [];
const tools = createFileTools({ cwd: fx.repo, writeDir: fx.out }, (event) => used.push(event));
const lastUse = () => used.at(-1) as Extract<AgentEvent, { type: "tool" }>;

test("glob patterns", () => {
  const matches = (pattern: string, file: string) => globToRegExp(pattern).test(file);
  assert.ok(matches("*.ts", "src/deep/util.ts") && matches("*.ts", "util.ts") && !matches("*.ts", "util.tsx"), "a pattern without a slash matches at any depth");
  assert.ok(matches("src/**/*.js", "src/app.js") && matches("src/**/*.js", "src/a/b/c.js") && !matches("src/**/*.js", "lib/app.js"));
  assert.ok(matches("**/package.json", "package.json") && matches("**/package.json", "a/b/package.json"));
  assert.ok(matches("src/*.{js,ts}", "src/app.js") && matches("src/*.{js,ts}", "src/app.ts") && !matches("src/*.{js,ts}", "src/deep/util.ts"));
  assert.ok(matches("docs/**", "docs/a/b.md") && matches("file?.md", "x/file1.md") && !matches("file?.md", "file12.md"));
  assert.ok(matches("[ab].txt", "a.txt") && !matches("[!ab].txt", "a.txt") && matches("[!ab].txt", "c.txt"));
  assert.ok(matches("a.b", "a.b") && !matches("a.b", "aXb"), "a dot is a dot");
});

test("read returns numbered lines, pages through long files and lists directories", async () => {
  assert.match(await tools.read({ path: "README.md" }), /^1\t# Demo service/);
  assert.deepEqual([lastUse().tool, lastUse().path], ["Read", path.join(fx.repo, "README.md")], "the call is reported with an absolute path");
  assert.match(await tools.read({ path: "." }), /README\.md[\s\S]*src\//);
  assert.match(await tools.read({ path: "long.txt" }), /\n2000\tline 2000\n\(lines 1-2000 of 2500; pass offset=2001 to continue\)$/);
  assert.equal(await tools.read({ path: "long.txt", offset: 2499, limit: 5 }), "2499\tline 2499\n2500\tline 2500");
  assert.match(await tools.read({ path: "long.txt", offset: 9000 }), /^Error: the file has 2500 lines/);
  assert.match(await tools.read({ path: "blob.bin" }), /^Error: this is a binary file/);
  assert.match(await tools.read({ path: "nope.txt" }), /^Error: no such file/);
  assert.match(await tools.read({ path: path.join(fx.out, "x.md") }), /^Error: no such file/, "the write directory is readable");
});

test("read refuses everything outside the permitted directories", async () => {
  for (const escape of [fx.secretFile, "../secret/secret.txt", "linked/secret.txt", path.join(fx.repo, "..", "secret"), fx.base]) {
    const before = used.length;
    const result = await tools.read({ path: escape });
    assert.match(result, /^Error: Not permitted/, `read ${escape}`);
    assert.ok(!result.includes(SECRET));
    assert.equal(used.length, before + 1, "a refused call is reported too");
  }
});

test("glob lists files, skips .git and does not follow links", async () => {
  assert.equal(await tools.glob({ pattern: "src/**/*.js" }), "src/app.js");
  assert.equal(await tools.glob({ pattern: "**/*.ts", path: "src" }), "src/deep/util.ts");
  assert.deepEqual([lastUse().tool, lastUse().path, lastUse().pattern], ["Glob", path.join(fx.repo, "src"), "**/*.ts"]);
  assert.equal(await tools.glob({ pattern: "*.txt" }), "long.txt", "the file behind the link out of the repository is not listed");
  assert.equal(await tools.glob({ pattern: "config" }), "No files match.", ".git is not searched");
  assert.equal(await tools.glob({ pattern: "*.md" }), "AGENTS.md\nCLAUDE.md\nREADME.md");
  assert.match(await tools.glob({ pattern: "*", path: fx.secretDir }), /^Error: Not permitted/);
  assert.match(await tools.glob({ pattern: "*", path: "linked" }), /^Error: Not permitted/);
});

test("grep searches text files and reports path, line and text", async () => {
  assert.deepEqual((await tools.grep({ pattern: "TODO" })).split("\n"), ["README.md:3: A tiny HTTP service. TODO: document the routes.", "src/app.js:1: // TODO: add auth"], "binary files and .git are skipped");
  assert.equal(await tools.grep({ pattern: "todo", ignore_case: true, include: "src/*.js" }), "src/app.js:1: // TODO: add auth");
  assert.equal(await tools.grep({ pattern: "routes", path: "src/app.js" }), "src/app.js:2: export const routes = ['/health', '/orders'];");
  assert.match(await tools.grep({ pattern: "(" }), /^Error: not a valid regular expression/);
  assert.equal(await tools.grep({ pattern: "TOP-SECRET" }), "No matches.", "files behind the link are not searched");
  assert.match(await tools.grep({ pattern: "TOP", path: fx.secretDir }), /^Error: Not permitted/);

  writeFileSync(path.join(fx.repo, "many.txt"), Array.from({ length: 500 }, (_, i) => `needle ${i}`).join("\n"));
  // A file that appeared after the run listed the directory is found by the next run (see the inventory test).
  const many = (await createFileTools({ cwd: fx.repo }, () => {}).grep({ pattern: "needle" })).split("\n");
  assert.equal(many.length, LIMITS.grepMatches + 1);
  assert.match(many.at(-1)!, /^\(more than 200 matches/);
});

test("write and edit work only on Markdown files in the write directory", async () => {
  const page = path.join(fx.out, "pages", "index.md");
  assert.match(await tools.write({ path: page, content: "# Index\n\nalpha beta alpha\n" }), /^Wrote .*index\.md \(4 lines\)/);
  for (const bad of ["hack.md", path.join(fx.repo, "hack.md"), path.join(fx.out, "hack.txt"), path.join(fx.out, "..", "escape.md"), path.join(fx.secretDir, "x.md"), path.join(fx.out, "linked", "x.md")]) {
    assert.match(await tools.write({ path: bad, content: "x" }), /^Error: Not permitted/, `write ${bad}`);
  }
  assert.ok(![path.join(fx.repo, "hack.md"), path.join(fx.out, "hack.txt"), path.join(fx.base, "escape.md"), path.join(fx.secretDir, "x.md")].some((file) => existsSync(file)));

  assert.match(await tools.edit({ path: page, old_string: "alpha", new_string: "gamma" }), /occurs 2 times/);
  assert.match(await tools.edit({ path: page, old_string: "missing", new_string: "x" }), /was not found/);
  assert.match(await tools.edit({ path: page, old_string: "beta", new_string: "$& delta" }), /^Edited .* \(1 replacement\)/);
  assert.match(await tools.edit({ path: page, old_string: "alpha", new_string: "gamma", replace_all: true }), /\(2 replacements\)/);
  assert.equal(readFileSync(page, "utf8"), "# Index\n\ngamma $& delta gamma\n", "the replacement text is taken literally");
  assert.match(await tools.edit({ path: path.join(fx.repo, "README.md"), old_string: "Demo", new_string: "Hacked" }), /^Error: Not permitted/);
  assert.match(readFileSync(path.join(fx.repo, "README.md"), "utf8"), /^# Demo service/);

  const readOnly = createFileTools({ cwd: fx.repo }, () => {});
  assert.match(await readOnly.write({ path: path.join(fx.out, "a.md"), content: "x" }), /^Error: Not permitted. This session is read-only/);
});

test("a run walks a directory once: it sees its own writes, and nothing that changed behind its back", async () => {
  const run = createFileTools({ cwd: fx.out, writeDir: fx.out }, () => {});
  const inv = (name: string) => path.join(fx.out, "inv", name);
  await run.write({ path: inv("a.md"), content: "alpha\n" });
  await run.write({ path: inv("deep/c.md"), content: "gamma\n" });
  assert.equal(await run.glob({ pattern: "*.md", path: "inv" }), "inv/a.md\ninv/deep/c.md");

  writeFileSync(inv("deep/behind.md"), "written by something else\n");
  assert.equal(await run.glob({ pattern: "*.md", path: "inv" }), "inv/a.md\ninv/deep/c.md", "the directory is not walked again");
  assert.equal(await run.glob({ pattern: "*.md", path: "inv/deep" }), "inv/deep/c.md", "a directory inside one that is known is answered from that listing");
  assert.equal(await run.grep({ pattern: "something else", path: "inv" }), "No matches.", "a search uses the same listing");
  assert.match(await run.read({ path: inv("deep/behind.md") }), /written by something else/, "a file can always be read by its path");

  await run.write({ path: inv("b.md"), content: "beta\n" });
  assert.equal(await run.glob({ pattern: "*.md", path: "inv" }), "inv/a.md\ninv/b.md\ninv/deep/behind.md\ninv/deep/c.md", "a write of the run makes it look again");
  assert.equal(await run.glob({ pattern: "*.md", path: "inv/deep" }), "inv/deep/behind.md\ninv/deep/c.md");
  assert.equal(await createFileTools({ cwd: fx.out }, () => {}).glob({ pattern: "b*.md", path: "inv" }), "inv/b.md\ninv/deep/behind.md", "and the next run starts from nothing");
});

test("on Windows a write to an alternate data stream is refused", { skip: process.platform !== "win32" && "alternate data streams exist only on Windows" }, async () => {
  assert.match(await tools.write({ path: path.join(fx.out, "payload.js:notes.md"), content: "x" }), /^Error: Not permitted/);
  assert.ok(!existsSync(path.join(fx.out, "payload.js")), "no file was created for the stream");
});

test("a result has a size limit, and says how to get the rest", async () => {
  // 300 lines of 1000 characters: far more than one result may hold.
  writeFileSync(path.join(fx.repo, "wide.txt"), Array.from({ length: 300 }, (_, i) => `${i + 1}:${"x".repeat(1000)}`).join("\n"));
  const first = await tools.read({ path: "wide.txt" });
  const note = /\n\(lines 1-(\d+) of 300; pass offset=(\d+) to continue\)$/.exec(first);
  assert.ok(note, "the note says where the result stopped");
  assert.ok(first.length <= LIMITS.resultChars + 100 && Number(note[1]) < 100, `the result has ${first.length} characters`);
  const rest = await tools.read({ path: "wide.txt", offset: Number(note[2]) });
  assert.ok(rest.startsWith(`${note[2]}\t${note[2]}:xxx`), "the next call continues where the first one stopped");
  assert.match(await tools.read({ path: "wide.txt", offset: 300 }), /^300\t300:x+$/, "a line that is long by itself is still returned");

  const found = await tools.grep({ pattern: "xxx", path: "wide.txt" });
  assert.ok(found.length <= LIMITS.resultChars + 150, `the search result has ${found.length} characters`);
  assert.match(found, /\n\(the first \d+ matches; narrow the pattern, the path or include to see the others\)$/);
});

test("searches of several runs at once do not get in each other's way", async () => {
  const other = createFileTools({ cwd: path.join(fx.repo, "src") }, () => {});
  const results = await Promise.all([
    tools.grep({ pattern: "TODO", include: "src/*.js" }),
    other.grep({ pattern: "export" }),
    tools.glob({ pattern: "src/**/*.ts" }),
    other.glob({ pattern: "*.js" }),
    tools.grep({ pattern: "const routes" }),
  ]);
  assert.deepEqual(results, [
    "src/app.js:1: // TODO: add auth",
    "app.js:2: export const routes = ['/health', '/orders'];\ndeep/util.ts:1: export const x = 1;",
    "src/deep/util.ts",
    "app.js",
    "src/app.js:2: export const routes = ['/health', '/orders'];",
  ]);
});

test("a pattern that backtracks without end is stopped, and the server keeps answering", async () => {
  // A timer that should fire every 50 ms shows how long the thread was held.
  let longestPause = 0;
  let last = performance.now();
  const ticker = setInterval(() => {
    const now = performance.now();
    longestPause = Math.max(longestPause, now - last);
    last = now;
  }, 50);
  try {
    const slow = /^Error: the pattern took too long/;
    let started = performance.now();
    assert.match(await tools.grep({ pattern: "^(a+)+$" }), slow);
    assert.ok(performance.now() - started < LIMITS.matchMs + 1500, "grep was stopped at its deadline");

    started = performance.now();
    // Twenty wildcards over a name of forty letters: far beyond the deadline on any machine. With fewer
    // the search ends by itself in a few seconds, in time on a fast one.
    assert.match(await tools.glob({ pattern: `${"*a".repeat(20)}[bc]` }), slow);
    assert.ok(performance.now() - started < LIMITS.matchMs + 1500, "glob was stopped at its deadline");

    // Not the pattern used above: V8 compiles a pattern it has run once, and the compiled one finishes in time.
    assert.match(await tools.grep({ pattern: "plain", include: `${"*a".repeat(20)}[de]` }), slow, "the include filter has the same deadline");
    await new Promise((resolve) => setTimeout(resolve, 120));
  } finally {
    clearInterval(ticker);
  }
  // The matching runs in a worker thread, so this thread is free the whole time.
  assert.ok(longestPause < 500, `the longest pause of the main thread was ${longestPause.toFixed(0)} ms`);
  assert.equal(await tools.grep({ pattern: "plain" }), "evil.log:2: plain line", "the tools work after a pattern was stopped");
});

test("a cancelled run stops searching: what is under way ends, and what waits does not start", async () => {
  const controller = new AbortController();
  const run = createFileTools({ cwd: fx.repo, signal: controller.signal }, () => {});
  const started = performance.now();
  // Five searches that would each use their whole two seconds; a pattern of their own each, see above.
  const searches = [1, 2, 3, 4, 5].map((n) => run.grep({ pattern: `^(a+)+c${n}$`, path: "evil.log" }));
  setTimeout(() => controller.abort(), 300);
  assert.deepEqual(await Promise.all(searches), Array<string>(5).fill("Error: the run was cancelled."));
  assert.ok(performance.now() - started < 1500, `it took ${(performance.now() - started).toFixed(0)} ms`);
  assert.equal(await run.glob({ pattern: "*.md" }), "Error: the run was cancelled.", "a call that arrives after the cancellation does nothing");
  assert.equal(await run.read({ path: "README.md" }), "Error: the run was cancelled.");
  assert.equal(await tools.grep({ pattern: "plain" }), "evil.log:2: plain line", "other runs go on searching");
});

test("a search does not read through a folder that became a link after the run listed it", async () => {
  const swap = path.join(fx.repo, "swap");
  mkdirSync(swap);
  writeFileSync(path.join(swap, "secret.txt"), "harmless words\n");
  const run = createFileTools({ cwd: fx.repo }, () => {});
  assert.equal(await run.grep({ pattern: "harmless" }), "swap/secret.txt:1: harmless words");

  // The folder is replaced by a link to a place outside the repository that has a file of the same name.
  rmSync(swap, { recursive: true });
  symlinkSync(fx.secretDir, swap, process.platform === "win32" ? "junction" : "dir");
  assert.ok(readFileSync(path.join(swap, "secret.txt"), "utf8").includes(SECRET), "through the link the name now leads to the secret");
  assert.equal(await run.grep({ pattern: `${SECRET}|harmless` }), "No matches.", "the listing is old, but where a file is gets checked on every search");
  assert.match(await run.grep({ pattern: SECRET, path: "swap/secret.txt" }), /^Error: Not permitted/);
  assert.match(await run.read({ path: "swap/secret.txt" }), /^Error: Not permitted/);
});
