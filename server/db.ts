import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_TEMPLATE, type ArchTemplate } from "../shared/templates.ts";
import type {
  AgentBackendId,
  AppSettings,
  Chat,
  ChatMessage,
  ChatStep,
  Connection,
  Job,
  JobEvent,
  JobStatus,
  JobType,
  Kb,
  KbDepth,
  KbKind,
  KbSourceRef,
  KbStatus,
  Provider,
  TokenUsage,
  User,
  UserRole,
} from "../shared/types.ts";
import { isLoopbackOnly } from "./access.ts";
import { BACKEND, DB_PATH, HOST } from "./config.ts";

// SQLite holds the application state (what exists, what is running, who said what).
// The knowledge itself is NOT here: wiki pages are plain Markdown files on disk.

export const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE IF NOT EXISTS connections (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    host TEXT NOT NULL,
    label TEXT NOT NULL,
    username TEXT NOT NULL,
    token_enc TEXT NOT NULL,
    token_hint TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS kbs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'empty',
    repo_url TEXT,
    provider TEXT,
    connection_id TEXT,
    branch TEXT,
    commit_sha TEXT,
    sources TEXT NOT NULL DEFAULT '[]',
    focus TEXT,
    template TEXT,
    context TEXT,
    page_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    generated_at TEXT,
    last_error TEXT,
    -- The account that added it; empty when it was added before accounts existed.
    owner_id TEXT
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    kb_id TEXT NOT NULL,
    kb_title TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    started_at TEXT,
    finished_at TEXT,
    error TEXT,
    cost_usd REAL,
    input_tokens INTEGER,
    output_tokens INTEGER,
    num_turns INTEGER,
    summary TEXT,
    starts INTEGER NOT NULL DEFAULT 0,
    backend TEXT,
    model TEXT,
    effort TEXT,
    -- The account that asked for the job.
    started_by TEXT
  );
  CREATE INDEX IF NOT EXISTS jobs_kb ON jobs(kb_id, created_at);

  CREATE TABLE IF NOT EXISTS job_events (
    job_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    ts TEXT NOT NULL,
    kind TEXT NOT NULL,
    message TEXT NOT NULL,
    tool TEXT,
    detail TEXT,
    PRIMARY KEY (job_id, seq)
  );

  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT '[]',
    model TEXT,
    effort TEXT,
    backend TEXT,
    agent_session_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    -- Whose chat it is: an account, or the browser of a guest (the hash of its cookie). Neither: made before accounts existed.
    owner_id TEXT,
    guest_id TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    steps TEXT NOT NULL DEFAULT '[]',
    cost_usd REAL,
    input_tokens INTEGER,
    output_tokens INTEGER,
    duration_ms INTEGER,
    model TEXT,
    effort TEXT,
    error TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS chat_messages_chat ON chat_messages(chat_id, created_at);

  -- Conversations of the Google ADK backend (server/agents/adk-sessions.ts): one row per event, in the order of rowid.
  CREATE TABLE IF NOT EXISTS adk_sessions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS adk_events (
    session_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    event TEXT NOT NULL,
    PRIMARY KEY (session_id, event_id)
  );

  -- Who may sign in (server/auth.ts). An account is disabled, never deleted: what it made keeps its owner.
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    password_hash TEXT,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    disabled_at TEXT,
    created_at TEXT NOT NULL,
    password_changed_at TEXT
  );

  -- A browser that is signed in. The cookie holds a random token; only its hash is here.
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

  -- Time visitors spend in the app, a row per day, visitor and knowledge base (server/telemetry.ts).
  -- Written only while telemetry is on. A visitor is "u:<user id>", "g:<hash of a browser's id>" or
  -- "local"; kb_id is empty for the time spent outside a wiki. It is the one place that says who
  -- read what: a metric never carries a visitor.
  CREATE TABLE IF NOT EXISTS activity (
    day TEXT NOT NULL,
    visitor TEXT NOT NULL,
    kb_id TEXT NOT NULL DEFAULT '',
    seconds REAL NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, visitor, kb_id)
  );
