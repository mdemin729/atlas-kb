import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { DATA_DIR, KEY_PATH } from "../server/config.ts";
import { keyNotes, openKeyring, rotateTokens, unreadableTokens } from "../server/crypto.ts";
import { connections, db } from "../server/db.ts";

// How access tokens are encrypted, where the key may live and how it is replaced. Loading crypto.ts
// has made the key of this test installation (data/secret.key in a temporary directory); every
// other keyring here is opened from an environment the case writes.

const outside = mkdtempSync(path.join(os.tmpdir(), "atlas-test-keys-"));
after(() => rmSync(outside, { recursive: true, force: true, maxRetries: 3 }));

const newKey = () => randomBytes(32).toString("base64");
const TOKEN = "ghp_a-token-that-must-not-appear-anywhere";

/** A value as it was stored before key ids: iv, tag and data in base64, nothing else. */
function legacy(key: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "base64"), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

const store = (label: string, tokenEnc: string) =>
  connections.create({ provider: "github", host: `${label}.test`, label, username: "someone", tokenEnc, tokenHint: "here" });

beforeEach(() => db.exec("DELETE FROM connections"));

test("a token comes back under the key that encrypted it, and each value names that key", () => {
  const ring = openKeyring({ ATLAS_SECRET_KEY: newKey() });
  const stored = ring.encrypt(TOKEN);
  assert.equal(ring.decrypt(stored), TOKEN);
  assert.match(stored, new RegExp(`^v1:${ring.keyId}:[A-Za-z0-9+/=]+$`));
  assert.match(ring.keyId, /^[0-9a-f]{8}$/);
  assert.ok(!stored.includes(TOKEN));
  assert.notEqual(ring.encrypt(TOKEN), stored, "every value has its own nonce");
  assert.equal(ring.source, "environment");
});

test("a value that was changed is refused, and the refusal repeats nothing of it", () => {
  const ring = openKeyring({ ATLAS_SECRET_KEY: newKey() });
  const stored = ring.encrypt(TOKEN);
  const body = Buffer.from(stored.split(":")[2]!, "base64");
  body[body.length - 1]! ^= 1;
  const changed = `v1:${ring.keyId}:${body.toString("base64")}`;
  assert.throws(
    () => ring.decrypt(changed),
    (e: Error) => !e.message.includes(changed) && !e.message.includes(body.toString("base64")),
  );
  for (const junk of ["not-a-token", "", "v1:only-two", "v2:00000000:AAAA", `${stored}:more`]) assert.throws(() => ring.decrypt(junk));
});

test("a value from before key ids is still read, by whichever key fits", () => {
  const [old, current] = [newKey(), newKey()];
  assert.equal(openKeyring({ ATLAS_SECRET_KEY: old }).decrypt(legacy(old, TOKEN)), TOKEN);
  assert.equal(openKeyring({ ATLAS_SECRET_KEY: current, ATLAS_SECRET_KEY_PREVIOUS: old }).decrypt(legacy(old, TOKEN)), TOKEN);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY: current }).decrypt(legacy(old, TOKEN)));
});

test("a previous key reads what it encrypted and is chosen by its id; the key in use encrypts", () => {
  const [first, second, third] = [newKey(), newKey(), newKey()];
  const before = openKeyring({ ATLAS_SECRET_KEY: first });
  const stored = before.encrypt(TOKEN);

  const ring = openKeyring({ ATLAS_SECRET_KEY: third, ATLAS_SECRET_KEY_PREVIOUS: ` ${second}, ${first} ` });
  assert.equal(ring.previous, 3, "the two it was given and the generated one of this installation");
  assert.equal(ring.decrypt(stored), TOKEN);
  assert.equal(ring.isCurrent(stored), false);
  assert.equal(ring.isCurrent(ring.encrypt(TOKEN)), true);
  assert.equal(before.isCurrent(legacy(first, TOKEN)), false, "the old format is rewritten by a rotation too");
  assert.throws(() => before.decrypt(ring.encrypt(TOKEN)), "a key that only reads is not what new values are under");
});

test("a value under a key that is not at hand says which key is missing, and not the value", () => {
  const stored = openKeyring({ ATLAS_SECRET_KEY: newKey() }).encrypt(TOKEN);
  const id = stored.split(":")[1]!;
  assert.throws(
    () => openKeyring({ ATLAS_SECRET_KEY: newKey() }).decrypt(stored),
    (e: Error) => e.message.includes(id) && e.message.includes("ATLAS_SECRET_KEY_PREVIOUS") && !e.message.includes(stored.split(":")[2]!),
  );
  // What stands where the id does is data: it is not repeated unless it looks like an id.
  assert.throws(
    () => openKeyring({ ATLAS_SECRET_KEY: newKey() }).decrypt("v1:<script>:AAAA"),
    (e: Error) => !e.message.includes("<script>"),
  );
});

test("a key is refused when it is not 32 bytes, wherever it comes from", () => {
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY: "c2hvcnQ=" }), /32 bytes/);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY: newKey(), ATLAS_SECRET_KEY_PREVIOUS: "c2hvcnQ=" }), /32 bytes/);
  const file = path.join(outside, "short.key");
  writeFileSync(file, "c2hvcnQ=\n");
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY_FILE: file }), /32 bytes/);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY: newKey(), ATLAS_SECRET_KEY_FILE: file }), /not both/);
});

