import assert from "node:assert/strict";
import { existsSync, symlinkSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { denial, mayRead, mayWrite, pathGuard, pathPolicy, resolveToolPath } from "../server/agents/guard.ts";
import { isInside, resolveInside } from "../server/paths.ts";
import { makeFixture } from "./fixture.ts";

// The one rule every backend asks before a tool touches the disk.

const fx = makeFixture();
after(() => fx.cleanup());
const run = { cwd: fx.repo, writeDir: fx.out };
const guard = pathGuard(run);
const policy = pathPolicy(run);

test("containment is by path segment, not by prefix", () => {
  assert.ok(isInside(fx.repo, fx.repo));
  assert.ok(isInside(fx.repo, path.join(fx.repo, "src", "app.js")));
  assert.ok(!isInside(fx.repo, `${fx.repo}-evil`), "a sibling whose name starts the same is outside");
  assert.ok(!isInside(fx.repo, path.join(fx.repo, "..", "secret", "secret.txt")));
  assert.ok(!isInside(fx.repo, fx.base));
  assert.equal(resolveInside(fx.repo, "src/app.js"), path.join(fx.repo, "src", "app.js"));
  assert.equal(resolveInside(fx.repo, "../secret/secret.txt"), null);
  assert.equal(resolveInside(fx.repo, fx.secretFile), null);
});

test("reads are allowed inside the working directory, the extra directories and the write directory", async () => {
  assert.equal(await guard.mayRead(path.join(fx.repo, "README.md")), true);
  assert.equal(await guard.mayRead(path.join(fx.repo, "does", "not", "exist.txt")), true, "a path that does not exist yet is judged by its existing ancestor");
  assert.equal(await guard.mayRead(path.join(fx.out, "page.md")), true);
  assert.equal(await guard.mayRead(fx.secretFile), false);
  assert.equal(await guard.mayRead(fx.base), false);
  assert.equal(await guard.mayRead(`${fx.repo}-evil`), false);

  const extra = pathGuard({ cwd: fx.repo, readDirs: [fx.secretDir] });
  assert.equal(await extra.mayRead(fx.secretFile), true, "an extra read directory is readable");
  assert.equal(await extra.mayWrite(path.join(fx.secretDir, "x.md")), false, "but not writable");
});

test("a link that points out of a permitted directory is followed and refused", async () => {
  const viaLink = path.join(fx.repo, "linked", "secret.txt");
  assert.ok(mayRead(policy, viaLink), "as written, the path looks like part of the repository");
  assert.equal(await guard.mayRead(viaLink), false);
  assert.equal(await guard.mayRead(path.join(fx.repo, "linked")), false, "the link itself leads outside");

  const throughOut = path.join(fx.out, "linked", "page.md");
  assert.ok(mayWrite(policy, throughOut), "as written, this is a Markdown file in the write directory");
  assert.equal(await guard.mayWrite(throughOut), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "linked", "new", "page.md")), false, "also when the file and its folder do not exist yet");
});

test("a link whose target does not exist yet is followed too, because a write would create the target", async () => {
  // A junction on Windows (a link to a file needs a privilege there), a link to a file elsewhere.
  const outside = path.join(fx.secretDir, "not-there-yet");
  if (process.platform === "win32") {
    symlinkSync(outside, path.join(fx.out, "dangling"), "junction");
    assert.equal(await guard.mayWrite(path.join(fx.out, "dangling", "page.md")), false, "the folder behind the link would be created outside");
    assert.equal(await guard.mayRead(path.join(fx.out, "dangling", "page.md")), false);
  } else {
    symlinkSync(path.join(outside, "page.txt"), path.join(fx.out, "dangling.md"));
    assert.equal(await guard.mayWrite(path.join(fx.out, "dangling.md")), false, "the file behind the link would be created outside, and not as Markdown");
    assert.equal(await guard.mayRead(path.join(fx.out, "dangling.md")), false);
    symlinkSync(path.join(fx.out, "real.md"), path.join(fx.out, "inside.md"));
    assert.equal(await guard.mayWrite(path.join(fx.out, "inside.md")), true, "a link that stays inside the write directory is still a place to write");
    symlinkSync(path.join(fx.out, "loop-b.md"), path.join(fx.out, "loop-a.md"));
    symlinkSync(path.join(fx.out, "loop-a.md"), path.join(fx.out, "loop-b.md"));
    assert.equal(await guard.mayWrite(path.join(fx.out, "loop-a.md")), false, "a loop of links has no location");
  }
  assert.equal(existsSync(outside), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "not", "there", "yet.md")), true, "a path that simply does not exist yet is still fine");
});

test("writes are allowed only for Markdown files inside the write directory", async () => {
  assert.equal(await guard.mayWrite(path.join(fx.out, "page.md")), true);
  assert.equal(await guard.mayWrite(path.join(fx.out, "sub", "dir", "NEW.MD")), true);
  assert.equal(await guard.mayWrite(path.join(fx.out, "page.txt")), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "page.md.exe")), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "..", "escape.md")), false);
  assert.equal(await guard.mayWrite(path.join(fx.repo, "page.md")), false, "the repository is read-only");
  assert.equal(await guard.mayWrite(path.join(fx.secretDir, "page.md")), false);
});

test("a read-only run may write nowhere", async () => {
  const readOnly = pathGuard({ cwd: fx.repo });
  assert.equal(await readOnly.mayWrite(path.join(fx.out, "page.md")), false);
  assert.equal(await readOnly.mayWrite(path.join(fx.repo, "page.md")), false);
  assert.equal(await readOnly.mayRead(path.join(fx.out, "page.md")), false, "nor read a write directory it was not given");
  assert.match(denial(readOnly.policy), /read-only/);
  assert.match(denial(policy), /write only \.md files inside/);
});

test("on Windows a path that names an alternate data stream is not a Markdown file", { skip: process.platform !== "win32" && "alternate data streams exist only on Windows" }, async () => {
  const stream = path.join(fx.out, "payload.js:notes.md");
  assert.equal(mayWrite(policy, stream), false);
  assert.equal(await guard.mayWrite(stream), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "sub:x", "page.md")), false);
  assert.equal(await guard.mayWrite(path.join(fx.out, "page.md")), true, "the drive letter's own colon does not count");
});

test("tool paths are resolved against the working directory", () => {
  assert.equal(resolveToolPath("src/app.js", fx.repo), path.join(fx.repo, "src", "app.js"));
  assert.equal(resolveToolPath("../secret/secret.txt", fx.repo), fx.secretFile);
  assert.equal(resolveToolPath(fx.secretFile, fx.repo), fx.secretFile);
  assert.equal(resolveToolPath(undefined, fx.repo), fx.repo, "a call without a path is about the working directory");
  assert.equal(resolveToolPath("", fx.repo), fx.repo);
  assert.equal(resolveToolPath(42, fx.repo), fx.repo);
  if (process.platform === "win32") assert.equal(resolveToolPath("/c/dir/file.txt", fx.repo), "c:\\dir\\file.txt", "the MSYS form of a drive path");
});
