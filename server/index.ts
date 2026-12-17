import { execFile } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { DEFAULT_TEMPLATE, TEMPLATE_IDS } from "../shared/templates.ts";
import type { AgentPurpose, AskModels, Chat, Kb, KbDetail, KbSourceRef, RemoteRepo, SystemInfo, User } from "../shared/types.ts";
import { formRefusal, pageRefusal } from "./access.ts";
import { activeBackendId, BACKEND_IDS, checkAgent, describeProvider, listBackends, listModels, notReady } from "./agent.ts";
import {
  cookieOptions, endSession, endSessionsOf, GUEST_CHAT_MS, GUEST_COOKIE, guestCookieOptions, guestToken, hashPassword, newGuest, passwordInput, prepareSetup, SESSION_COOKIE, sessionToken, setupMode, setupRefusal,
  signIn, startSession, temporaryPassword, USERNAME, verifyPassword,
} from "./auth.ts";
import { answer, answeringBackend, isChatBusy, removeChat, stopAnswer, updateChat } from "./chat.ts";
import { DATA_DIR, GUEST_QUESTIONS_PER_HOUR, HOST, INSTANCE_ID, PORT, REPO_DIR, ROOT } from "./config.ts";
import { decrypt, encrypt, keyNotes } from "./crypto.ts";
import { chats, connections, getSettings, jobs, kbs, LastAdminError, saveSettings, users } from "./db.ts";
import { gitVersion } from "./git.ts";
import { cancel, enqueue, recordAgentOfOldJobs, resumeInterrupted, subscribe } from "./jobs.ts";
import { readCoverage } from "./coverage.ts";
import { kbDir, listPages, readPage, removeKbFiles, writeCatalog } from "./kb.ts";
import { handleMcp } from "./mcp.ts";
import { rateLimiter } from "./limits.ts";
import { can, chatOwner, describe, mayAskWith, ownsChat, principal, refusal, type Action, type Principal } from "./policy.ts";
import { detectProvider, forgetRepoCache, listRepos, parseRepoUrl, whoAmI } from "./providers.ts";
import { removeKbIndex, syncIndex } from "./search.ts";
import { AREAS, beat, BEAT_SECONDS, guestVisitor, record, startTelemetry, stopTelemetry, telemetryOn } from "./telemetry.ts";

/** The routes. A test asks them with `app.request`; only the server process listens on a port. */
export const app = new Hono();

type HttpStatus = 400 | 401 | 403 | 404 | 409 | 415 | 429;

class HttpError extends Error {
  status: HttpStatus;
  constructor(status: HttpStatus, message: string) {
    super(message);
    this.status = status;
  }
}

/** Refuses work the agent could not do, before anything is created or cloned for it. */
function requireAgent(purpose: AgentPurpose, ownModel?: string | null) {
  const reason = notReady(purpose, ownModel);
  if (reason) throw new HttpError(409, reason);
}

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  if (err instanceof z.ZodError) return c.json({ error: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
  console.error(err);
  return c.json({ error: err.message || "Internal error" }, 500);
});

// The API is for the app's own page and for programs. Another web page must not reach it through a
// visitor's browser, neither to read (the wikis, the chats) nor to change anything (start a job that
// costs usage, add a repository): a session cookie would otherwise act for whoever is signed in.
// Who the caller is and what they may do comes after this, route by route (`may`).
app.use("/api/*", async (c, next) => {
  const refused = pageRefusal(c.req.raw) ?? formRefusal(c.req.raw);
  if (refused) return c.json({ error: refused.message }, refused.status);
  await next();
});

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "kb";

function uniqueId(...candidates: string[]): string {
  for (const candidate of candidates) {
    const id = slugify(candidate);
    if (!kbs.exists(id)) return id;
  }
  const base = slugify(candidates[candidates.length - 1]);
  for (let n = 2; ; n++) if (!kbs.exists(`${base}-${n}`)) return `${base}-${n}`;
}

/** How many knowledge bases one system can be composed from. */
const MAX_SOURCES = 60;

const run = (cmd: string, args: string[]) =>
  new Promise<string | null>((resolve) =>
    execFile(cmd, args, { timeout: 15_000, windowsHide: true }, (err, stdout) => resolve(err ? null : stdout.trim())),
  );

// ------------------------------------------------------------------ access

/** Refuses the request unless the caller may do the action; hands back who the caller is. */
function allow(c: Context, action: Action): Principal {
  const who = principal(c.req.raw);
  const refused = refusal(who, action);
  if (refused) throw new HttpError(refused.status, refused.message);
  return who;
}

/**
 * What a route asks of its caller. Every route under /api names one, in its own line, except the
 * ones of /api/auth that a caller needs before they are anyone; test/roles.test.ts looks for a route without.
 */
const may =
  (action: Action): MiddlewareHandler =>
  async (c, next) => {
    allow(c, action);
    await next();
  };

/**
 * The address a request comes from, for counting what one caller does. It is the address of the
 * connection: behind a proxy that is the proxy's, and all its visitors are counted as one. A header
 * that names another address is not believed, because anyone can send one.
 */
