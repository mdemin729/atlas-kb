import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { User, UserRole } from "../shared/types.ts";
import { isLoopbackOnly } from "./access.ts";
import { ADMIN_PASSWORD, ADMIN_USER, HOST, SECURE_COOKIES } from "./config.ts";
import { sessions, users } from "./db.ts";

// Accounts: passwords, the sessions of signed-in browsers, and how the first administrator is made.
// Who may do what is not decided here but in policy.ts.

// --------------------------------------------------------------- passwords

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 256;

/** scrypt as OWASP recommends it: N = 2^17, r = 8, p = 1, which takes 128 MiB for each hash. */
const COST = { ln: 17, r: 8, p: 1 };
const KEY_LENGTH = 32;

// A hash takes memory and a moment of a thread; a burst of sign-ins waits its turn.
const MAX_HASHING = 4;
let hashing = 0;
const waiting: (() => void)[] = [];

async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (hashing >= MAX_HASHING) await new Promise<void>((resolve) => waiting.push(resolve));
  hashing++;
  try {
    return await work();
  } finally {
    hashing--;
    waiting.shift()?.();
  }
}

const derive = (password: string, salt: Buffer, cost: typeof COST) =>
  limited(
    () =>
      new Promise<Buffer>((resolve, reject) =>
        scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N: 2 ** cost.ln, r: cost.r, p: cost.p, maxmem: 256 * cost.r * 2 ** cost.ln }, (err, key) =>
          err ? reject(err) : resolve(key),
        ),
      ),
  );

const format = (cost: typeof COST) => `ln=${cost.ln},r=${cost.r},p=${cost.p}`;

/** A password as it is stored: the algorithm, its cost, the salt and the hash in one string, so that the cost can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return `scrypt$${format(COST)}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

function parseHash(stored: string): { cost: typeof COST; salt: Buffer; key: Buffer } | null {
  const [algorithm, params, salt, key] = stored.split("$");
  const match = /^ln=(\d{1,2}),r=(\d{1,2}),p=(\d)$/.exec(params ?? "");
  if (algorithm !== "scrypt" || !match || !salt || !key) return null;
  const cost = { ln: Number(match[1]), r: Number(match[2]), p: Number(match[3]) };
  // A hash is data (a restored backup brings its own), and data must not be able to ask for more
  // memory or time than a hash of this app takes: no cost above the one in use, and p of 2 at most,
  // which is the other set of parameters OWASP names.
  if (cost.ln < 10 || cost.ln > COST.ln || cost.r < 1 || cost.r > COST.r || cost.p < 1 || cost.p > 2) return null;
  return { cost, salt: Buffer.from(salt, "base64url"), key: Buffer.from(key, "base64url") };
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed || parsed.key.length !== KEY_LENGTH) return false;
  return timingSafeEqual(await derive(password, parsed.salt, parsed.cost), parsed.key);
}

/** Whether a stored hash was made with another cost than the one in use now. */
const outdated = (stored: string) => {
  const parsed = parseHash(stored);
  return !parsed || format(parsed.cost) !== format(COST);
};

/** What a username that does not exist is compared with, so that it takes as long as one that does. */
let decoy: Promise<string> | null = null;

export const passwordInput = (password: string): string | null =>
  password.length < MIN_PASSWORD_LENGTH
    ? `A password has at least ${MIN_PASSWORD_LENGTH} characters.`
    : password.length > MAX_PASSWORD_LENGTH
      ? `A password has at most ${MAX_PASSWORD_LENGTH} characters.`
      : null;

/** A password for a first sign-in: shown once, and replaced by the person it is for. */
export const temporaryPassword = () => randomBytes(12).toString("base64url");

export const USERNAME = /^[a-z0-9][a-z0-9._-]{1,39}$/;

// ---------------------------------------------------------------- sign-in

// Wrong passwords slow an account down, they do not lock it: a lock is a way to keep its owner out.
const FREE_FAILURES = 5;
const MAX_DELAY_MS = 15 * 60_000;
const MAX_TRACKED = 10_000;
const failures = new Map<string, { count: number; until: number }>();

/** How long, in seconds, a username has to wait before the next attempt; 0 when it does not. */
function waitFor(username: string): number {
  const entry = failures.get(username);
  return entry && entry.until > Date.now() ? Math.ceil((entry.until - Date.now()) / 1000) : 0;
}

function failed(username: string) {
  // Names nobody has are counted too, or the delay would tell which names exist. The list is bounded.
  if (failures.size >= MAX_TRACKED) for (const [name, entry] of failures) if (entry.until <= Date.now()) failures.delete(name);
  if (failures.size >= MAX_TRACKED) failures.clear();
  const count = (failures.get(username)?.count ?? 0) + 1;
  const delay = count < FREE_FAILURES ? 0 : Math.min(MAX_DELAY_MS, 1000 * 2 ** (count - FREE_FAILURES));
  failures.set(username, { count, until: Date.now() + delay });
}

/** For tests: forgets every failed attempt. */
export const forgetFailures = () => failures.clear();

export type SignIn = { ok: true; user: User } | { ok: false; retryAfter: number };

/**
 * Checks a username and a password. A wrong name, a wrong password and a disabled account are one
 * answer, and take the same time.
 */
export async function signIn(username: string, password: string): Promise<SignIn> {
  const name = username.trim().toLowerCase().slice(0, 64);
  const wait = waitFor(name);
  if (wait > 0) return { ok: false, retryAfter: wait };
  const found = users.credentials(name);
  const stored = found?.passwordHash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex"))));
  const matches = password.length <= MAX_PASSWORD_LENGTH && (await verifyPassword(password, stored));
  if (!found || !found.passwordHash || !matches || found.user.disabledAt) {
    failed(name);
    return { ok: false, retryAfter: 0 };
  }
  failures.delete(name);
  if (outdated(found.passwordHash)) users.setPassword(found.user.id, await hashPassword(password), found.user.mustChangePassword);
  return { ok: true, user: found.user };
}