test("a key file outside the data directory is the key; one inside it is refused", () => {
  const key = newKey();
  const file = path.join(outside, "atlas.key");
  writeFileSync(file, `${key}\n`, { mode: 0o600 });
  const ring = openKeyring({ ATLAS_SECRET_KEY_FILE: file });
  assert.equal(ring.source, "file");
  assert.equal(ring.keyId, openKeyring({ ATLAS_SECRET_KEY: key }).keyId);
  assert.equal(ring.decrypt(openKeyring({ ATLAS_SECRET_KEY: key }).encrypt(TOKEN)), TOKEN);

  const inside = path.join(DATA_DIR, "elsewhere.key");
  writeFileSync(inside, key);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY_FILE: inside }), /outside the data directory/);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY: key, ATLAS_SECRET_KEY_PREVIOUS_FILE: inside }), /outside the data directory/);
  assert.throws(() => openKeyring({ ATLAS_SECRET_KEY_FILE: path.join(outside, "missing.key") }), /does not exist/);
  rmSync(inside);

  const several = path.join(outside, "previous.keys");
  const [one, two] = [newKey(), newKey()];
  writeFileSync(several, `${one}\n${two}\n`);
  const reading = openKeyring({ ATLAS_SECRET_KEY: key, ATLAS_SECRET_KEY_PREVIOUS_FILE: several });
  assert.equal(reading.decrypt(openKeyring({ ATLAS_SECRET_KEY: two }).encrypt(TOKEN)), TOKEN);
});

test("without a key in the environment one is generated in the data directory, and the server says where it is once tokens are stored", () => {
  assert.ok(existsSync(KEY_PATH), "loading crypto.ts made it");
  const generated = readFileSync(KEY_PATH, "utf8");
  const ring = openKeyring({});
  assert.equal(ring.source, "data");
  assert.equal(readFileSync(KEY_PATH, "utf8"), generated, "a key that exists is not replaced");
  assert.equal(ring.keyId, openKeyring({ ATLAS_SECRET_KEY: generated }).keyId);

  assert.deepEqual(keyNotes(ring), [], "a key that guards nothing is nobody's worry");
  store("first", ring.encrypt(TOKEN));
  const notes = keyNotes(ring);
  assert.equal(notes.length, 1);
  assert.match(notes[0]!, /ATLAS_SECRET_KEY_FILE/);
  assert.ok(!notes.join("\n").includes(generated.trim()));
});

test("naming a key elsewhere does not cost the tokens under the generated one", () => {
  const generated = openKeyring({});
  const stored = generated.encrypt(TOKEN);
  const moved = openKeyring({ ATLAS_SECRET_KEY: newKey() });
  assert.equal(moved.decrypt(stored), TOKEN);
  assert.ok(moved.warnings.some((line) => line.includes("rotate-key")), "and the file left behind is named");
});

test("a rotation puts every token under the key in use, leaves alone what it cannot read, and changes nothing the second time", () => {
  const [first, second, lost] = [newKey(), newKey(), newKey()];
  const a = store("a", legacy(first, "token-a"));
  const b = store("b", openKeyring({ ATLAS_SECRET_KEY: first }).encrypt("token-b"));
  const gone = openKeyring({ ATLAS_SECRET_KEY: lost }).encrypt("token-lost");
  // The generated key of this installation reads too, so the lost one must be none of these.
  const c = store("c", gone);
  const d = store("d", "not-a-token");

  const ring = openKeyring({ ATLAS_SECRET_KEY: second, ATLAS_SECRET_KEY_PREVIOUS: first });
  const byLabel = <T extends { label: string }>(list: T[]) => [...list].sort((x, y) => x.label.localeCompare(y.label));
  assert.deepEqual(byLabel(unreadableTokens(ring)).map((t) => t.label), ["c", "d"]);
  assert.ok(keyNotes(ring).some((line) => line.includes('"c"') && line.includes("2 of 4") && !line.includes(gone)));

  const result = rotateTokens(ring);
  assert.equal(result.rewritten, 2);
  assert.equal(result.unchanged, 0);
  assert.deepEqual(byLabel(result.unreadable), [
    { id: c.id, label: "c", host: "c.test" },
    { id: d.id, label: "d", host: "d.test" },
  ]);
  assert.equal(connections.tokenEnc(c.id), gone);
  assert.equal(connections.tokenEnc(d.id), "not-a-token");

  // The earlier key is no longer needed for anything that could be read.
  const alone = openKeyring({ ATLAS_SECRET_KEY: second });
  assert.ok(alone.isCurrent(connections.tokenEnc(a.id)!));
  assert.equal(alone.decrypt(connections.tokenEnc(a.id)!), "token-a");
  assert.equal(alone.decrypt(connections.tokenEnc(b.id)!), "token-b");

  const after = [a, b].map((x) => connections.tokenEnc(x.id));
  const again = rotateTokens(ring);
  assert.deepEqual({ ...again, unreadable: byLabel(again.unreadable) }, { rewritten: 0, unchanged: 2, unreadable: byLabel(result.unreadable) });
  assert.deepEqual([a, b].map((x) => connections.tokenEnc(x.id)), after);
});