function callerAddress(c: Context): string {
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown"; // asked without a connection, as a test does
  }
}

/** Sign-in attempts of one address, whatever names it tries; the delay per name is in auth.ts. */
export const signInLimit = rateLimiter(20, 60_000);
/** Questions of guests from one address. Answers cost usage, and a guest is nobody in particular. */
export const guestQuestionLimit = rateLimiter(GUEST_QUESTIONS_PER_HOUR, 3600_000);
/** Chats a guest's address may start: no more than it may ask questions, since a chat is for asking one. */
export const guestChatLimit = rateLimiter(GUEST_QUESTIONS_PER_HOUR, 3600_000);

/** The account behind a caller, to record who made something; null for a guest and without accounts. */
const accountOf = (c: Context): string | null => {
  const who = principal(c.req.raw);
  return who.kind === "user" ? who.user.id : null;
};

/**
 * A knowledge base as its readers get it. What it is made with is for those who make it: which
 * connection reaches the repository, what the user told the agent, and the text of an error,
 * which may name hosts and paths of the server. A reader learns that the last job failed.
 */
function shown<T extends Kb>(c: Context, kb: T): T {
  if (can(principal(c.req.raw), "kb.manage")) return kb;
  return { ...kb, connectionId: null, context: null, focus: null, lastError: kb.lastError ? "The last job failed." : null };
}

/** A guest's cookie lasts as long as their chats do, counted from the last time they used one. */
function keepGuestCookie(c: Context) {
  const token = guestToken(c.req.raw);
  if (token && principal(c.req.raw).kind === "guest") setCookie(c, GUEST_COOKIE, token, guestCookieOptions);
}
/** A guest's question is shorter than one of an account: 8000 characters are a document to work through. */
const MAX_GUEST_QUESTION = 2000;

function tooMany(c: Context, wait: number, message: string): never {
  c.header("Retry-After", String(wait));
  throw new HttpError(429, message);
}

/**
 * A chat's own model and effort are a way to spend more on an answer, so choosing each is a right of
 * its own, and the model is one the caller may choose.
 */
function allowModelChoice(c: Context, choice: { model?: string | null; effort?: string | null }) {
  const who = principal(c.req.raw);
  if (choice.effort && !can(who, "ask.effort")) throw new HttpError(403, "Your role answers with the effort of Settings.");
  if (!choice.model || mayAskWith(who, choice.model)) return;
  throw new HttpError(403, can(who, "ask.model") ? "This model is not among the ones a chat may choose here." : "Your role answers with the model of Settings.");
}

/** Says that a server is here and which installation it serves, without naming a path: a backup asks before it restores. */
app.get("/api/health", (c) => c.json({ ok: true, instance: INSTANCE_ID }));

const signedIn = (c: Context, user: User) => {
  setCookie(c, SESSION_COOKIE, startSession(user.id), cookieOptions);
  return c.json(describe({ kind: "user", user }));
};

const usernameInput = z.string().trim().toLowerCase().regex(USERNAME, "2 to 40 characters: letters, digits, dot, dash and underscore, starting with a letter or a digit");
const passwordField = z.string().superRefine((value, ctx) => {
  const problem = passwordInput(value);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});
const displayNameInput = z.string().trim().min(1).max(80);
const roleInput = z.enum(["member", "editor", "admin"]);

/** Who the server takes the caller for, and whether the first administrator is still to be made. */
app.get("/api/auth/me", (c) => c.json(describe(principal(c.req.raw))));

/** Makes the first administrator and signs them in. Possible only while there are no accounts. */
app.post("/api/auth/setup", async (c) => {
  const input = z.object({ username: usernameInput, password: passwordField, token: z.string().max(200).optional() }).parse(await c.req.json());
  const refused = setupRefusal(input.token);
  if (refused) throw new HttpError(403, refused);
  const passwordHash = await hashPassword(input.password);
  // The hash was awaited, and another setup may have finished meanwhile. From the check to the new row nothing is awaited.
  if (setupMode() === null) throw new HttpError(403, "This installation already has an administrator.");
  const user = users.create({ username: input.username, role: "admin", passwordHash, mustChangePassword: false });
  return signedIn(c, user);
});

app.post("/api/auth/login", async (c) => {
  const { username, password } = z.object({ username: z.string().max(200), password: z.string().max(2000) }).parse(await c.req.json());
  const wait = signInLimit.take(callerAddress(c));
  if (wait > 0) record.signIn("limited");
  if (wait > 0) tooMany(c, wait, "Too many attempts. Try again later.");
  const result = await signIn(username, password);
  record.signIn(result.ok ? "success" : result.retryAfter > 0 ? "limited" : "failure");
  if (!result.ok && result.retryAfter > 0) tooMany(c, result.retryAfter, "Too many attempts. Try again later.");
  if (!result.ok) throw new HttpError(401, "Wrong username or password.");
  return signedIn(c, result.user);
});

