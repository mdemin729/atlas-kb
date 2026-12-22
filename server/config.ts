import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentBackendId } from "../shared/types.ts";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** All runtime state lives under one directory so it is easy to back up, move or wipe. */
export const DATA_DIR = path.resolve(process.env.ATLAS_DATA_DIR ?? path.join(ROOT, "data"));
/** Names this installation to a program that asks whether a server runs on its data directory, without telling where that is. */
export const INSTANCE_ID = createHash("sha256").update(DATA_DIR).digest("hex").slice(0, 16);
/** Generated knowledge bases: one folder of Markdown files per KB. */
export const KB_DIR = path.join(DATA_DIR, "kbs");
/** Local clones of source repositories (the agent reads from here). */
export const REPO_DIR = path.join(DATA_DIR, "repos");
/** Jobs write into a staging folder that replaces the KB folder only on success. */
export const STAGING_DIR = path.join(DATA_DIR, "staging");
export const DB_PATH = path.join(DATA_DIR, "atlas.db");
export const KEY_PATH = path.join(DATA_DIR, "secret.key");

export const PORT = Number(process.env.ATLAS_PORT ?? 4417);
export const HOST = process.env.ATLAS_HOST ?? "127.0.0.1";

/**
 * The secret another agent sends to the MCP endpoint as `Authorization: Bearer …`. Without one the
 * endpoint is open, which is acceptable only while the server listens on loopback: on any other
 * address the endpoint stays closed until a token is set.
 */
export const MCP_TOKEN = process.env.ATLAS_MCP_TOKEN?.trim() || undefined;

/**
 * The first administrator of an installation that is set up without anyone at a browser. Used once,
 * while there are no accounts; the password must be changed at the first sign-in.
 */
export const ADMIN_USER = process.env.ATLAS_ADMIN_USER?.trim() || undefined;
export const ADMIN_PASSWORD = process.env.ATLAS_ADMIN_PASSWORD || undefined;
// An agent backend inherits the environment of the server, and what it reads is untrusted. The
// password of an account has no place there, so it is taken out as soon as it has been read.
delete process.env.ATLAS_ADMIN_USER;
delete process.env.ATLAS_ADMIN_PASSWORD;
/** Marks the session cookie `Secure`. Set it when the app is reached over HTTPS (behind a proxy that ends TLS). */
export const SECURE_COOKIES = process.env.ATLAS_SECURE_COOKIES === "1";

/** How many questions one address may ask in an hour without signing in; 0 switches the limit off. */
export const GUEST_QUESTIONS_PER_HOUR = nonNegative(process.env.ATLAS_GUEST_QUESTIONS_PER_HOUR, 20);

/**
 * The agent backend of an installation where none was chosen in Settings. A choice saved in Settings
 * wins, so this decides only what a new installation starts with.
 */
export const BACKEND = knownBackend(process.env.ATLAS_BACKEND);

/** Optional path to a specific Claude Code binary; by default the Agent SDK uses the one it ships with. */
export const CLAUDE_PATH = process.env.ATLAS_CLAUDE_PATH || undefined;
/** The OpenCode executable; it is not bundled, so by default it is looked up on PATH. */
export const OPENCODE_PATH = process.env.ATLAS_OPENCODE_PATH || "opencode";
/**
 * Directory OpenCode sessions start in. It must stay empty and must not be inside a git repository,
 * because OpenCode treats the whole enclosing repository as its own. Defaults to a folder under the OS temp directory.
 */
export const OPENCODE_WORKDIR = process.env.ATLAS_OPENCODE_WORKDIR ? path.resolve(process.env.ATLAS_OPENCODE_WORKDIR) : undefined;
/** The model the Google ADK backend uses when none is chosen in Settings. ADK cannot be asked for a list or a default. */
export const ADK_MODEL = process.env.ATLAS_ADK_MODEL?.trim() || undefined;
/**
 * How many tokens a conversation of the Google ADK backend may reach before its oldest file content
 * is removed from it (see agents/adk-context.ts); 0 switches the limit off. The default stays clear
 * of the 200,000 tokens above which some models cost more per token.
 */
export const ADK_CONTEXT_TOKENS = nonNegative(process.env.ATLAS_ADK_CONTEXT_TOKENS, 150_000);

function knownBackend(value: string | undefined): AgentBackendId {
  const id = value?.trim() || "claude";
  if (id === "claude" || id === "opencode" || id === "adk") return id;
  throw new Error(`ATLAS_BACKEND is "${id}": it must be claude, opencode or adk`);
}

function nonNegative(value: string | undefined, fallback: number): number {
  const number = Number(value?.trim() || NaN);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback;
}

for (const dir of [DATA_DIR, KB_DIR, REPO_DIR, STAGING_DIR]) mkdirSync(dir, { recursive: true });
