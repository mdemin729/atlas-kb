import type { Me, Role, User } from "../shared/types.ts";
import { isLoopbackOnly } from "./access.ts";
import { guestId, sessionToken, sessionUser, setupMode } from "./auth.ts";
import { HOST } from "./config.ts";
import { getSettings, users, type ChatOwner } from "./db.ts";

// Who is asking, and what they may do. This is the only place that compares a role: a route, a
// tool or a job names an action and asks `can`. See docs/access-control.md for the table this follows.

export type Principal =
  /** Nobody is signed in. */
  | { kind: "guest" }
  /**
   * An installation without accounts that listens on this machine only: whoever reaches it is its
   * single user and may do everything, as before accounts existed.
   */
  | { kind: "local" }
  | { kind: "user"; user: User };

export type Action =
  /** Read knowledge bases, search them and follow their relationships. */
  | "kb.read"
  /** Ask questions, in chats of one's own. */
  | "ask"
  /** Choose the model and effort an answer is written with. */
  | "ask.model"
  /** See which agent backend and models are in use: what the Jobs page and a model picker show. */
  | "agent.read"
  /** See jobs and their logs, which narrate a repository. */
  | "jobs.read"
  /** Add repositories, compose systems, update, edit notes, delete, cancel a job. */
  | "kb.manage"
  /** See which connections exist and the repositories behind one. */
  | "connections.list"
  /** Add and remove connections, which hold access tokens. */
  | "connections.manage"
  /** Agent backend, models, effort, concurrency, the model check. */
  | "settings.manage"
  /** Facts about the server and its storage. */
  | "system.read"
  /** Create accounts, change roles, disable, reset passwords. */
  | "users.manage"
  /** Change one's own password and end one's own sessions. */
  | "account";

const RANK: Record<Role, number> = { guest: 0, member: 1, editor: 2, admin: 3 };

/** The lowest role an action is open to. */
const NEEDS: Record<Action, Role> = {
  "kb.read": "guest",
  ask: "guest",
  account: "member",
  "ask.model": "editor",
  "agent.read": "editor",
  "jobs.read": "editor",
  "kb.manage": "editor",
  "connections.list": "editor",
  "connections.manage": "admin",
  "settings.manage": "admin",
  "system.read": "admin",
  "users.manage": "admin",
};

/** Who a request comes from. Asked once per request; the role is read from the account as it is now. */
export function principal(request: Request, listenHost: string = HOST): Principal {
  if (users.count() === 0) return isLoopbackOnly(listenHost) ? { kind: "local" } : { kind: "guest" };
  const user = sessionUser(sessionToken(request));
  return user ? { kind: "user", user } : { kind: "guest" };
}

export const roleOf = (who: Principal): Role => (who.kind === "user" ? who.user.role : who.kind === "local" ? "admin" : "guest");

/**
 * Whether the action is allowed. An account with a temporary password may only replace it: the
 * password is known to whoever made the account.
 */
export function can(who: Principal, action: Action): boolean {
  if (who.kind === "user" && who.user.mustChangePassword) return action === "account";
  // An installation without accounts has none to manage: its first one is the administrator made by the setup.
  if (who.kind === "local" && (action === "account" || action === "users.manage")) return false;
  // What a guest may do is the administrator's choice (Settings): nothing, read, or read and ask.
  if (who.kind === "guest" && (action === "kb.read" || action === "ask")) {
    const access = getSettings().guestAccess;
    // Anything but the two words that allow something allows nothing.
    return access === "ask" || (action === "kb.read" && access === "read");
  }
  return RANK[roleOf(who)] >= RANK[NEEDS[action]];
}

/**
 * Whose chats a caller sees and makes: their account's, or those of their browser when they are a
 * guest. Undefined for the single user of an installation without accounts, who has all of them.
 */
export function chatOwner(who: Principal, request: Request): ChatOwner | undefined {
  if (who.kind === "local") return undefined;
  return who.kind === "user" ? { ownerId: who.user.id, guestId: null } : { ownerId: null, guestId: guestId(request) };
}

/** Whether a chat is the caller's. Nobody opens another's chat, whatever their role. */
export function ownsChat(owner: ChatOwner | undefined, chat: ChatOwner): boolean {
  if (!owner) return true;
  if (owner.ownerId) return chat.ownerId === owner.ownerId;
  return !!owner.guestId && !chat.ownerId && chat.guestId === owner.guestId;
}

/** Why an action is refused: 401 asks to sign in, 403 says that signing in was not enough. */
export function refusal(who: Principal, action: Action): { status: 401 | 403; message: string } | null {
  if (can(who, action)) return null;
  if (who.kind === "guest") return { status: 401, message: "Sign in to do this." };
  if (who.kind === "user" && who.user.mustChangePassword) return { status: 403, message: "Change your temporary password first." };
  return { status: 403, message: "Your role does not allow this." };
}

export const describe = (who: Principal, listenHost: string = HOST): Me => ({
  user: who.kind === "user" ? who.user : null,
  role: roleOf(who),
  accounts: users.count() > 0,
  setup: setupMode(listenHost),
});
