import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, KEY_PATH } from "./config.ts";
import { connections, db } from "./db.ts";

// Access tokens are encrypted at rest with AES-256-GCM. A stored value names the key it was
// encrypted with ("v1:<key id>:<iv, tag and data in base64>"), so that a key can be replaced while
// values under the one before it are still read. A value without that prefix is from before key ids
// and is tried against every key at hand.
//
// The key in use comes from one of three places, and only this file knows them:
//   ATLAS_SECRET_KEY        the key itself (base64, 32 bytes)
//   ATLAS_SECRET_KEY_FILE   a file that holds it, which must be outside the data directory
//   data/secret.key         generated on the first run when neither is set
// The last one needs no set-up and protects a database that is copied alone, but whoever takes the
// whole data directory takes the key with it; the server says so at start. Keys that only read
// (ATLAS_SECRET_KEY_PREVIOUS, ATLAS_SECRET_KEY_PREVIOUS_FILE) are what a rotation needs: see
// `rotateTokens`. An OS keychain or a KMS would be one more branch in `openKeyring` that yields the
// same 32 bytes; nothing outside this file would change.

const KEY_BYTES = 32;
const FORMAT = "v1";
const UNREADABLE = "A stored access token cannot be decrypted with the keys at hand";

export type KeySource = "environment" | "file" | "data";

export interface Keyring {
  /** Where the key in use came from. */
  source: KeySource;
  /** Names the key in use without telling anything about it. */
  keyId: string;
  /** How many keys are at hand only to read what was encrypted before. */
  previous: number;
  /** What is wrong with how the keys are kept, for the log. Never a key. */
  warnings: string[];
  encrypt(plain: string): string;
  decrypt(payload: string): string;
  /** Whether a stored value is under the key in use and in the current format. */
  isCurrent(payload: string): boolean;
}

/** A fingerprint to tell keys apart. It is one-way and short: it says nothing about the key. */
const idOf = (key: Buffer) => createHash("sha256").update("atlas-key-id\0").update(key).digest("hex").slice(0, 8);

function parseKey(text: string, from: string): Buffer {
  const key = Buffer.from(text.trim(), "base64");
  if (key.length !== KEY_BYTES) throw new Error(`${from} must be ${KEY_BYTES} bytes, base64-encoded`);
  return key;
}

const isInside = (parent: string, child: string) => {
  const relative = path.relative(parent, child);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
};

/** The text of a key file the environment names. Such a file is the way to keep a key apart from the data, so one inside the data directory is refused. */
function readOutside(file: string, name: string): string {
  const resolved = path.resolve(file);
  if (!existsSync(resolved)) throw new Error(`${name} names a file that does not exist: ${resolved}`);
  // As the files they are as well: a link outside the data directory may lead into it.
  if (isInside(DATA_DIR, resolved) || isInside(realpathSync.native(DATA_DIR), realpathSync.native(resolved))) {
    throw new Error(`${name} must name a file outside the data directory (${DATA_DIR}): a key kept there is copied with the data`);
  }
  return readFileSync(resolved, "utf8");
}

/** Whether others than the owner can read a key file. Windows has no mode to ask. */
const openToOthers = (file: string) => process.platform !== "win32" && (statSync(file).mode & 0o077) !== 0;