/** Ends the session of this browser; with `everywhere`, every session of the account. */
app.post("/api/auth/logout", async (c) => {
  const { everywhere } = z.object({ everywhere: z.boolean().default(false) }).parse(await c.req.json().catch(() => ({})));
  const who = principal(c.req.raw);
  if (everywhere && who.kind === "user") endSessionsOf(who.user.id);
  endSession(sessionToken(c.req.raw));
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

/** Changes one's own password. Every other browser of the account is signed out. */
app.post("/api/auth/password", async (c) => {
  const who = allow(c, "account");
  if (who.kind !== "user") throw new HttpError(403, "There is no account to change the password of.");
  const { current, password } = z.object({ current: z.string().max(2000), password: passwordField }).parse(await c.req.json());
  const stored = users.passwordHash(who.user.id);
  if (!stored || !(await verifyPassword(current, stored))) throw new HttpError(400, "The current password is wrong.");
  if (current === password) throw new HttpError(400, "The new password is the same as the current one.");
  users.setPassword(who.user.id, await hashPassword(password), false);
  endSessionsOf(who.user.id, sessionToken(c.req.raw));
  return c.json(describe({ kind: "user", user: users.get(who.user.id)! }));
});

app.get("/api/users", may("users.manage"), (c) => {
  return c.json(users.list());
});

/** Creates an account with a temporary password, which is in this answer and nowhere afterwards. */
app.post("/api/users", may("users.manage"), async (c) => {
  const input = z.object({ username: usernameInput, displayName: displayNameInput.optional(), role: roleInput }).parse(await c.req.json());
  if (users.credentials(input.username)) throw new HttpError(409, "This username is taken.");
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  // Asked again: the hash was awaited, and the same name may have been added meanwhile. From here to the new row nothing is awaited.
  if (users.credentials(input.username)) throw new HttpError(409, "This username is taken.");
  const user = users.create({ ...input, passwordHash, mustChangePassword: true });
  return c.json({ user, temporaryPassword: password }, 201);
});

/** Changes a role, a name, or whether the account may sign in. A changed role or a disabled account signs it out. */
app.patch("/api/users/:id", may("users.manage"), async (c) => {
  const patch = z.object({ role: roleInput, displayName: displayNameInput, disabled: z.boolean() }).partial().parse(await c.req.json());
  const before = users.get(c.req.param("id"));
  if (!before) throw new HttpError(404, "User not found");
  let after: User;
  try {
    after = users.update(before.id, patch)!;
  } catch (e) {
    if (e instanceof LastAdminError) throw new HttpError(409, e.message);
    throw e;
  }
  if (after.role !== before.role || (after.disabledAt && !before.disabledAt)) endSessionsOf(after.id);
  return c.json(after);
});

/** Replaces a password with a temporary one and signs the account out everywhere. */
app.post("/api/users/:id/reset-password", may("users.manage"), async (c) => {
  const user = users.get(c.req.param("id"));
  if (!user) throw new HttpError(404, "User not found");
  const password = temporaryPassword();
  users.setPassword(user.id, await hashPassword(password), true);
  endSessionsOf(user.id);
  return c.json({ user: users.get(user.id), temporaryPassword: password });
});

// ------------------------------------------------------------------ system

app.get("/api/system", may("agent.read"), async (c) => {
  const [git, gh, backends, provider] = await Promise.all([gitVersion(), run("gh", ["--version"]), listBackends(), describeProvider()]);
  const info: SystemInfo = {
    backend: activeBackendId(),
    backends,
    gitVersion: git,
    ghCliAvailable: !!gh,
    // Where the data is on the server is for its administrator.
    dataDir: can(principal(c.req.raw), "system.read") ? DATA_DIR : "",
    provider,
  };
  return c.json(info);
});

/** Checks the model and effort of one purpose; without a body, the ones that write the knowledge bases. */
app.post("/api/system/agent-check", may("settings.manage"), async (c) => {
  const { purpose } = z.object({ purpose: z.enum(["kb", "ask"]).default("kb") }).parse(await c.req.json().catch(() => ({})));
  return c.json(await checkAgent(purpose));
});

/** `?refresh=1` asks the backend again instead of answering from what it remembers. */
app.get("/api/models", may("agent.read"), async (c) => {
  const refresh = c.req.query("refresh") === "1";
  // Asking the provider again is the administrator's, as the choice of a model is.
  if (refresh) allow(c, "settings.manage");
  return c.json(await listModels(refresh));
});

/**
 * What the model picker of Ask offers the caller: the models Settings list for a chat, by the names
 * the backend has for them. It is for those who see neither Settings nor the backend's whole list,
 * and it asks the backend for nothing on behalf of a caller who has no choice.
 */
app.get("/api/ask/models", may("ask"), async (c) => {
  const none: AskModels = { models: [], defaultModel: null };
  if (!can(principal(c.req.raw), "ask.model")) return c.json(none);
  const { askModel, askModels } = getSettings();
  const list = await listModels();
  const known = (value: string) => list.models.find((model) => model.value.toLowerCase() === value.toLowerCase());
  const offered: AskModels = {
    models: askModels.map((value) => {
      const model = known(value);
      return { value, label: model?.label ?? value, description: model?.description ?? "", resolved: model?.resolved ?? null };
    }),
    defaultModel: askModel ? (known(askModel)?.label ?? askModel) : list.defaultModel,
  };
  return c.json(offered);
});

app.get("/api/settings", may("agent.read"), (c) => c.json(getSettings()));

/** An effort level in a backend's own words ("high", "xhigh", …); an empty string is the model's own default. */
const effortLevel = z
  .string()
  .trim()
  .max(40)
  .regex(/^[a-z0-9_-]*$/i);

app.put("/api/settings", may("settings.manage"), async (c) => {
  const patch = z
    .object({
      backend: z.enum(BACKEND_IDS),
      model: z.string().trim().max(100),
      effort: effortLevel,
      askModel: z.string().trim().max(100),
      askEffort: effortLevel,
      askModels: z
        .array(z.string().trim().min(1).max(100))
        .max(50)
        .transform((models) => [...new Set(models)]),
      askModelChoice: z.enum(["editors", "members", "everyone"]),
      maxConcurrentJobs: z.number().int().min(1).max(8),
      guestAccess: z.enum(["off", "read", "ask"]),
      codeAccess: z.enum(["off", "members", "everyone"]),
    })
    .partial()
    .parse(await c.req.json());
  return c.json(saveSettings(patch));
});

// ------------------------------------------------------------- connections

app.get("/api/connections", may("connections.list"), (c) => c.json(connections.list()));

const connectionInput = z.object({
  provider: z.enum(["github", "gitlab"]),
  host: z.string().trim().optional(),
  token: z.string().trim().min(8),
  label: z.string().trim().max(80).optional(),
});

async function addConnection(input: z.infer<typeof connectionInput>) {
  const host = (input.host || (input.provider === "github" ? "github.com" : "gitlab.com"))
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
  // The token is verified against the API before it is stored.
  const username = await whoAmI(input.provider, host, input.token);
  return connections.create({
    provider: input.provider,
    host,
    label: input.label || `${username} @ ${host}`,
    username,
    tokenEnc: encrypt(input.token),
    tokenHint: input.token.slice(-4),
  });
}

app.post("/api/connections", may("connections.manage"), async (c) => {
  const input = connectionInput.parse(await c.req.json());
  try {
    return c.json(await addConnection(input), 201);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
});

/** Convenience for a local setup: reuse the token the GitHub CLI is already logged in with. */
app.post("/api/connections/import-gh", may("connections.manage"), async (c) => {
  const { host } = z.object({ host: z.string().trim().optional() }).parse(await c.req.json().catch(() => ({})));
  const token = await run("gh", ["auth", "token", ...(host ? ["--hostname", host] : [])]);
  if (!token) throw new HttpError(400, "GitHub CLI is not installed or not logged in (run `gh auth login`).");
  try {
    return c.json(await addConnection({ provider: "github", host, token, label: undefined }), 201);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
});

app.delete("/api/connections/:id", may("connections.manage"), (c) => {
  connections.remove(c.req.param("id"));
  forgetRepoCache(c.req.param("id"));
  return c.json({ ok: true });
});

app.get("/api/connections/:id/repos", may("connections.list"), async (c) => {
  const conn = connections.get(c.req.param("id"));
  const tokenEnc = conn && connections.tokenEnc(conn.id);
  if (!conn || !tokenEnc) throw new HttpError(404, "Connection not found");
  const page = Math.max(1, Number(c.req.query("page") ?? 1));
  try {
    const result = await listRepos(conn, decrypt(tokenEnc), c.req.query("search") ?? "", page);
    const repos: RemoteRepo[] = result.repos.map((r) => ({ ...r, kbId: kbs.findByRepoUrl(r.url)?.id }));
    return c.json({ repos, hasMore: result.hasMore });
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
});

// --------------------------------------------------------------------- kbs

app.get("/api/kbs", may("kb.read"), (c) => c.json(kbs.list().map((kb) => shown(c, kb))));

// What the user tells the agent about a knowledge base, in their own words. Both end up in a prompt,
// so they are bounded.
const contextInput = z.string().trim().max(600);
const focusInput = z.string().trim().max(1000);
/** How thoroughly a repository is written up; the thorough depth costs many times the usage, so it is never a default. */
const depthInput = z.enum(["overview", "thorough"]);

/** Adds one or many repositories; each gets a knowledge base and a generation job in the queue. */
app.post("/api/kbs/repos", may("kb.manage"), async (c) => {
  const input = z
    .object({
      repos: z
        .array(
          z.object({
            url: z.string().min(3),
            connectionId: z.string().nullish(),
            branch: z.string().trim().nullish(),
            context: contextInput.nullish(),
            focus: focusInput.nullish(),
            depth: depthInput.optional(),
          }),
        )
        .min(1)
        .max(200),
    })
    .parse(await c.req.json());
  requireAgent("kb");
  const created: string[] = [];
  const skipped: { url: string; reason: string }[] = [];
  for (const item of input.repos) {
    let parsed;
    try {
      parsed = parseRepoUrl(item.url);
    } catch (e) {
      skipped.push({ url: item.url, reason: (e as Error).message });
      continue;
    }
    const existing = kbs.findByRepoUrl(parsed.url);
    if (existing) {
      skipped.push({ url: parsed.url, reason: "A knowledge base for this repository already exists" });
      continue;
    }
    const conn = connections.forHost(parsed.host, item.connectionId);
    const kb = kbs.create({
      id: uniqueId(parsed.name, parsed.path),
      kind: "repo",
      title: parsed.name,
      repoUrl: parsed.url,
      provider: detectProvider(parsed.host, conn),
      connectionId: conn?.id ?? null,
      branch: item.branch || null,
      context: item.context || null,
      focus: item.focus || null,
      depth: item.depth,
      ownerId: accountOf(c),
    });
    record.kbCreated("repo", kb.depth);
    enqueue(kb, "generate", accountOf(c));
    created.push(kb.id);
  }
  if (created.length === 0 && skipped.length > 0) throw new HttpError(400, skipped.map((s) => s.reason).join("; "));
  return c.json({ created, skipped }, 201);
});

const sourceIdsInput = z.array(z.string()).min(2).max(MAX_SOURCES);

/**
 * Resolves the sources of a system knowledge base. `systemId` is the system being edited:
 * it cannot be its own source, directly or through another system that is built on it.
 * `generatedAt` is left empty; the compose job records the version of each source it read.
 */
function resolveSources(sourceIds: string[], systemId?: string): KbSourceRef[] {
  const all = new Map(kbs.list().map((kb) => [kb.id, kb]));
  const buildsOn = (id: string, target: string, seen = new Set<string>()): boolean => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (all.get(id)?.sources ?? []).some((s) => buildsOn(s.id, target, seen));
  };
  return [...new Set(sourceIds)].map((id) => {
    const source = all.get(id);
    if (!source) throw new HttpError(400, `Unknown knowledge base: ${id}`);
    if (source.pageCount === 0) throw new HttpError(400, `"${source.title}" has no pages yet; wait until it is generated.`);
    if (systemId && buildsOn(id, systemId)) {
      throw new HttpError(400, `"${source.title}" is built on this system, so it cannot be one of its sources.`);
    }
    return { id, title: source.title, kind: source.kind, generatedAt: null, commitSha: source.commitSha };
  });
}

/** Creates a system-level knowledge base composed from existing ones. */
app.post("/api/kbs/systems", may("kb.manage"), async (c) => {
  const input = z
    .object({
      title: z.string().trim().min(2).max(80),
      description: contextInput.optional(),
      focus: focusInput.optional(),
      template: z.enum(TEMPLATE_IDS).default(DEFAULT_TEMPLATE),
      sourceIds: sourceIdsInput,
    })
    .parse(await c.req.json());
  requireAgent("kb");
  const kb = kbs.create({
    id: uniqueId(input.title, `${input.title}-system`),
    kind: "system",
    title: input.title,
    // The user's text is what a card shows until there are pages, and what the agent is told for good.
    description: input.description ?? "",
    context: input.description ?? "",
    focus: input.focus || null,
    template: input.template,
    sources: resolveSources(input.sourceIds),
    ownerId: accountOf(c),
  });
  record.kbCreated("system", kb.depth);
  const job = enqueue(kb, "compose", accountOf(c));
  return c.json({ id: kb.id, jobId: job.id }, 201);
});

app.get("/api/kbs/:id", may("kb.read"), async (c) => {
  const kb = kbs.get(c.req.param("id"));
  if (!kb) throw new HttpError(404, "Knowledge base not found");
  const detail: KbDetail = {
    ...kb,
    pages: await listPages(kbDir(kb.id)),
    usedBy: kbs.usedBy(kb.id),
    coverage: kb.kind === "repo" && kb.pageCount > 0 ? await readCoverage(kbDir(kb.id)) : null,
  };
  return c.json(shown(c, detail));
});

app.get("/api/kbs/:id/page", may("kb.read"), async (c) => {
  // Through the knowledge base, not straight to its folder: what may be read is decided by what it is.
  const kb = kbs.get(c.req.param("id"));
  const page = kb && (await readPage(kb.id, c.req.query("path") ?? "index.md"));
  if (!page) throw new HttpError(404, "Page not found");
  return c.json(page);
});

app.post("/api/kbs/:id/refresh", may("kb.manage"), async (c) => {
  const kb = kbs.get(c.req.param("id"));
  if (!kb) throw new HttpError(404, "Knowledge base not found");
  // A system can change what it is composed from and which template it follows; either way it is recomposed.
  const { mode, sourceIds, template, focus, context } = z
    .object({
      // `deepen` is for a repository: an update that also holds the pages to the count of its source.
      mode: z.enum(["update", "regenerate", "deepen"]).default("update"),
      sourceIds: sourceIdsInput.optional(),
      template: z.enum(TEMPLATE_IDS).optional(),
      focus: focusInput.optional(),
      context: contextInput.optional(),
    })
    .parse(await c.req.json().catch(() => ({})));
  requireAgent("kb");
  if (kb.kind === "system") {
    if (kb.activeJobId) throw new HttpError(409, "A job is already running for this knowledge base.");
    kbs.update(kb.id, {
      ...(sourceIds ? { sources: resolveSources(sourceIds, kb.id) } : {}),
      ...(template ? { template } : {}),
      ...(focus !== undefined ? { focus: focus || null } : {}),
      // An empty text is kept as empty, not as "never said": see `Kb.context`. The card follows what
      // the user says the system is; with nothing said, it is left to the summary of the new index page.
      ...(context !== undefined && context !== kb.context ? { context, description: context } : {}),
    });
    return c.json(enqueue(kbs.get(kb.id)!, "compose", accountOf(c)));
  }
  // `enqueue` hands back a job that is already there, which would look like a new one to the caller.
  if (kb.activeJobId) throw new HttpError(409, "A job is already running for this knowledge base.");
  return c.json(enqueue(kb, mode === "regenerate" ? "generate" : mode, accountOf(c)));
});

/**
 * Stores what the user tells the agent about a knowledge base, and starts nothing: writing the pages
 * again costs usage, so that is asked for separately. The next job reads what is stored here.
 */
app.patch("/api/kbs/:id", may("kb.manage"), async (c) => {
  const kb = kbs.get(c.req.param("id"));
  if (!kb) throw new HttpError(404, "Knowledge base not found");
  const { context, focus, depth } = z
    .object({ context: contextInput.optional(), focus: focusInput.optional(), depth: depthInput.optional() })
    .parse(await c.req.json().catch(() => ({})));
  kbs.update(kb.id, {
    ...(context !== undefined ? { context: context || null } : {}),
    ...(focus !== undefined ? { focus: focus || null } : {}),
    ...(depth && kb.kind === "repo" ? { depth } : {}),
  });
  return c.json(kbs.get(kb.id));
});

app.delete("/api/kbs/:id", may("kb.manage"), async (c) => {
  const kb = kbs.get(c.req.param("id"));
  if (!kb) throw new HttpError(404, "Knowledge base not found");
  if (kb.activeJobId) throw new HttpError(409, "A job is running for this knowledge base. Cancel it first.");
  kbs.remove(kb.id);
  record.kbDeleted(kb.kind);
  await removeKbFiles(kb.id);
  removeKbIndex(kb.id);
  await rm(path.join(REPO_DIR, kb.id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  await writeCatalog();
  return c.json({ ok: true });
});

// -------------------------------------------------------------------- jobs

app.get("/api/jobs", may("jobs.read"), (c) => c.json(jobs.list()));

app.get("/api/jobs/:id", may("jobs.read"), (c) => {
  const job = jobs.get(c.req.param("id"));
  if (!job) throw new HttpError(404, "Job not found");
  return c.json({ ...job, events: jobs.events(job.id) });
});

app.post("/api/jobs/:id/cancel", may("kb.manage"), (c) => c.json({ ok: cancel(c.req.param("id")) }));

/** Live progress: replays the stored log, then streams new events until the job ends. */
app.get("/api/jobs/:id/events", may("jobs.read"), (c) => {
  const jobId = c.req.param("id");
  if (!jobs.get(jobId)) throw new HttpError(404, "Job not found");
  // EventSource resends the id of the last event it saw when it reconnects.
  let lastSeq = Number(c.req.header("Last-Event-ID") ?? c.req.query("after") ?? 0) || 0;
  return streamSSE(c, async (stream) => {
    let closed = false;
    const pending: Parameters<Parameters<typeof subscribe>[1]>[0][] = [];
    let wake: (() => void) | null = null;
    const unsubscribe = subscribe(jobId, (event) => {
      pending.push(event);
      wake?.();
    });
    stream.onAbort(() => {
      closed = true;
      wake?.();
    });
    try {
      for (const event of jobs.events(jobId, lastSeq)) {
        lastSeq = event.seq;
        await stream.writeSSE({ id: String(event.seq), data: JSON.stringify(event) });
      }
      while (!closed) {
        while (pending.length > 0) {
          const event = pending.shift()!;
          if (event.seq <= lastSeq) continue;
          lastSeq = event.seq;
          await stream.writeSSE({ id: String(event.seq), data: JSON.stringify(event) });
        }
        const status = jobs.get(jobId)?.status;
        if (status !== "queued" && status !== "running") {
          await stream.writeSSE({ event: "end", data: JSON.stringify({ status }) });
          break;
        }
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, 15_000);
        });
        wake = null;
        if (!closed && pending.length === 0) await stream.writeSSE({ event: "ping", data: "{}" });
      }
    } finally {
      unsubscribe();
    }
  });
});

// ------------------------------------------------------------------- chats

/** The caller's chat of this id. Another's chat is answered like one that does not exist. */
function ownChat(c: Context, id: string): Chat {
  const chat = chats.get(id);
  const owner = chat && chats.owner(id);
  if (!chat || !owner || !ownsChat(chatOwner(principal(c.req.raw), c.req.raw), owner)) throw new HttpError(404, "Chat not found");
  return chat;
}

app.get("/api/chats", may("ask"), (c) => {
  // Nobody comes back for a guest's chat once its cookie is gone; they are cleared when chats are asked for.
  for (const id of chats.guestChatsUnusedSince(new Date(Date.now() - GUEST_CHAT_MS).toISOString())) removeChat(id);
  return c.json(chats.list(chatOwner(principal(c.req.raw), c.req.raw)));
});

/** A chat's own model: an alias or id, or null (also an empty string) to follow what Settings have for Ask. */
const chatModel = z
  .string()
  .trim()
  .max(100)
  .nullable()
  .transform((value) => value || null);

/** A chat's own effort level, or null (also an empty string) to follow what Settings have for Ask. */
const chatEffort = effortLevel.nullable().transform((value) => value || null);

app.post("/api/chats", may("ask"), async (c) => {
  const { scope, model, effort } = z
    .object({ scope: z.array(z.string()).default([]), model: chatModel.default(null), effort: chatEffort.default(null) })
    .parse(await c.req.json().catch(() => ({})));
  allowModelChoice(c, { model, effort });
  let owner = chatOwner(principal(c.req.raw), c.req.raw);
  if (owner && !owner.ownerId) {
    const wait = guestChatLimit.take(callerAddress(c));
    if (wait > 0) tooMany(c, wait, "Too many chats from this address. Sign in, or try again later.");
    keepGuestCookie(c);
  }
  if (owner && !owner.ownerId && !owner.guestId) {
    // A guest's first chat: from now on the browser carries what its chats are found by.
    const guest = newGuest();
    setCookie(c, GUEST_COOKIE, guest.token, guestCookieOptions);
    owner = { ownerId: null, guestId: guest.id };
  }
  record.chatCreated(principal(c.req.raw).kind);
  return c.json(chats.create(scope, model, activeBackendId(), effort, owner), 201);
});

app.get("/api/chats/:id", may("ask"), (c) => {
  const chat = ownChat(c, c.req.param("id"));
  return c.json({ ...chat, messages: chats.messages(chat.id), busy: isChatBusy(chat.id) });
});

app.patch("/api/chats/:id", may("ask"), async (c) => {
  const patch = z
    .object({
      scope: z.array(z.string()).optional(),
      title: z.string().trim().min(1).max(120).optional(),
      model: chatModel.optional(),
      effort: chatEffort.optional(),
    })
    .parse(await c.req.json());
  allowModelChoice(c, patch);
  const id = ownChat(c, c.req.param("id")).id;
  // A model and an effort are in the words of the backend that is active when they are chosen, and
  // choosing one makes the chat that backend's. While an answer is being written, the chat belongs
  // to the backend that writes it (the row may still name the one before): a choice for that backend
  // is for the next question, and one for another backend would be dropped when the answer ends.
  const ofBackend = patch.model !== undefined || patch.effort !== undefined;
  const answering = answeringBackend(id);
  if (ofBackend && answering && answering !== activeBackendId()) {
    throw new HttpError(409, "This chat is being answered by another agent backend than the one chosen in Settings. Choose its model and effort when the answer is finished.");
  }
  updateChat(id, ofBackend ? { ...patch, backend: activeBackendId() } : patch);
  return c.json(chats.get(id));
});

app.delete("/api/chats/:id", may("ask"), (c) => {
  removeChat(ownChat(c, c.req.param("id")).id);
  return c.json({ ok: true });
});

/** Sends a question; the answer is streamed back as server-sent events on the same response. */
app.post("/api/chats/:id/messages", may("ask"), async (c) => {
  const chatId = c.req.param("id");
  const { text } = z.object({ text: z.string().trim().min(1).max(8000) }).parse(await c.req.json());
  const chat = ownChat(c, chatId);
  const who = principal(c.req.raw);
  if (who.kind === "guest" && text.length > MAX_GUEST_QUESTION) {
    throw new HttpError(400, `A question asked without signing in has at most ${MAX_GUEST_QUESTION} characters.`);
  }
  if (isChatBusy(chatId)) throw new HttpError(409, "An answer is already being prepared in this chat");
  // A chat keeps the model and effort chosen in it; they count only while its owner may choose them.
  // Asked again with every question: the list of models and the owner's role can change in between.
  const ownModel = !!chat.model && mayAskWith(who, chat.model);
  const ownEffort = can(who, "ask.effort");
  requireAgent("ask", ownModel ? chat.model : null);
  // Decided here, once: what the agent can read is fixed before it starts.
  const code = can(who, "code.read");
  // Counted last: a question that is refused for another reason costs nothing and uses up nothing.
  const wait = who.kind === "guest" ? guestQuestionLimit.take(callerAddress(c)) : 0;
  if (wait > 0) tooMany(c, wait, "Too many questions from this address. Sign in, or try again later.");
  keepGuestCookie(c);
  return streamSSE(c, async (stream) => {
    let open = true;
    // Leaving the page only stops the streaming; the answer is still finished and stored.
    stream.onAbort(() => {
      open = false;
    });
    await answer(
      chatId,
      text,
      (event) => {
        if (open) void stream.writeSSE({ data: JSON.stringify(event) }).catch(() => {});
      },
      { ownModel, ownEffort, code },
    ).catch((e) => {
      if (open) void stream.writeSSE({ data: JSON.stringify({ type: "error", message: (e as Error).message }) });
    });
    // Let queued writes flush before the stream closes.
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
});

app.post("/api/chats/:id/stop", may("ask"), (c) => c.json({ ok: stopAnswer(ownChat(c, c.req.param("id")).id) }));

// ---------------------------------------------------------------- activity

/** Signs of life of one address. A page sends two a minute and a few more as its visitor moves about; behind a proxy all visitors are one address. */
const beatLimit = rateLimiter(600, 60_000);

/**
 * The page says that it is in front of someone, and where they are: the time visitors spend, per
 * knowledge base, is counted from this (server/telemetry.ts). `beat` is 0 when nothing is counted
 * here, and the page stops saying so.
 */
app.post("/api/activity", may("kb.read"), async (c) => {
  if (!telemetryOn()) return c.json({ beat: 0 });
  const input = z
    .object({
      // The id a browser made up for itself; it tells guests apart, and an account does not need it.
      visitor: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
      area: z.enum(AREAS),
      kb: z.string().max(100).optional(),
      // The visitor has just opened a page, as opposed to still being on it.
      view: z.boolean().default(false),
    })
    .parse(await c.req.json());
  const answer = c.json({ beat: BEAT_SECONDS });
  if (beatLimit.take(callerAddress(c)) > 0) return answer;
  const who = principal(c.req.raw);
  if (who.kind === "guest" && !input.visitor) return answer;
  // Only a knowledge base that exists is counted, under the title it has here: nothing a page sends becomes a label.
  const kb = input.area === "wiki" && input.kb ? kbs.get(input.kb) : null;
  beat(
    { id: who.kind === "user" ? `u:${who.user.id}` : who.kind === "local" ? "local" : guestVisitor(input.visitor!), kind: who.kind },
    { area: input.area, kb: kb && { id: kb.id, title: kb.title }, view: input.view },
  );
  return answer;
});

// --------------------------------------------------------------------- mcp

/** The knowledge bases for other agents: search and read-only navigation over MCP (Streamable HTTP). */
app.all("/mcp", (c) => handleMcp(c.req.raw));

// ------------------------------------------------------------------ static

const dist = path.join(ROOT, "dist");
if (existsSync(dist)) {
  const root = path.relative(process.cwd(), dist) || ".";
  // Built assets have a content hash in their name; the page that points at them does not,
  // so it must be revalidated or a browser keeps showing the app from before a rebuild.
  app.use("/*", async (c, next) => {
    await next();
    if (!c.req.path.startsWith("/assets/") && !c.req.path.startsWith("/api/")) c.header("Cache-Control", "no-cache");
  });
  app.use("/*", serveStatic({ root }));
  // Client-side routes fall back to the SPA shell.
  app.get("*", async (c) => c.html(await readFile(path.join(dist, "index.html"), "utf8")));
}

/** Whether this file is what node was started with. Compared as the files they are: a drive letter or a link may be written two ways. */
function startedAsServer(): boolean {
  const real = (file: string) => {
    const resolved = realpathSync.native(file);
    return process.platform === "win32" ? resolved.toLowerCase() : resolved;
  };
  try {
    return !!process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

/** Starts the metrics before anything can happen that they count, and sends the last of them when the server is told to stop. */
async function withTelemetry(): Promise<void> {
  const started = await startTelemetry().catch((e) => {
    console.error("Telemetry could not start; the server runs without it:", e);
    return false;
  });
  if (!started) return;
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void stopTelemetry().finally(() => process.exit(0)));
}

// Not when a test loads this file for its routes.
if (startedAsServer()) {
  for (const note of keyNotes()) console.warn(note);
  await withTelemetry();
  // Jobs the previous server process left unfinished go on: queued ones wait their turn, interrupted ones start again.
  resumeInterrupted();
  recordAgentOfOldJobs();
  void writeCatalog();
  // Knowledge bases published before the search index existed, or while it was out of date, are indexed now.
  void syncIndex().catch((e) => console.error("Search index sync failed:", e));

  serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
    console.log(`Atlas API listening on http://${info.address}:${info.port}  (data: ${DATA_DIR})`);
    void prepareSetup().catch((e) => console.error("Could not prepare the first administrator:", e));
  });
}
