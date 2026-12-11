import type {
  AgentCheck,
  AgentPurpose,
  AppSettings,
  ArchTemplate,
  AskModels,
  Chat,
  ChatDetail,
  ChatStreamEvent,
  Connection,
  Job,
  JobEvent,
  Kb,
  KbDepth,
  KbDetail,
  KbPage,
  Me,
  ModelList,
  RemoteRepo,
  SystemInfo,
  User,
  UserRole,
} from "@shared/types";
import { withBase } from "./base";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Called when the server asks to sign in for something the page thought it could do: the session
 * ended, or the account was signed out elsewhere. The app asks again who it is (see lib/access.ts).
 */
let onSignedOut: () => void = () => {};
export const whenSignedOut = (listener: () => void) => void (onSignedOut = listener);

async function http<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(withBase(url), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      message = ((await res.json()) as { error?: string }).error ?? message;
    } catch {
      // not JSON: keep the status line
    }
    if (res.status === 401 && !url.startsWith("/api/auth/")) onSignedOut();
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

export const api = {
  me: () => http<Me>("GET", "/api/auth/me"),
  /** Makes the first administrator; `token` is the one of the server log, asked for on a network address. */
  setup: (input: { username: string; password: string; token?: string }) => http<Me>("POST", "/api/auth/setup", input),
  signIn: (username: string, password: string) => http<Me>("POST", "/api/auth/login", { username, password }),
  signOut: (everywhere = false) => http<{ ok: boolean }>("POST", "/api/auth/logout", { everywhere }),
  changePassword: (current: string, password: string) => http<Me>("POST", "/api/auth/password", { current, password }),
  users: () => http<User[]>("GET", "/api/users"),
  /** The temporary password is in this answer and nowhere afterwards. */
  addUser: (input: { username: string; displayName?: string; role: UserRole }) =>
    http<{ user: User; temporaryPassword: string }>("POST", "/api/users", input),
  updateUser: (id: string, patch: { role?: UserRole; displayName?: string; disabled?: boolean }) => http<User>("PATCH", `/api/users/${id}`, patch),
  resetPassword: (id: string) => http<{ user: User; temporaryPassword: string }>("POST", `/api/users/${id}/reset-password`),

  system: () => http<SystemInfo>("GET", "/api/system"),
  agentCheck: (purpose: AgentPurpose) => http<AgentCheck>("POST", "/api/system/agent-check", { purpose }),
  /** `refresh` makes the backend ask its provider again instead of answering from what it remembers. */
  models: (refresh = false) => http<ModelList>("GET", refresh ? "/api/models?refresh=1" : "/api/models"),
  askModels: () => http<AskModels>("GET", "/api/ask/models"),
  settings: () => http<AppSettings>("GET", "/api/settings"),
  saveSettings: (patch: Partial<AppSettings>) => http<AppSettings>("PUT", "/api/settings", patch),

  connections: () => http<Connection[]>("GET", "/api/connections"),
  addConnection: (input: { provider: "github" | "gitlab"; host?: string; token: string; label?: string }) =>
    http<Connection>("POST", "/api/connections", input),
  importGhConnection: () => http<Connection>("POST", "/api/connections/import-gh", {}),
  removeConnection: (id: string) => http<{ ok: boolean }>("DELETE", `/api/connections/${id}`),
  connectionRepos: (id: string, search: string, page: number) =>
    http<{ repos: RemoteRepo[]; hasMore: boolean }>(
      "GET",
      `/api/connections/${id}/repos?${new URLSearchParams({ search, page: String(page) })}`,
    ),

  kbs: () => http<Kb[]>("GET", "/api/kbs"),
  kb: (id: string) => http<KbDetail>("GET", `/api/kbs/${id}`),
  kbPage: (id: string, path: string) => http<KbPage>("GET", `/api/kbs/${id}/page?${new URLSearchParams({ path })}`),
  addRepos: (input: { repos: { url: string; connectionId?: string | null; branch?: string | null; context?: string | null; focus?: string | null; depth?: KbDepth }[] }) =>
    http<{ created: string[]; skipped: { url: string; reason: string }[] }>("POST", "/api/kbs/repos", input),
  composeSystem: (input: { title: string; description?: string; focus?: string; template: ArchTemplate; sourceIds: string[] }) =>
    http<{ id: string; jobId: string }>("POST", "/api/kbs/systems", input),
  /** Changes what a system is composed from or which template it follows, and recomposes it. */
  recomposeSystem: (id: string, input: { sourceIds: string[]; template: ArchTemplate; focus: string; context: string }) =>
    http<Job>("POST", `/api/kbs/${id}/refresh`, input),
  /** `deepen` is for a large repository: the pages stay, and the agent completes what the count of the source finds. */
  refreshKb: (id: string, mode: "update" | "regenerate" | "deepen") => http<Job>("POST", `/api/kbs/${id}/refresh`, { mode }),
  /** Stores what the user tells the agent about a knowledge base; starts no job. */
  updateKb: (id: string, patch: { context?: string; focus?: string; depth?: KbDepth }) => http<Kb>("PATCH", `/api/kbs/${id}`, patch),
  removeKb: (id: string) => http<{ ok: boolean }>("DELETE", `/api/kbs/${id}`),

  jobs: () => http<Job[]>("GET", "/api/jobs"),
  job: (id: string) => http<Job & { events: JobEvent[] }>("GET", `/api/jobs/${id}`),
  cancelJob: (id: string) => http<{ ok: boolean }>("POST", `/api/jobs/${id}/cancel`),

  chats: () => http<Chat[]>("GET", "/api/chats"),
  chat: (id: string) => http<ChatDetail>("GET", `/api/chats/${id}`),
  createChat: (scope: string[], model: string | null = null, effort: string | null = null) =>
    http<Chat>("POST", "/api/chats", { scope, model, effort }),
  updateChat: (id: string, patch: { scope?: string[]; title?: string; model?: string | null; effort?: string | null }) =>
    http<Chat>("PATCH", `/api/chats/${id}`, patch),
  removeChat: (id: string) => http<{ ok: boolean }>("DELETE", `/api/chats/${id}`),
  stopChat: (id: string) => http<{ ok: boolean }>("POST", `/api/chats/${id}/stop`),
};

/**
 * Sends a chat message and reads the answer as server-sent events from the POST response.
 * (EventSource cannot POST, so the stream is parsed by hand.)
 */
export async function streamChat(
  chatId: string,
  text: string,
  onEvent: (event: ChatStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(withBase(`/api/chats/${chatId}/messages`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (!res.ok || !res.body) {
    let message = `${res.status} ${res.statusText}`;
    try {
      message = ((await res.json()) as { error?: string }).error ?? message;
    } catch {
      // keep the status line
    }
    if (res.status === 401) onSignedOut();
    throw new ApiError(res.status, message);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let boundary: number;
    while ((boundary = buffer.search(/\r?\n\r?\n/)) >= 0) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary).replace(/^\r?\n\r?\n/, "");
      const data = frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) onEvent(JSON.parse(data) as ChatStreamEvent);
    }
  }
}