function seal(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function unseal(key: Buffer, body: string): string {
  const raw = Buffer.from(body, "base64");
  if (raw.length < 28) throw new Error(UNREADABLE);
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

/** The keys an environment names. The server has one keyring; a test opens others. */
export function openKeyring(env: NodeJS.ProcessEnv = process.env): Keyring {
  const warnings: string[] = [];
  const inEnvironment = env.ATLAS_SECRET_KEY?.trim();
  const file = env.ATLAS_SECRET_KEY_FILE?.trim();
  if (inEnvironment && file) throw new Error("Set ATLAS_SECRET_KEY or ATLAS_SECRET_KEY_FILE, not both");

  let current: Buffer;
  let source: KeySource;
  const previous: Buffer[] = [];
  if (inEnvironment) {
    current = parseKey(inEnvironment, "ATLAS_SECRET_KEY");
    source = "environment";
  } else if (file) {
    current = parseKey(readOutside(file, "ATLAS_SECRET_KEY_FILE"), "The key in ATLAS_SECRET_KEY_FILE");
    source = "file";
    if (openToOthers(path.resolve(file))) warnings.push(`The key file ${path.resolve(file)} can be read by other users of this machine; restrict it to its owner (chmod 600).`);
  } else {
    if (!existsSync(KEY_PATH)) writeFileSync(KEY_PATH, randomBytes(KEY_BYTES).toString("base64"), { mode: 0o600 });
    current = parseKey(readFileSync(KEY_PATH, "utf8"), `The key file ${KEY_PATH}`);
    source = "data";
    if (openToOthers(KEY_PATH)) warnings.push(`The key file ${KEY_PATH} can be read by other users of this machine; restrict it to its owner (chmod 600).`);
  }

  for (const text of (env.ATLAS_SECRET_KEY_PREVIOUS ?? "").split(",")) {
    if (text.trim()) previous.push(parseKey(text, "Every key in ATLAS_SECRET_KEY_PREVIOUS"));
  }
  const previousFile = env.ATLAS_SECRET_KEY_PREVIOUS_FILE?.trim();
  if (previousFile) {
    for (const text of readOutside(previousFile, "ATLAS_SECRET_KEY_PREVIOUS_FILE").split(/[\s,]+/)) {
      if (text) previous.push(parseKey(text, "Every key in ATLAS_SECRET_KEY_PREVIOUS_FILE"));
    }
  }
  // An installation that moves its key out of the data directory still has tokens under the
  // generated one. It reads them until they are rotated, so that naming a key elsewhere does not
  // cost every stored token.
  if (source !== "data" && existsSync(KEY_PATH)) {
    try {
      previous.push(parseKey(readFileSync(KEY_PATH, "utf8"), KEY_PATH));
      warnings.push(
        `${KEY_PATH} is still there and only reads tokens encrypted before the key was moved. Run "npm run admin -- rotate-key", then delete it.`,
      );
    } catch {
      warnings.push(`${KEY_PATH} does not hold a key and is ignored; delete it.`);
    }
  }

  const keyId = idOf(current);
  const byId = new Map<string, Buffer>();
  for (const key of [...previous].reverse()) byId.set(idOf(key), key);
  byId.set(keyId, current);
  const all = [current, ...previous];

  const parts = (payload: string) => {
    const [format, id, body, ...rest] = payload.split(":");
    return body !== undefined && rest.length === 0 && format === FORMAT ? { id: id!, body } : null;
  };

  return {
    source,
    keyId,
    previous: byId.size - 1,
    warnings,
    encrypt: (plain) => `${FORMAT}:${keyId}:${seal(current, plain)}`,
    decrypt(payload) {
      const named = parts(payload);
      if (!named) {
        // From before key ids, or not a value of ours at all: authentication tells which key fits, if any.
        if (!payload.includes(":")) {
          for (const key of all) {
            try {
              return unseal(key, payload);
            } catch {
              // The next key.
            }
          }
        }
        throw new Error(UNREADABLE);
      }
      const key = byId.get(named.id);
      if (!key) {
        // The id is read from the database; it is repeated only when it looks like one.
        const which = /^[0-9a-f]{8}$/.test(named.id) ? ` (key ${named.id})` : "";
        throw new Error(`A stored access token was encrypted with a key that is not at hand${which}. Supply that key as ATLAS_SECRET_KEY_PREVIOUS, or add the connection again.`);
      }
      try {
        return unseal(key, named.body);
      } catch {
        // Node's own error says nothing of the value either; this one says what it means.
        throw new Error(UNREADABLE);
      }
    },
    isCurrent: (payload) => parts(payload)?.id === keyId,
  };
}

/** The keys of this process. They are read once: what named them is gone from the environment afterwards. */
export const keyring = openKeyring();
// An agent backend inherits the environment of the server, and what it reads is untrusted: the keys
// have no place there once they have been read.
delete process.env.ATLAS_SECRET_KEY;
delete process.env.ATLAS_SECRET_KEY_PREVIOUS;

export const encrypt = (plain: string): string => keyring.encrypt(plain);
export const decrypt = (payload: string): string => keyring.decrypt(payload);

// ---------------------------------------------------------------- rotation

export interface UnreadableToken {
  id: string;
  label: string;
  host: string;
}

/** The connections whose token no key at hand decrypts: the key was changed or lost, and the token has to be entered again. */
export function unreadableTokens(ring: Keyring = keyring): UnreadableToken[] {
  return connections.tokens().flatMap(({ tokenEnc, ...connection }) => {
    try {
      ring.decrypt(tokenEnc);
      return [];
    } catch {
      return [connection];
    }
  });
}

export interface Rotation {
  /** Tokens that are now under the key in use. */
  rewritten: number;
  /** Tokens that were under it already. */
  unchanged: number;
  /** Tokens that no key at hand decrypts; they are left exactly as they were. */
  unreadable: UnreadableToken[];
}

/**
 * Puts every stored token under the key in use, after which the keys before it are not needed.
 * All of it or nothing: a failure while writing leaves every token as it was.
 */
export function rotateTokens(ring: Keyring = keyring): Rotation {
  const result: Rotation = { rewritten: 0, unchanged: 0, unreadable: [] };
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const { tokenEnc, ...connection } of connections.tokens()) {
      if (ring.isCurrent(tokenEnc)) {
        result.unchanged++;
        continue;
      }
      let plain: string;
      try {
        plain = ring.decrypt(tokenEnc);
      } catch {
        result.unreadable.push(connection);
        continue;
      }
      connections.setTokenEnc(connection.id, ring.encrypt(plain));
      result.rewritten++;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return result;
}

/** What the server says about its keys when it starts. Nothing here is a key, a token or a stored value. */
export function keyNotes(ring: Keyring = keyring): string[] {
  const notes = [...ring.warnings];
  const stored = connections.tokens().length;
  if (ring.source === "data" && stored > 0) {
    notes.push(
      `Access tokens are encrypted with a key kept next to them (${KEY_PATH}): a copy of the data directory holds both. ` +
        'Keep the key elsewhere with ATLAS_SECRET_KEY_FILE or ATLAS_SECRET_KEY; see "Keys and rotation" in README.md.',
    );
  }
  const unreadable = unreadableTokens(ring);
  if (unreadable.length > 0) {
    notes.push(
      `${unreadable.length} of ${stored} connections have a token that the keys at hand do not decrypt (${unreadable.map((c) => `"${c.label}"`).join(", ")}). ` +
        "Supply the key they were encrypted with as ATLAS_SECRET_KEY_PREVIOUS, or add those connections again in Settings.",
    );
  }
  return notes;
}

/** How the key in use is named to whoever runs a command; never the key. */
export const keyInUse = (ring: Keyring = keyring) =>
  `${ring.keyId} (from ${ring.source === "environment" ? "ATLAS_SECRET_KEY" : ring.source === "file" ? "ATLAS_SECRET_KEY_FILE" : KEY_PATH})`;