// ---------------------------------------------------------------- sessions

export const SESSION_COOKIE = "atlas_session";
/** A session ends when it was not used for a week, and a month after it began whatever its use. */
const IDLE_MS = 7 * 24 * 3600_000;
export const SESSION_MS = 30 * 24 * 3600_000;
const TOUCH_MS = 60_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Starts a session and returns the token for the cookie. The database keeps only its hash. */
export function startSession(userId: string): string {
  sessions.removeExpired();
  const token = randomBytes(32).toString("base64url");
  sessions.create(hashToken(token), userId, new Date(Date.now() + SESSION_MS).toISOString());
  return token;
}

/** The token a request carries in its cookie, if any. */
export const sessionToken = (request: Request): string | null => cookieValue(request, SESSION_COOKIE);

/** The user a session token stands for: none when it ended, was left unused, or its account is disabled. */
export function sessionUser(token: string | null): User | null {
  if (!token) return null;
  const hash = hashToken(token);
  const session = sessions.find(hash);
  if (!session) return null;
  const nowMs = Date.now();
  if (Date.parse(session.expiresAt) <= nowMs || Date.parse(session.lastSeenAt) + IDLE_MS <= nowMs) {
    sessions.remove(hash);
    return null;
  }
  if (session.user.disabledAt) return null;
  if (Date.parse(session.lastSeenAt) + TOUCH_MS <= nowMs) sessions.touch(hash);
  return session.user;
}

export const endSession = (token: string | null) => token && sessions.remove(hashToken(token));

/** Signs a user out everywhere; with a token, everywhere but in the browser that holds it. */
export const endSessionsOf = (userId: string, exceptToken?: string | null) =>
  sessions.removeOfUser(userId, exceptToken ? hashToken(exceptToken) : "");

export const cookieOptions = { httpOnly: true, sameSite: "Lax", path: "/", secure: SECURE_COOKIES, maxAge: SESSION_MS / 1000 } as const;

// ------------------------------------------------------------------ guests

// A guest has no account, but their chats are theirs: the browser keeps a random token in a cookie,
// and a chat stores its hash. Whoever has the cookie has the chats, for as long as they are kept.
export const GUEST_COOKIE = "atlas_guest";
/** A guest's chat is removed a week after the last question in it. */
export const GUEST_CHAT_MS = 7 * 24 * 3600_000;
export const guestCookieOptions = { ...cookieOptions, maxAge: GUEST_CHAT_MS / 1000 } as const;

const cookieValue = (request: Request, name: string): string | null => {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
  }
  return null;
};

/** The token of a guest's cookie, to set the cookie again: it lasts as long as the chats, counted from the last use. */
export const guestToken = (request: Request): string | null => cookieValue(request, GUEST_COOKIE);

/** What the chats of the guest behind a request are stored under; null for a browser that has none yet. */
export function guestId(request: Request): string | null {
  const token = guestToken(request);
  return token ? hashToken(token) : null;
}

/** A token for a guest's cookie and the id its chats are stored under. */
export function newGuest(): { token: string; id: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, id: hashToken(token) };
}

// ---------------------------------------------------- the first administrator

// While there are no accounts, a server that listens on this machine only lets whoever reaches it
// make the first administrator, as it lets them do everything else. On any other address that
// would hand the installation to the first visitor, so the token of the server log is asked for.
const setupToken = randomBytes(18).toString("base64url");

const sameSecret = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** How the first administrator can be made now: not at all once there is an account. */
export function setupMode(listenHost: string = HOST): "open" | "token" | null {
  if (users.count() > 0) return null;
  return isLoopbackOnly(listenHost) ? "open" : "token";
}

/** Why the first administrator may not be made by this request, or null when they may. */
export function setupRefusal(token: string | undefined, listenHost: string = HOST): string | null {
  const mode = setupMode(listenHost);
  if (!mode) return "This installation already has an administrator.";
  if (mode === "token" && !(token && sameSecret(token, setupToken))) return "The setup token is not the one in the server log.";
  return null;
}

export async function createUser(input: { username: string; displayName?: string; role: UserRole; password: string; mustChangePassword: boolean }): Promise<User> {
  return users.create({ ...input, passwordHash: await hashPassword(input.password) });
}

/**
 * At server start: makes the administrator named in the environment while there are no accounts,
 * and otherwise says in the log how the first one is made.
 */
export async function prepareSetup(log: (line: string) => void = console.log): Promise<void> {
  if (users.count() > 0) return;
  if (ADMIN_USER && ADMIN_PASSWORD) {
    const username = ADMIN_USER.toLowerCase();
    const problem = USERNAME.test(username) ? passwordInput(ADMIN_PASSWORD) : "ATLAS_ADMIN_USER is not a valid username.";
    if (!problem) {
      await createUser({ username, role: "admin", password: ADMIN_PASSWORD, mustChangePassword: true });
      log(`Created the administrator "${username}" from ATLAS_ADMIN_USER. The password must be changed at the first sign-in.`);
      return;
    }
    log(`No administrator was created from the environment: ${problem}`);
  }
  if (setupMode() === "token") log(`No accounts yet. Open the app and create the administrator with this setup token: ${setupToken}`);
}

/** For tests: the token the server log would show. */
export const setupTokenForTests = () => setupToken;