`);

type Row = Record<string, any>;

/**
 * There are no migrations, and CREATE TABLE IF NOT EXISTS leaves an existing table as it is.
 * A column added after the first release is declared above and also added here, so that a
 * database created by an older version gets it.
 */
function ensureColumn(table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Row[];
  if (!columns.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
ensureColumn("kbs", "template", "TEXT");
ensureColumn("kbs", "context", "TEXT");
ensureColumn("kbs", "depth", "TEXT");
ensureColumn("chats", "model", "TEXT");
ensureColumn("chats", "backend", "TEXT");
ensureColumn("chat_messages", "model", "TEXT");
ensureColumn("chats", "effort", "TEXT");
ensureColumn("chat_messages", "effort", "TEXT");
ensureColumn("jobs", "starts", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("chats", "owner_id", "TEXT");
ensureColumn("kbs", "owner_id", "TEXT");
ensureColumn("jobs", "started_by", "TEXT");
ensureColumn("chats", "guest_id", "TEXT");
ensureColumn("chats", "session_code", "INTEGER NOT NULL DEFAULT 0");
for (const column of ["backend", "model", "effort"]) ensureColumn("jobs", column, "TEXT");
for (const table of ["jobs", "chat_messages"]) {
  ensureColumn(table, "input_tokens", "INTEGER");
  ensureColumn(table, "output_tokens", "INTEGER");
}

const toTokens = (r: Row): TokenUsage | null =>
  r.input_tokens == null && r.output_tokens == null ? null : { input: r.input_tokens ?? 0, output: r.output_tokens ?? 0 };
const now = () => new Date().toISOString();
export const newId = () => randomUUID().replace(/-/g, "").slice(0, 16);

// ---------------------------------------------------------------- settings

const DEFAULT_SETTINGS: AppSettings = { backend: BACKEND, model: "", effort: "", askModel: "", askEffort: "", askModels: [], askModelChoice: "editors", maxConcurrentJobs: 2, guestAccess: isLoopbackOnly(HOST) ? "ask" : "off", codeAccess: "members" };

/** The backend of an installation where none was chosen. */
export const DEFAULT_BACKEND = DEFAULT_SETTINGS.backend;

/**
 * The settings that are in a backend's own words. The value of the active backend is under the plain
 * key, and the one last used with another backend is kept under `<key>.<backend>`.
 */
const PER_BACKEND = ["model", "effort", "askModel", "askEffort", "askModels"] as const;

/**
 * Ask had no model and effort of its own at first: it used the ones that write the knowledge bases.
 * A database from that time gets them as its first choice for Ask, for every backend that has one,
 * so that answers keep coming from the model they came from. It happens once: the `askModel` row is
 * written here even when there is nothing to carry over, and is what says it was done. (The copy
 * kept for the active backend may be older than its plain key; it is written again before it is read.)
 */
export function seedAskSettings(): void {
  const has = db.prepare("SELECT 1 FROM settings WHERE key = ?");
  if (has.get("askModel")) return;
  const insert = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  // All of it or none: a server stopped halfway must not leave the mark without the effort levels.
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const [from, to] of [["model", "askModel"], ["effort", "askEffort"]] as const) {
      const rows = db.prepare("SELECT key, value FROM settings WHERE key = ? OR key LIKE ?").all(from, `${from}.%`) as Row[];
      for (const row of rows) insert.run(to + row.key.slice(from.length), row.value);
      insert.run(to, JSON.stringify(""));
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
seedAskSettings();

export function getSettings(): AppSettings {
  const rows = db.prepare("SELECT key, value FROM settings").all() as Row[];
  // Only known keys are returned, so a setting removed from the app does not linger in responses.
  const stored = Object.fromEntries(rows.filter((r) => r.key in DEFAULT_SETTINGS).map((r) => [r.key, JSON.parse(r.value)]));
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  const before = getSettings();
  const next: Record<string, unknown> & Partial<AppSettings> = { ...patch };
  if (next.backend && next.backend !== before.backend) {
    // A model and an effort level are written in their backend's own notation, so each backend
    // keeps its own choices, for the knowledge bases and for Ask: the current one is put aside and
    // the one last used with the new backend comes back, unless the same change names another.
    for (const key of PER_BACKEND) {
      stmt.run(`${key}.${before.backend}`, JSON.stringify(before[key]));
      if (next[key] !== undefined) continue;
      const kept = db.prepare("SELECT value FROM settings WHERE key = ?").get(`${key}.${next.backend}`) as Row | undefined;
      // A backend that was never used has nothing chosen, and no model a chat may pick.
      (next as Record<string, unknown>)[key] = kept ? JSON.parse(kept.value) : DEFAULT_SETTINGS[key];
    }
  }
  for (const [key, value] of Object.entries(next)) stmt.run(key, JSON.stringify(value));
  return getSettings();
}

// ----------------------------------------------------------------- archive

// What a backup carries of the database (server/backup.ts), as plain records: a name and a string,
// a number or null per field, with nothing of SQLite in them. A backup is read and written only
// through `archive`, so another database engine has these functions to implement and reads the
// backups made before it.
//
// The format grows by adding: a field that is new is added to the list of its entity, and a record
// from an older backup simply does not have it and gets the column's default. A field is never
// renamed or given another meaning. Connections are not carried: a token is readable only with the
// key of the installation it was entered on. Accounts are carried, with the hashes of their
// passwords, so that what they made keeps its owner; sessions never are, so a restore signs nobody in.

const ARCHIVE = {
  settings: { fields: ["key", "value"], order: "key" },
  users: {
    fields: ["id", "username", "display_name", "role", "password_hash", "must_change_password", "disabled_at", "created_at", "password_changed_at"],
    order: "created_at, rowid",
  },
  kbs: {
    fields: [
      "id", "kind", "title", "description", "status", "repo_url", "provider", "connection_id", "branch", "commit_sha",
      "sources", "focus", "template", "page_count", "created_at", "updated_at", "generated_at", "last_error", "context", "owner_id",
      "depth",
    ],
    order: "id",
  },
  jobs: {
    fields: [
      "id", "kb_id", "kb_title", "type", "status", "created_at", "started_at", "finished_at", "error", "cost_usd",
      "input_tokens", "output_tokens", "num_turns", "summary", "starts", "backend", "model", "effort", "started_by",
    ],
    order: "created_at, rowid",
  },
  job_events: { fields: ["job_id", "seq", "ts", "kind", "message", "tool", "detail"], order: "job_id, seq" },
  chats: {
    fields: ["id", "title", "scope", "model", "effort", "backend", "agent_session_id", "created_at", "updated_at", "owner_id", "guest_id", "session_code"],
    order: "created_at, rowid",
  },
  chat_messages: {
    fields: [
      "id", "chat_id", "role", "content", "steps", "cost_usd", "input_tokens", "output_tokens", "duration_ms", "model",
      "effort", "error", "created_at",
    ],
    order: "created_at, rowid",
  },
  adk_sessions: { fields: ["id", "created_at"], order: "created_at, rowid" },
  // The events of a session are read back in the order they were stored in, so they are kept in it.
  adk_events: { fields: ["session_id", "event_id", "event"], order: "rowid" },
} as const;

export type ArchiveEntity = keyof typeof ARCHIVE;
export type ArchiveRecord = Record<string, string | number | null>;
export type ArchiveData = Record<ArchiveEntity, ArchiveRecord[]>;

/** The entities in the order they are restored in: what a row refers to comes before the row. */
export const ARCHIVE_ENTITIES = Object.keys(ARCHIVE) as ArchiveEntity[];

export const archive = {
  /**
   * Every record of every entity, as they were at one moment, whatever is written meanwhile. With
   * `only`, the records of those entities and none of the others: a reader that wants the accounts
   * does not have to hold every line of every job log for them.
   */
  dump(only?: ArchiveEntity[]): ArchiveData {
    db.exec("BEGIN");
    try {
      return Object.fromEntries(
        ARCHIVE_ENTITIES.map((entity) => {
          if (only && !only.includes(entity)) return [entity, []];
          const { fields, order } = ARCHIVE[entity];
          return [entity, db.prepare(`SELECT ${fields.join(", ")} FROM ${entity} ORDER BY ${order}`).all() as ArchiveRecord[]];
        }),
      ) as ArchiveData;
    } finally {
      db.exec("COMMIT");
    }
  },
  /**
   * Replaces what the database has of these entities with the given records, all of it or nothing.
   * Ids and times are stored as given. A field this version does not know is left out, and so is
   * one that is missing: its column takes the default. The caller decides what the records may say
   * (server/backup.ts); here only their shape is checked.
   */
  restore(data: Partial<ArchiveData>): void {
    db.exec("BEGIN IMMEDIATE");
    try {
      // Whatever accounts the records bring, nobody is signed in to them by a restore.
      db.exec("DELETE FROM sessions");
      for (const entity of [...ARCHIVE_ENTITIES].reverse()) db.exec(`DELETE FROM ${entity}`);
      for (const entity of ARCHIVE_ENTITIES) {
        const known: readonly string[] = ARCHIVE[entity].fields;
        for (const record of data[entity] ?? []) {
          const fields = Object.keys(record).filter((field) => known.includes(field));
          for (const field of fields) {
            const value = record[field];
            if (value !== null && typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) {
              throw new Error(`A record of "${entity}" has a field "${field}" that is neither text, a number nor empty.`);
            }
          }
          if (fields.length === 0) throw new Error(`A record of "${entity}" has no field this version knows.`);
          db.prepare(`INSERT INTO ${entity} (${fields.join(", ")}) VALUES (${fields.map(() => "?").join(", ")})`).run(
            ...fields.map((field) => record[field]),
          );
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    // A backup from before Ask had settings of its own gets them as an old database does.
    seedAskSettings();
  },
};

// ------------------------------------------------------------- connections

const toConnection = (r: Row): Connection => ({
  id: r.id,
  provider: r.provider,
  host: r.host,
  label: r.label,
  username: r.username,
  tokenHint: r.token_hint,
  createdAt: r.created_at,
});

export const connections = {
  list: (): Connection[] =>
    (db.prepare("SELECT * FROM connections ORDER BY created_at").all() as Row[]).map(toConnection),
  get: (id: string): Connection | null => {
    const r = db.prepare("SELECT * FROM connections WHERE id = ?").get(id) as Row | undefined;
    return r ? toConnection(r) : null;
  },
  /** The encrypted token; decrypt only at the point of use. */
  tokenEnc: (id: string): string | null =>
    (db.prepare("SELECT token_enc FROM connections WHERE id = ?").get(id) as Row | undefined)?.token_enc ?? null,
  /** Every encrypted token with what names its connection to a person, for a change of key. */
  tokens: (): { id: string; label: string; host: string; tokenEnc: string }[] =>
    (db.prepare("SELECT id, label, host, token_enc FROM connections ORDER BY created_at").all() as Row[]).map((r) => ({
      id: r.id,
      label: r.label,
      host: r.host,
      tokenEnc: r.token_enc,
    })),
  setTokenEnc: (id: string, tokenEnc: string) => void db.prepare("UPDATE connections SET token_enc = ? WHERE id = ?").run(tokenEnc, id),
  findByHost: (host: string): Connection | null => {
    const r = db
      .prepare("SELECT * FROM connections WHERE host = ? ORDER BY created_at DESC LIMIT 1")
      .get(host.toLowerCase()) as Row | undefined;
    return r ? toConnection(r) : null;
  },
  /**
   * The connection whose token may go to `host`: the chosen one when it was made for that host,
   * otherwise the newest one for the host. A token is never sent to a host it was not given for,
   * whatever a knowledge base or a request names as its connection.
   */
  forHost(host: string, chosenId?: string | null): Connection | null {
    const chosen = chosenId ? connections.get(chosenId) : null;
    return chosen && chosen.host === host.toLowerCase() ? chosen : connections.findByHost(host);
  },
  create(input: Omit<Connection, "id" | "createdAt"> & { tokenEnc: string }): Connection {
    const id = newId();
    db.prepare(
      "INSERT INTO connections (id, provider, host, label, username, token_enc, token_hint, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, input.provider, input.host.toLowerCase(), input.label, input.username, input.tokenEnc, input.tokenHint, now());
    return connections.get(id)!;
  },
  remove: (id: string) => void db.prepare("DELETE FROM connections WHERE id = ?").run(id),
};

// --------------------------------------------------------------------- kbs

function toKb(r: Row, generatedAtById: Map<string, string | null>, activeJobs: Map<string, string>): Kb {
  const sources = JSON.parse(r.sources) as KbSourceRef[];
  const stale =
    r.kind === "system" &&
    !!r.generated_at &&
    sources.some((s) => {
      const current = generatedAtById.get(s.id);
      return current === undefined || (current !== null && current !== s.generatedAt);
    });
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    description: r.description,
    status: r.status,
    repoUrl: r.repo_url,
    provider: r.provider,
    connectionId: r.connection_id,
    branch: r.branch,
    commitSha: r.commit_sha,
    sources,
    context: r.context ?? null,
    focus: r.focus,
    // A row from before depths existed, or from a backup without them, is an overview: the cheap one.
    depth: r.depth === "thorough" && r.kind === "repo" ? "thorough" : "overview",
    // Systems composed before templates existed follow the default one.
    template: r.kind === "system" ? (r.template ?? DEFAULT_TEMPLATE) : null,
    pageCount: r.page_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    generatedAt: r.generated_at,
    stale,
    activeJobId: activeJobs.get(r.id) ?? null,
    lastError: r.last_error,
  };
}

function kbContext() {
  const all = db.prepare("SELECT id, generated_at FROM kbs").all() as Row[];
  const active = db
    .prepare("SELECT id, kb_id FROM jobs WHERE status IN ('queued', 'running') ORDER BY created_at")
    .all() as Row[];
  return {
    generatedAtById: new Map<string, string | null>(all.map((r) => [r.id, r.generated_at])),
    activeJobs: new Map<string, string>(active.map((r) => [r.kb_id, r.id])),
  };
}

export interface NewKb {
  id: string;
  kind: KbKind;
  title: string;
  description?: string;
  repoUrl?: string | null;
  provider?: Provider | null;
  connectionId?: string | null;
  branch?: string | null;
  sources?: KbSourceRef[];
  context?: string | null;
  focus?: string | null;
  depth?: KbDepth;
  template?: ArchTemplate | null;
  /** The account that adds it. */
  ownerId?: string | null;
}

const KB_COLUMNS: Record<string, string> = {
  title: "title",
  description: "description",
  status: "status",
  connectionId: "connection_id",
  branch: "branch",
  commitSha: "commit_sha",
  context: "context",
  focus: "focus",
  depth: "depth",
  template: "template",
  pageCount: "page_count",
  generatedAt: "generated_at",
  lastError: "last_error",
};

export const kbs = {
  list(): Kb[] {
    const ctx = kbContext();
    return (db.prepare("SELECT * FROM kbs ORDER BY kind DESC, title COLLATE NOCASE").all() as Row[]).map((r) =>
      toKb(r, ctx.generatedAtById, ctx.activeJobs),
    );
  },
  get(id: string): Kb | null {
    const r = db.prepare("SELECT * FROM kbs WHERE id = ?").get(id) as Row | undefined;
    if (!r) return null;
    const ctx = kbContext();
    return toKb(r, ctx.generatedAtById, ctx.activeJobs);
  },
  exists: (id: string) => !!db.prepare("SELECT 1 FROM kbs WHERE id = ?").get(id),
  findByRepoUrl(url: string): Kb | null {
    const r = db.prepare("SELECT id FROM kbs WHERE repo_url = ? COLLATE NOCASE").get(url) as Row | undefined;
    return r ? kbs.get(r.id) : null;
  },
  /** System KBs that list the given KB among their sources. */
  usedBy(id: string): { id: string; title: string }[] {
    return (db.prepare("SELECT id, title, sources FROM kbs WHERE kind = 'system'").all() as Row[])
      .filter((r) => (JSON.parse(r.sources) as KbSourceRef[]).some((s) => s.id === id))
      .map((r) => ({ id: r.id, title: r.title }));
  },
  create(input: NewKb): Kb {
    const ts = now();
    db.prepare(
      `INSERT INTO kbs (id, kind, title, description, repo_url, provider, connection_id, branch, sources, context, focus, template, created_at, updated_at, owner_id, depth)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.id,
      input.kind,
      input.title,
      input.description ?? "",
      input.repoUrl ?? null,
      input.provider ?? null,
      input.connectionId ?? null,
      input.branch ?? null,
      JSON.stringify(input.sources ?? []),
      input.context ?? null,
      input.focus ?? null,
      input.template ?? null,
      ts,
      ts,
      input.ownerId ?? null,
      input.depth ?? null,
    );
    return kbs.get(input.id)!;
  },
  update(
    id: string,
    patch: Partial<{
      title: string;
      description: string;
      status: KbStatus;
      connectionId: string | null;
      branch: string | null;
      commitSha: string | null;
      sources: KbSourceRef[];
      context: string | null;
      focus: string | null;
      depth: KbDepth;
      template: ArchTemplate | null;
      pageCount: number;
      generatedAt: string | null;
      lastError: string | null;
    }>,
  ) {
    const sets: string[] = ["updated_at = ?"];
    const values: any[] = [now()];
    for (const [key, value] of Object.entries(patch)) {
      if (key === "sources") {
        sets.push("sources = ?");
        values.push(JSON.stringify(value));
      } else if (KB_COLUMNS[key]) {
        sets.push(`${KB_COLUMNS[key]} = ?`);
        values.push(value ?? null);
      }
    }
    db.prepare(`UPDATE kbs SET ${sets.join(", ")} WHERE id = ?`).run(...values, id);
  },
  remove(id: string) {
    db.prepare("DELETE FROM job_events WHERE job_id IN (SELECT id FROM jobs WHERE kb_id = ?)").run(id);
    db.prepare("DELETE FROM jobs WHERE kb_id = ?").run(id);
    db.prepare("DELETE FROM kbs WHERE id = ?").run(id);
  },
};

