import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { KEY_PATH } from "./config.ts";

// Access tokens are encrypted at rest with AES-256-GCM. The key comes from
// ATLAS_SECRET_KEY (base64, 32 bytes) or from a key file generated on first run.
// This protects a copied/backed-up database; a production deployment would keep
// the key in an OS keychain or a KMS instead of next to the data.

function loadKey(): Buffer {
  const fromEnv = process.env.ATLAS_SECRET_KEY;
  if (fromEnv) {
    const key = Buffer.from(fromEnv, "base64");
    if (key.length !== 32) throw new Error("ATLAS_SECRET_KEY must be 32 bytes, base64-encoded");
    return key;
  }
  if (existsSync(KEY_PATH)) return Buffer.from(readFileSync(KEY_PATH, "utf8").trim(), "base64");
  const key = randomBytes(32);
  writeFileSync(KEY_PATH, key.toString("base64"), { mode: 0o600 });
  return key;
}

const key = loadKey();

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decrypt(payload: string): string {
  const raw = Buffer.from(payload, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}