// -------------------------------------------------------------------- jobs

const toJob = (r: Row): Job => ({
  id: r.id,
  kbId: r.kb_id,
  kbTitle: r.kb_title,
  type: r.type,
  status: r.status,
  createdAt: r.created_at,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  error: r.error,
  costUsd: r.cost_usd,
  tokens: toTokens(r),
  numTurns: r.num_turns,
  summary: r.summary,
  backend: r.backend ?? null,
  model: r.model ?? null,
  effort: r.effort ?? null,
});

export const jobs = {
  list: (limit = 100): Job[] =>
    (db.prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?").all(limit) as Row[]).map(toJob),
  get(id: string): Job | null {
    const r = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Row | undefined;
    return r ? toJob(r) : null;
  },
  activeForKb(kbId: string): Job | null {
    const r = db
      .prepare("SELECT * FROM jobs WHERE kb_id = ? AND status IN ('queued', 'running') LIMIT 1")
      .get(kbId) as Row | undefined;
    return r ? toJob(r) : null;
  },
  create(kbId: string, kbTitle: string, type: JobType, startedBy: string | null = null): Job {
    const id = newId();
    db.prepare("INSERT INTO jobs (id, kb_id, kb_title, type, status, created_at, started_by) VALUES (?, ?, ?, ?, 'queued', ?, ?)").run(
      id,
      kbId,
      kbTitle,
      type,
      now(),
      startedBy,
    );
    return jobs.get(id)!;
  },
  setStatus(
    id: string,
    status: JobStatus,
    extra: { error?: string | null; costUsd?: number | null; tokens?: TokenUsage | null; numTurns?: number | null; summary?: string | null } = {},
  ) {
    if (status === "running") {
      db.prepare("UPDATE jobs SET status = ?, started_at = ?, starts = starts + 1 WHERE id = ?").run(status, now(), id);
      return;
    }
    db.prepare(
      "UPDATE jobs SET status = ?, finished_at = ?, error = ?, cost_usd = ?, input_tokens = ?, output_tokens = ?, num_turns = ?, summary = ? WHERE id = ?",
    ).run(
      status,
      now(),
      extra.error ?? null,
      extra.costUsd ?? null,
      extra.tokens?.input ?? null,
      extra.tokens?.output ?? null,
      extra.numTurns ?? null,
      extra.summary ?? null,
      id,
    );
  },
  /** Records which agent a job runs on; a field that is left out keeps what it has. */
  setAgent(id: string, agent: Partial<Pick<Job, "backend" | "model" | "effort">>) {
    for (const column of ["backend", "model", "effort"] as const) {
      if (agent[column] !== undefined) db.prepare(`UPDATE jobs SET ${column} = ? WHERE id = ?`).run(agent[column], id);
    }
  },
  /**
   * For every job without a recorded model, the lines of its log that match `pattern` (SQL LIKE),
   * oldest first. Jobs from before the agent was recorded have it only there.
   */
  logLinesOfJobsWithoutModel(pattern: string): { jobId: string; message: string }[] {
    return (
      db
        .prepare(
          "SELECT e.job_id, e.message FROM job_events e JOIN jobs j ON j.id = e.job_id WHERE j.model IS NULL AND e.kind = 'info' AND e.message LIKE ? ORDER BY e.job_id, e.seq",
        )
        .all(pattern) as Row[]
    ).map((r) => ({ jobId: r.job_id, message: r.message }));
  },
  addEvent(jobId: string, ev: Omit<JobEvent, "seq" | "ts">): JobEvent {
    const row = db.prepare("SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM job_events WHERE job_id = ?").get(jobId) as Row;
    const event: JobEvent = { seq: row.seq, ts: now(), ...ev };
    db.prepare("INSERT INTO job_events (job_id, seq, ts, kind, message, tool, detail) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      jobId,
      event.seq,
      event.ts,
      event.kind,
      event.message,
      event.tool ?? null,
      event.detail ?? null,
    );
    return event;
  },
  events: (jobId: string, afterSeq = 0): JobEvent[] =>
    (
      db.prepare("SELECT * FROM job_events WHERE job_id = ? AND seq > ? ORDER BY seq").all(jobId, afterSeq) as Row[]
    ).map((r) => ({
      seq: r.seq,
      ts: r.ts,
      kind: r.kind,
      message: r.message,
      tool: r.tool ?? undefined,
      detail: r.detail ?? undefined,
    })),
  /**
   * The jobs that are neither finished nor failed, oldest first, with how many times each was
   * started. Right after a server start these are the jobs the previous process left behind.
   */
  unfinished(): { job: Job; starts: number }[] {
    return (db.prepare("SELECT * FROM jobs WHERE status IN ('queued', 'running') ORDER BY created_at, rowid").all() as Row[]).map((r) => ({
      job: toJob(r),
      starts: r.starts ?? 0,
    }));
  },
  /** Puts a job that was running back in the queue; what it was started with so far stays counted. */
  requeue(id: string) {
    db.prepare("UPDATE jobs SET status = 'queued', started_at = NULL WHERE id = ?").run(id);
  },
};

// ------------------------------------------------------------------- chats

/** A chat's model, effort and agent session belong to the backend they were made with; rows from before backends existed are Claude's. */
const chatBackend = (r: Row): AgentBackendId => r.backend ?? "claude";

const toChat = (r: Row): Chat => ({
  id: r.id,
  title: r.title,
  scope: JSON.parse(r.scope),
  model: chatBackend(r) === getSettings().backend ? (r.model ?? null) : null,
  effort: chatBackend(r) === getSettings().backend ? (r.effort ?? null) : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toMessage = (r: Row): ChatMessage => ({
  id: r.id,
  role: r.role,
  content: r.content,
  steps: JSON.parse(r.steps),
  costUsd: r.cost_usd,
  tokens: toTokens(r),
  durationMs: r.duration_ms,
  model: r.model ?? null,
  effort: r.effort ?? null,
  error: r.error,
  createdAt: r.created_at,
});

/** Whose a chat is: an account, or a guest's browser. */
export interface ChatOwner {
  ownerId: string | null;
  guestId: string | null;
}

export const chats = {
  /** The chats of one owner; without an owner, all of them (an installation without accounts has one user). */
  list(owner?: ChatOwner): Chat[] {
    const rows = !owner
      ? db.prepare("SELECT * FROM chats ORDER BY updated_at DESC").all()
      : owner.ownerId
        ? db.prepare("SELECT * FROM chats WHERE owner_id = ? ORDER BY updated_at DESC").all(owner.ownerId)
        : db.prepare("SELECT * FROM chats WHERE guest_id = ? AND owner_id IS NULL ORDER BY updated_at DESC").all(owner.guestId ?? "");
    return (rows as Row[]).map(toChat);
  },
  owner(id: string): ChatOwner | null {
    const r = db.prepare("SELECT owner_id, guest_id FROM chats WHERE id = ?").get(id) as Row | undefined;
    return r ? { ownerId: r.owner_id ?? null, guestId: r.guest_id ?? null } : null;
  },
  /** The chats made before accounts existed become those of one account. */
  claimUnowned: (userId: string) => void db.prepare("UPDATE chats SET owner_id = ? WHERE owner_id IS NULL AND guest_id IS NULL").run(userId),
  /** The chats of guests that nobody wrote in since the given time. */
  guestChatsUnusedSince: (time: string): string[] =>
    (db.prepare("SELECT id FROM chats WHERE guest_id IS NOT NULL AND owner_id IS NULL AND updated_at < ?").all(time) as Row[]).map((r) => r.id),
  get(id: string): Chat | null {
    const r = db.prepare("SELECT * FROM chats WHERE id = ?").get(id) as Row | undefined;
    return r ? toChat(r) : null;
  },
  /** The agent session to resume, if the chat's last answer came from this backend. */
  session(id: string, backend: AgentBackendId): string | null {
    const r = db.prepare("SELECT backend, agent_session_id FROM chats WHERE id = ?").get(id) as Row | undefined;
    return r && chatBackend(r) === backend ? (r.agent_session_id ?? null) : null;
  },
  /** The agent session a chat holds and the backend that owns it, whichever backend is active now. */
  sessionRef(id: string): { backend: AgentBackendId; sessionId: string } | null {
    const r = db.prepare("SELECT backend, agent_session_id FROM chats WHERE id = ?").get(id) as Row | undefined;
    return r?.agent_session_id ? { backend: chatBackend(r), sessionId: r.agent_session_id } : null;
  },
  /**
   * Whether the agent session the chat holds has read code of a repository. What a session read
   * stays in it, so it is not continued for an asker who may not read code.
   */
  sessionReadCode: (id: string): boolean => !!(db.prepare("SELECT session_code FROM chats WHERE id = ?").get(id) as Row | undefined)?.session_code,
  create(scope: string[], model: string | null, backend: AgentBackendId, effort: string | null = null, owner?: ChatOwner): Chat {
    const id = newId();
    const ts = now();
    db.prepare(
      "INSERT INTO chats (id, title, scope, model, effort, backend, created_at, updated_at, owner_id, guest_id) VALUES (?, 'New chat', ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, JSON.stringify(scope), model, effort, backend, ts, ts, owner?.ownerId ?? null, owner?.ownerId ? null : (owner?.guestId ?? null));
    return chats.get(id)!;
  },
  /** Pass `backend` together with a model, an effort or a session id: it says which backend they belong to. */
  update(
    id: string,
    patch: {
      title?: string;
      scope?: string[];
      model?: string | null;
      effort?: string | null;
      sessionId?: string | null;
      backend?: AgentBackendId;
      /** Whether the session the chat holds from now on has read code; goes with a session id, or marks the one it has. */
      sessionReadCode?: boolean;
    },
  ) {
    const sets = ["updated_at = ?"];
    const values: any[] = [now()];
    if (patch.title !== undefined) (sets.push("title = ?"), values.push(patch.title));
    if (patch.scope !== undefined) (sets.push("scope = ?"), values.push(JSON.stringify(patch.scope)));
    if (patch.backend !== undefined) {
      const row = db.prepare("SELECT backend FROM chats WHERE id = ?").get(id) as Row | undefined;
      if (row && chatBackend(row) !== patch.backend) {
        // What the other backend left behind means nothing to this one.
        if (patch.model === undefined) sets.push("model = NULL");
        if (patch.effort === undefined) sets.push("effort = NULL");
        if (patch.sessionId === undefined) sets.push("agent_session_id = NULL", "session_code = 0");
      }
      sets.push("backend = ?");
      values.push(patch.backend);
    }
    if (patch.model !== undefined) (sets.push("model = ?"), values.push(patch.model));
    if (patch.effort !== undefined) (sets.push("effort = ?"), values.push(patch.effort));
    if (patch.sessionId !== undefined) (sets.push("agent_session_id = ?"), values.push(patch.sessionId));
    if (patch.sessionReadCode !== undefined) (sets.push("session_code = ?"), values.push(patch.sessionReadCode ? 1 : 0));
    db.prepare(`UPDATE chats SET ${sets.join(", ")} WHERE id = ?`).run(...values, id);
  },
  remove: (id: string) => void db.prepare("DELETE FROM chats WHERE id = ?").run(id),
  messages: (chatId: string): ChatMessage[] =>
    (db.prepare("SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY created_at, rowid").all(chatId) as Row[]).map(
      toMessage,
    ),
  addMessage(
    chatId: string,
    msg: {
      role: "user" | "assistant";
      content: string;
      steps?: ChatStep[];
      costUsd?: number | null;
      tokens?: TokenUsage | null;
      durationMs?: number | null;
      model?: string | null;
      effort?: string | null;
      error?: string | null;
    },
  ): ChatMessage {
    const id = newId();
    db.prepare(
      "INSERT INTO chat_messages (id, chat_id, role, content, steps, cost_usd, input_tokens, output_tokens, duration_ms, model, effort, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      id,
      chatId,
      msg.role,
      msg.content,
      JSON.stringify(msg.steps ?? []),
      msg.costUsd ?? null,
      msg.tokens?.input ?? null,
      msg.tokens?.output ?? null,
      msg.durationMs ?? null,
      msg.model ?? null,
      msg.effort ?? null,
      msg.error ?? null,
      now(),
    );
    return toMessage(db.prepare("SELECT * FROM chat_messages WHERE id = ?").get(id) as Row);
  },
};

// ------------------------------------------------------------------- users

const toUser = (r: Row): User => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name,
  role: r.role,
  mustChangePassword: !!r.must_change_password,
  disabledAt: r.disabled_at ?? null,
  createdAt: r.created_at,
});

/** Thrown when a change would leave the installation without an administrator who can sign in. */
export class LastAdminError extends Error {
  constructor() {
    super("This is the only administrator who can sign in. Make another one first.");
  }
}

const enabledAdmins = () => (db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled_at IS NULL").get() as Row).n as number;

export const users = {
  count: () => (db.prepare("SELECT COUNT(*) AS n FROM users").get() as Row).n as number,
  list: (): User[] => (db.prepare("SELECT * FROM users ORDER BY username").all() as Row[]).map(toUser),
  get(id: string): User | null {
    const r = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
    return r ? toUser(r) : null;
  },
  /** The account of a username and its password hash, for signing in. The hash goes nowhere else. */
  credentials(username: string): { user: User; passwordHash: string | null } | null {
    const r = db.prepare("SELECT * FROM users WHERE username = ?").get(username.toLowerCase()) as Row | undefined;
    return r ? { user: toUser(r), passwordHash: r.password_hash ?? null } : null;
  },
  passwordHash: (id: string): string | null =>
    (db.prepare("SELECT password_hash FROM users WHERE id = ?").get(id) as Row | undefined)?.password_hash ?? null,
  create(input: { username: string; displayName?: string; role: UserRole; passwordHash: string; mustChangePassword: boolean }): User {
    const id = newId();
    const ts = now();
    const first = users.count() === 0;
    db.prepare(
      "INSERT INTO users (id, username, display_name, role, password_hash, must_change_password, created_at, password_changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, input.username.toLowerCase(), input.displayName || input.username, input.role, input.passwordHash, input.mustChangePassword ? 1 : 0, ts, ts);
    // What was asked before there were accounts was asked by whoever ran the installation: its first account.
    if (first) chats.claimUnowned(id);
    return users.get(id)!;
  },
  /**
   * Changes a role, a name or whether the account may sign in. The last administrator who can sign
   * in stays one: the check and the change are one step, with nothing awaited in between.
   */
  update(id: string, patch: { role?: UserRole; displayName?: string; disabled?: boolean }): User | null {
    const before = users.get(id);
    if (!before) return null;
    const wasAdmin = before.role === "admin" && !before.disabledAt;
    const staysAdmin = (patch.role ?? before.role) === "admin" && !(patch.disabled ?? !!before.disabledAt);
    if (wasAdmin && !staysAdmin && enabledAdmins() <= 1) throw new LastAdminError();
    if (patch.role !== undefined) db.prepare("UPDATE users SET role = ? WHERE id = ?").run(patch.role, id);
    if (patch.displayName !== undefined) db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(patch.displayName, id);
    if (patch.disabled !== undefined && patch.disabled !== !!before.disabledAt) {
      db.prepare("UPDATE users SET disabled_at = ? WHERE id = ?").run(patch.disabled ? now() : null, id);
    }
    return users.get(id);
  },
  setPassword(id: string, passwordHash: string, mustChange: boolean) {
    db.prepare("UPDATE users SET password_hash = ?, must_change_password = ?, password_changed_at = ? WHERE id = ?").run(
      passwordHash,
      mustChange ? 1 : 0,
      now(),
      id,
    );
  },
};

// ---------------------------------------------------------------- sessions

export interface SessionRow {
  user: User;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export const sessions = {
  create(tokenHash: string, userId: string, expiresAt: string) {
    const ts = now();
    db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(tokenHash, userId, ts, ts, expiresAt);
  },
  /** A session with its user as the user is now: a role or a disabled account takes effect at once. */
  find(tokenHash: string): SessionRow | null {
    const r = db.prepare("SELECT * FROM sessions WHERE token_hash = ?").get(tokenHash) as Row | undefined;
    const user = r && users.get(r.user_id);
    return r && user ? { user, createdAt: r.created_at, lastSeenAt: r.last_seen_at, expiresAt: r.expires_at } : null;
  },
  touch: (tokenHash: string) => void db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(now(), tokenHash),
  remove: (tokenHash: string) => void db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash),
  /** Signs a user out everywhere, or everywhere but the session that is named. */
  removeOfUser: (userId: string, exceptTokenHash = "") =>
    void db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(userId, exceptTokenHash),
  removeExpired: () => void db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now()),
};

// ---------------------------------------------------------------- activity

export const activity = {
  /** Adds time and page views of one visitor to the day's row. `day` is a UTC date (YYYY-MM-DD). */
  add(day: string, visitor: string, kbId: string, seconds: number, views: number) {
    db.prepare(
      "INSERT INTO activity (day, visitor, kb_id, seconds, views) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, visitor, kb_id) DO UPDATE SET seconds = seconds + excluded.seconds, views = views + excluded.views",
    ).run(day, visitor, kbId, seconds, views);
  },
  /** How many different visitors were seen on this day or later. */
  visitorsSince: (day: string) => (db.prepare("SELECT COUNT(DISTINCT visitor) AS n FROM activity WHERE day >= ?").get(day) as Row).n as number,
  removeBefore: (day: string) => void db.prepare("DELETE FROM activity WHERE day < ?").run(day),
};

/** Counts of what the database holds right now, for the gauges of server/telemetry.ts. Read-only. */
export const stats = {
  accounts: () =>
    db.prepare("SELECT role, CASE WHEN disabled_at IS NULL THEN 'enabled' ELSE 'disabled' END AS state, COUNT(*) AS n FROM users GROUP BY 1, 2").all() as { role: string; state: string; n: number }[],
  /** Browsers that are signed in, and how many of them asked for something since `activeSince`. */
  sessions(activeSince: string): { open: number; active: number } {
    const r = db.prepare("SELECT COUNT(*) AS open, COALESCE(SUM(last_seen_at >= ?), 0) AS active FROM sessions WHERE expires_at >= ?").get(activeSince, now()) as Row;
    return { open: r.open, active: r.active };
  },
  kbs: () => db.prepare("SELECT kind, status, COUNT(*) AS n FROM kbs GROUP BY 1, 2").all() as { kind: string; status: string; n: number }[],
  kbPages: () => db.prepare("SELECT id, title, kind, page_count AS pages FROM kbs").all() as { id: string; title: string; kind: string; pages: number }[],
  jobs: () => db.prepare("SELECT type, status, COUNT(*) AS n FROM jobs WHERE status IN ('queued', 'running') GROUP BY 1, 2").all() as { type: string; status: string; n: number }[],
};
