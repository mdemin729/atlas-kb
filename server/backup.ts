import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { USERNAME } from "./auth.ts";
import { DATA_DIR, KB_DIR, REPO_DIR, ROOT, STAGING_DIR } from "./config.ts";
import { archive, ARCHIVE_ENTITIES, chats, connections, DEFAULT_BACKEND, jobs, kbs, type ArchiveData, type ArchiveRecord } from "./db.ts";
import { isCommitSha } from "./git.ts";
import { kbDir, writeCatalog } from "./kb.ts";
import { parseRepoUrl } from "./providers.ts";
import { resetIndex, syncIndex } from "./search.ts";

// A backup is a folder that holds everything an installation cannot make again:
//
//   manifest.json            what the backup is, and the SHA-256 of every wiki file in it
//   db/<entity>.ndjson       the records of the database, one JSON object per line (`archive` in db.ts)
//   kbs/<kb-id>/...          the wikis: their Markdown pages and kb.json
//
// It is always whole; there are no incremental backups, because what cannot be made again is small.
// Left out is what can be: the clones, the search index, CATALOG.md and the staging folders. Left
// out as well are the connections, so a backup holds no access token and no key: a token is entered
// again where the backup is restored.
//
// Nothing in a backup is in the words of a database engine, and a restore goes through the same
// functions whatever the engine is. A newer version of Atlas reads an older backup; an older one
// refuses a backup whose `formatVersion` it does not know. Raise that number only for a change an
// older reader would get wrong, never for a field that was added.
//
// A backup may come from another machine, so a restore treats it as input: every id that becomes a
// folder name is checked, every file is checked against its hash before anything is replaced, and
// no record may start work that costs usage.

export const BACKUP_FORMAT = "atlas-backup";
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUPS_DIR = path.join(DATA_DIR, "backups");

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  createdAt: string;
  /** The version of Atlas that wrote the backup; for a reader's information only. */
  appVersion: string | null;
  /** How many records each entity has. */
  records: Record<string, number>;
  /** The files of every knowledge base that has any: path inside its folder, and SHA-256. */
  kbs: { id: string; generatedAt: string | null; files: Record<string, string> }[];
}

export interface BackupResult {
  dir: string;
  manifest: BackupManifest;
  /** Knowledge bases whose files did not match their record when they were copied. */
  warnings: string[];
}

export interface RestoreResult {
  manifest: BackupManifest;
  kbs: number;
  chats: number;
  /** Jobs that were unfinished in the backup; they are restored as failed and never start again. */
  jobsStopped: number;
  /** Chats that lost the memory of their agent (it is kept by the agent's harness, outside Atlas). */
  sessionsDropped: number;
  /** Repositories no connection of this installation has a token for. */
  withoutConnection: string[];
  /** How many accounts the installation has after the restore. */
  accounts: number;
  /** Accounts that came from the backup into an installation that had accounts already: they cannot sign in until an administrator enables them. */
  accountsDisabled: string[];
  /** Where the state that was replaced has been backed up, when there was any. */
  previous: string | null;
}

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gives a folder its new name. On Windows a folder that was just written is often held for a moment
 * by another program (a virus scanner, the search indexer), and a rename then fails with a code
 * that says nothing of it. Such a failure is tried again for about two seconds; one that lasts is
 * the caller's to report.
 */
async function moveFolder(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return renameSync(from, to);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? "";
      if (!["EPERM", "EBUSY", "EACCES"].includes(code) || attempt >= 10) throw e;
      await sleep(40 * attempt);
    }
  }
}
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\..*$/, "").replace("T", "-");
/** A folder under `data/backups` that is not there yet: the name with the time, and a number when two are made in one second. */
function freshDir(name: string): string {
  const base = path.join(BACKUPS_DIR, `${name}-${stamp()}`);
  for (let n = 1; ; n++) {
    const dir = n === 1 ? base : `${base}-${n}`;
    if (!existsSync(dir) && !existsSync(`${dir}.partial`)) return dir;
  }
}
const inside = (parent: string, child: string) => {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

/** An id of a knowledge base is the name of its folder, so it may be nothing but a slug. */
function checkKbId(id: unknown): string {
  if (typeof id !== "string" || id.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || RESERVED.test(id)) {
    throw new Error(`"${String(id)}" cannot be the id of a knowledge base.`);
  }
  return id;
}

/** A path of a wiki file as a backup may name it: a page or kb.json, inside the folder, under a name every system can store. */
function fitsEverywhere(rel: string): boolean {
  return (
    (rel.toLowerCase().endsWith(".md") || rel === "kb.json") &&
    rel.split("/").every((s) => s !== "" && !s.startsWith(".") && !/[\\:*?"<>|\u0000-\u001f]/.test(s) && !/[. ]$/.test(s) && !RESERVED.test(s.split(".")[0].toLowerCase()))
  );
}

function checkFilePath(rel: string): string {
  if (!fitsEverywhere(rel)) throw new Error(`"${rel}" cannot be a file of a knowledge base.`);
  return rel;
}

/** The pages and kb.json under a folder, kb.json last. Links and anything else are not followed or listed. */
function wikiFiles(root: string, dir = root): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...wikiFiles(root, full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  if (dir === root && existsSync(path.join(root, "kb.json")) && lstatSync(path.join(root, "kb.json")).isFile()) out.push("kb.json");
  return out;
}

function appVersion(): string | null {
  try {
    return (JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as { version?: string }).version ?? null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ backup

/**
 * Copies the files of one knowledge base and says whether they are the ones its record describes.
 * A job publishes in steps (the files, the record, then kb.json), so kb.json is copied last and
 * must name the version the record names: anything published since the records were read shows there.
 */
function copyWiki(row: ArchiveRecord, target: string): { files: Record<string, string>; matches: boolean; unfit: string[] } {
  const id = checkKbId(row.id);
  const source = kbDir(id);
  const files: Record<string, string> = {};
  const unfit: string[] = [];
  if (!existsSync(source)) return { files, unfit, matches: row.generated_at === null };
  try {
    const names = new Set<string>();
    for (const rel of wikiFiles(source)) {
      // What a restore would refuse is not backed up, and said now: a name only some systems can
      // store, or two names that differ only in case.
      if (!fitsEverywhere(rel) || names.has(rel.toLowerCase())) {
        unfit.push(`${id}/${rel}`);
        continue;
      }
      names.add(rel.toLowerCase());
      const data = readFileSync(path.join(source, rel));
      const to = path.join(target, "kbs", id, rel);
      mkdirSync(path.dirname(to), { recursive: true });
      writeFileSync(to, data);
      files[rel] = sha256(data);
    }
    const provenance = JSON.parse(readFileSync(path.join(target, "kbs", id, "kb.json"), "utf8")) as { generatedAt?: string | null };
    return { files, unfit, matches: (provenance.generatedAt ?? null) === row.generated_at };
  } catch {
    // A file that went away while it was read, or no kb.json yet: the folder is being replaced.
    return { files, unfit, matches: false };
  }
}

/** How many times the files are copied again when a job publishes meanwhile, and how long to wait in between. */
const ATTEMPTS = 4;
const WAIT_MS = 1500;

/**
 * Writes a backup of this installation into a new folder; by default one under `data/backups`.
 * The server may be running: the records are read as of one moment, and the files are copied again
 * if a job published while they were copied.
 */
export async function createBackup(target?: string, waitMs = WAIT_MS): Promise<BackupResult> {
  const dir = path.resolve(target ?? freshDir("atlas-backup"));
  if (existsSync(dir)) throw new Error(`"${dir}" exists already. A backup is written into a new folder.`);
  // The agents read the wikis and the clones; a backup there would be read as one of them.
  for (const taken of [KB_DIR, REPO_DIR, STAGING_DIR]) {
    if (inside(taken, dir)) throw new Error(`A backup cannot be written inside "${taken}".`);
  }
  const partial = `${dir}.partial`;
  try {
    for (let attempt = 1; ; attempt++) {
      rmSync(partial, { recursive: true, force: true, maxRetries: 3 });
      mkdirSync(path.join(partial, "db"), { recursive: true });
      const data = archive.dump();
      const createdAt = new Date().toISOString();
      const copied = data.kbs.map((row) => ({ row, ...copyWiki(row, partial) }));
      const moved = copied.filter((kb) => !kb.matches).map((kb) => String(kb.row.id));
      if (moved.length > 0 && attempt < ATTEMPTS) {
        await sleep(waitMs);
        continue;
      }
      for (const entity of ARCHIVE_ENTITIES) {
        writeFileSync(path.join(partial, "db", `${entity}.ndjson`), data[entity].map((record) => `${JSON.stringify(record)}\n`).join(""));
      }
      const manifest: BackupManifest = {
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
        createdAt,
        appVersion: appVersion(),
        records: Object.fromEntries(ARCHIVE_ENTITIES.map((entity) => [entity, data[entity].length])),
        kbs: copied
          .filter((kb) => Object.keys(kb.files).length > 0)
          .map((kb) => ({ id: String(kb.row.id), generatedAt: kb.row.generated_at as string | null, files: kb.files })),
      };
      // The manifest is written last and the folder gets its name after that: a folder under its
      // final name is a whole backup.
      writeFileSync(path.join(partial, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
      await moveFolder(partial, dir);
      return {
        dir,
        manifest,
        warnings: [
          ...moved.map((id) => `The files of "${id}" are not the ones its record describes; they were backed up as they are.`),
          ...copied.flatMap((kb) => kb.unfit).map((file) => `${file} is not in the backup: not every system can store a file of that name.`),
        ],
      };
    }
  } catch (e) {
    rmSync(partial, { recursive: true, force: true, maxRetries: 3 });
    throw e;
  }
}

// ----------------------------------------------------------------- restore

function readManifest(source: string): BackupManifest {
  const file = path.join(source, "manifest.json");
  if (!existsSync(file)) throw new Error(`"${source}" is not a backup: it has no manifest.json.`);
  const manifest = JSON.parse(readFileSync(file, "utf8")) as Partial<BackupManifest>;
  if (manifest.format !== BACKUP_FORMAT || typeof manifest.formatVersion !== "number") {
    throw new Error(`"${source}" is not a backup of Atlas.`);
  }
  if (manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error(
      `This backup has format version ${manifest.formatVersion}, written by Atlas ${manifest.appVersion ?? "of a newer version"}; ` +
        `this version reads up to ${BACKUP_FORMAT_VERSION}. Restore it with a newer Atlas.`,
    );
  }
  const listed =
    Array.isArray(manifest.kbs) &&
    manifest.kbs.every(
      (kb) => kb && typeof kb.id === "string" && kb.files && typeof kb.files === "object" && Object.values(kb.files).every((hash) => typeof hash === "string"),
    );
  if (!listed || typeof manifest.createdAt !== "string") throw new Error("The manifest of this backup does not list its knowledge bases.");
  return manifest as BackupManifest;
}

function readRecords(source: string, entity: string): ArchiveRecord[] {
  const file = path.join(source, "db", `${entity}.ndjson`);
  // An entity this backup is older than.
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line, i) => {
      const record: unknown = JSON.parse(line);
      if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error(`Line ${i + 1} of ${entity}.ndjson is not a record.`);
      return record as ArchiveRecord;
    });
}

/** An id that is only ever a key in the database, though a job's also names its staging folder. */
const checkKey = (id: unknown, what: string) => {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error(`"${String(id)}" cannot be the id of ${what}.`);
};

// What a record must be for the rest of the app to read it: the app reads its own database without
// looking twice, so a list with one wrong element there stops every page that lists knowledge bases,
// and a text that is handed to git as an argument must not be able to be an option. Fields a
// version does not know are let through here and left out by `archive.restore`.

const text = z.string();
const maybe = z.string().nullish();
/** A text column that holds JSON of a given shape. */
const json = <T extends z.ZodType>(shape: T) =>
  z.string().refine((value) => {
    try {
      return shape.safeParse(JSON.parse(value)).success;
    } catch {
      return false;
    }
  }, "is not what it should hold");
const kbIdShape = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);

const SHAPES = {
  kbs: z.looseObject({
    title: text,
    description: maybe,
    provider: z.enum(["github", "gitlab", "git"]).nullish(),
    // Both reach git: a branch as the value of an option, a commit as an argument of its own.
    branch: z.string().regex(/^(?!-)[\w./+@-]{1,200}$/).nullish(),
    commit_sha: z.string().refine(isCommitSha).nullish(),
    sources: json(z.array(z.looseObject({ id: kbIdShape, title: text, kind: z.enum(["repo", "system"]), generatedAt: maybe, commitSha: maybe }))),
    // Both go into a prompt, so they are no longer than the API lets them be.
    context: z.string().max(600).nullish(),
    focus: z.string().max(1000).nullish(),
    // Decides how much a job of the knowledge base reads and costs.
    depth: z.enum(["overview", "thorough"]).nullish(),
    template: maybe,
    created_at: text,
    updated_at: text,
    generated_at: maybe,
    last_error: maybe,
    owner_id: maybe,
  }),
  jobs: z.looseObject({ kb_id: text, kb_title: text, type: text, status: text, created_at: text, backend: maybe, model: maybe, effort: maybe, started_by: maybe }),
  job_events: z.looseObject({ job_id: text, seq: z.number().int(), ts: text, kind: text, message: text, tool: maybe, detail: maybe }),
  users: z.looseObject({
    username: z.string().regex(USERNAME),
    display_name: z.string().min(1).max(80),
    role: z.enum(["member", "editor", "admin"]),
    // Read by `verifyPassword`, which refuses a cost no hash of this app has; here only that it is one line of the right alphabet.
    password_hash: z.string().regex(/^scrypt\$[\w=,]{1,40}\$[\w-]{1,100}\$[\w-]{1,100}$/).nullish(),
    must_change_password: z.number().int().min(0).max(1).optional(),
    disabled_at: maybe,
    created_at: text,
    password_changed_at: maybe,
  }),
  chats: z.looseObject({
    title: text,
    scope: json(z.array(z.string())),
    model: maybe,
    effort: maybe,
    backend: maybe,
    agent_session_id: maybe,
    created_at: text,
    updated_at: text,
    owner_id: maybe,
    // The hash of a guest's cookie, never the cookie.
    guest_id: z.string().regex(/^[0-9a-f]{64}$/).nullish(),
    session_code: z.number().int().min(0).max(1).optional(),
  }),
  chat_messages: z.looseObject({
    chat_id: text,
    role: z.enum(["user", "assistant"]),
    content: text,
    steps: json(z.array(z.looseObject({ tool: text, detail: text }))),
    model: maybe,
    effort: maybe,
    error: maybe,
    created_at: text,
  }),
  adk_sessions: z.looseObject({ created_at: z.number() }),
  adk_events: z.looseObject({ session_id: text, event_id: text, event: json(z.looseObject({})) }),
};

function checkShapes(data: ArchiveData) {
  for (const [entity, shape] of Object.entries(SHAPES) as [keyof typeof SHAPES, z.ZodType][]) {
    for (const record of data[entity]) {
      const result = shape.safeParse(record);
      if (result.success) continue;
      const issue = result.error.issues[0];
      const id = record.id ?? record.event_id ?? record.job_id;
      throw new Error(`A record of "${entity}"${typeof id === "string" ? ` ("${id}")` : ""} cannot be restored: its field "${issue.path.join(".")}" is not what the app can read.`);
    }
  }
}

/**
 * The settings that say who is let in, and who may spend more on an answer with which models. A
 * restore never takes them from a backup, nor the copy a backend keeps of one (`askModels.<backend>`).
 */
const OPENING_SETTINGS = ["guestAccess", "codeAccess", "askModelChoice", "askModels"];
const opens = (key: unknown) => OPENING_SETTINGS.includes(String(key).split(".")[0]);

/**
 * Makes the records of a backup fit to be the state of this installation, and refuses the ones
 * that cannot be. What a record says is not believed where the files or this installation know
 * better: how many pages a knowledge base has, which connection has a token for its host.
 */
function settle(data: ArchiveData, manifest: BackupManifest) {
  checkShapes(data);
  // Only what this installation decides for itself whatever a backup says: its accounts and one setting.
  const here = archive.dump(["users", "settings"]);
  const pagesOf = new Map(manifest.kbs.map((kb) => [kb.id, Object.keys(kb.files).filter((file) => file !== "kb.json").length]));
  const seen = new Set<string>();
  const withoutConnection: string[] = [];
  for (const kb of data.kbs) {
    const id = checkKbId(kb.id);
    if (seen.has(id)) throw new Error(`The backup has two knowledge bases with the id "${id}".`);
    seen.add(id);
    if (kb.kind !== "repo" && kb.kind !== "system") throw new Error(`"${id}" is neither a repository nor a system.`);
    const chosen = typeof kb.connection_id === "string" ? kb.connection_id : null;
    kb.connection_id = null;
    if (kb.kind === "repo") {
      // Written again from its parts, so that it is an address of a repository and nothing more.
      const parsed = parseRepoUrl(String(kb.repo_url ?? ""));
      kb.repo_url = parsed.url;
      // The connection it had, if this installation has it and it is for that host; else one that is.
      kb.connection_id = connections.forHost(parsed.host, chosen)?.id ?? null;
      if (!kb.connection_id) withoutConnection.push(parsed.url);
    }
    // No job comes back unfinished, so a knowledge base is what its files make it.
    const pages = pagesOf.get(id) ?? 0;
    kb.page_count = pages;
    kb.status = pages > 0 ? "ready" : kb.status === "failed" ? "failed" : "empty";
  }
  for (const id of pagesOf.keys()) {
    if (!seen.has(id)) throw new Error(`The backup has files of "${id}", which is not among its knowledge bases.`);
  }

  let jobsStopped = 0;
  for (const job of data.jobs) {
    checkKey(job.id, "a job");
    if (job.status !== "succeeded" && job.status !== "failed" && job.status !== "cancelled") {
      // An unfinished job would be started again by the server, and every start pays for the agent.
      job.status = "failed";
      job.error = "The job was unfinished when the backup was made. It was not started again.";
      job.finished_at = manifest.createdAt;
      jobsStopped++;
    }
  }

  for (const session of data.adk_sessions) checkKey(session.id, "a session");
  const sessions = new Set(data.adk_sessions.map((s) => s.id));
  let sessionsDropped = 0;
  for (const chat of data.chats) {
    checkKey(chat.id, "a chat");
    // Only the Google ADK backend keeps its conversations in the database. The others keep them
    // in their harness, and a session that is not there may not be asked for.
    if (chat.agent_session_id !== null && !(chat.backend === "adk" && sessions.has(chat.agent_session_id))) {
      chat.agent_session_id = null;
      chat.session_code = 0;
      sessionsDropped++;
    }
  }
  for (const message of data.chat_messages) checkKey(message.id, "a message");

  const accounts = settleAccounts(data, here, manifest);

  data.settings = data.settings.filter((setting) => {
    if (typeof setting.key !== "string" || !/^[A-Za-z]+(\.[a-z0-9_-]+)?$/.test(setting.key)) return false;
    // What a visitor without an account may do is chosen on the installation, not by a backup: see below.
    if (opens(setting.key)) return false;
    let value: unknown;
    try {
      value = JSON.parse(String(setting.value));
    } catch {
      return false;
    }
    if (setting.key === "maxConcurrentJobs") return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 8;
    return typeof value === "string" && value.length <= 200;
  });
  // A backup must not be able to open the installation to guests, the code of its repositories to
  // more readers, or costlier models to those who ask. The choices made here stay; where none was
  // made, the default applies again and an administrator chooses.
  let kept = here.settings.filter((setting) => opens(setting.key));
  // The list of models a chat may pick is in the words of one backend: the plain key is the list of
  // the backend that is active here. When the backup brings another backend, that list is put aside
  // under its backend's name, as a change in Settings does, and the one this installation kept for
  // the backend that comes takes its place: none, if there never was one.
  const backendOf = (settings: ArchiveRecord[]) => {
    try {
      const value: unknown = JSON.parse(String(settings.find((setting) => setting.key === "backend")?.value));
      return typeof value === "string" ? value : DEFAULT_BACKEND;
    } catch {
      return DEFAULT_BACKEND;
    }
  };
  const [was, next] = [backendOf(here.settings), backendOf(data.settings)];
  if (was !== next) {
    const active = kept.find((setting) => setting.key === "askModels");
    const forNext = kept.find((setting) => setting.key === `askModels.${next}`);
    kept = kept.filter((setting) => setting.key !== "askModels" && setting.key !== `askModels.${was}`);
    if (active) kept.push({ ...active, key: `askModels.${was}` });
    kept.push({ key: "askModels", value: forNext ? forNext.value : "[]" });
  }
  data.settings.push(...kept);
  return { jobsStopped, sessionsDropped, withoutConnection, ...accounts };
}

/**
 * Decides which accounts the installation has after the restore, and whose the chats are.
 *
 * An installation without accounts takes the ones of the backup as they are: it is being made from
 * that backup, wikis and all. One that has accounts keeps them, passwords and roles included: a
 * backup is input, and an administrator in it would be a way in. There an account of the backup is
 * the account of the same name here, and one that exists only in the backup comes back disabled,
 * so that its chats have an owner and nobody can sign in to it until an administrator says so.
 */
function settleAccounts(data: ArchiveData, here: ArchiveData, manifest: BackupManifest) {
  const names = new Set<string>();
  const ids = new Set<string>();
  for (const user of data.users) {
    checkKey(user.id, "an account");
    if (names.has(String(user.username)) || ids.has(String(user.id))) throw new Error(`The backup has two accounts that are "${String(user.username)}".`);
    names.add(String(user.username));
    ids.add(String(user.id));
  }

  /** The id an account of the backup has after the restore; none when it is not restored. */
  const becomes = new Map<string, string>();
  const accountsDisabled: string[] = [];
  if (here.users.length === 0) {
    for (const user of data.users) becomes.set(String(user.id), String(user.id));
  } else {
    const sameName = new Map(here.users.map((user) => [user.username, String(user.id)]));
    const taken = new Set(here.users.map((user) => String(user.id)));
    const kept = [...here.users];
    for (const user of data.users) {
      const local = sameName.get(user.username);
      if (local) {
        becomes.set(String(user.id), local);
      } else if (!taken.has(String(user.id))) {
        // Under the id of another account here it would be that account: it is left out, and its chats are handed on below.
        user.disabled_at ??= manifest.createdAt;
        kept.push(user);
        becomes.set(String(user.id), String(user.id));
        accountsDisabled.push(String(user.username));
      }
    }
    data.users = kept;
  }

  // Who added a knowledge base and who asked for a job follow their accounts; where the account is not restored, nobody did.
  const account = (id: unknown) => (typeof id === "string" ? (becomes.get(id) ?? null) : null);
  for (const kb of data.kbs) kb.owner_id = account(kb.owner_id);
  for (const job of data.jobs) job.started_by = account(job.started_by);

  // A chat nobody would find again goes to the oldest administrator who can sign in, as the chats
  // made before there were accounts went to the first account.
  const heir = data.users.find((user) => user.role === "admin" && user.disabled_at == null)?.id ?? null;
  for (const chat of data.chats) {
    chat.owner_id = typeof chat.owner_id === "string" ? (becomes.get(chat.owner_id) ?? null) : null;
    if (chat.owner_id) chat.guest_id = null;
    else if (chat.guest_id == null && data.users.length > 0) chat.owner_id = heir;
  }
  return { accounts: data.users.length, accountsDisabled };
}

/**
 * Makes this installation what a backup holds: its knowledge bases, jobs, chats and settings take
 * the place of the ones here. The connections of this installation stay. Run it while the server
 * is stopped: a running server keeps what it has read.
 *
 * An installation that has anything is replaced only when `replace` says so, and is backed up
 * first. Nothing is changed before the whole backup has been read and checked.
 */
export async function restoreBackup(source: string, options: { replace?: boolean } = {}): Promise<RestoreResult> {
  const from = path.resolve(source);
  const manifest = readManifest(from);
  const data = Object.fromEntries(ARCHIVE_ENTITIES.map((entity) => [entity, readRecords(from, entity)])) as ArchiveData;
  const settled = settle(data, manifest);

  const occupied = kbs.list().length > 0 || chats.list().length > 0 || jobs.list(1).length > 0;
  if (occupied && !options.replace) {
    throw new Error("This installation has knowledge bases, chats or jobs already. Restoring replaces them; say so with --replace (they are backed up first).");
  }

  // The files come in beside the ones that are here, each checked against the manifest on its way.
  const incoming = path.join(DATA_DIR, "kbs.restoring");
  const outgoing = path.join(DATA_DIR, "kbs.replaced");
  const clear = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  clear(incoming);
  clear(outgoing);
  let previous: string | null = null;
  try {
    mkdirSync(incoming, { recursive: true });
    for (const kb of manifest.kbs) {
      const names = new Set<string>();
      for (const [rel, hash] of Object.entries(kb.files)) {
        checkFilePath(rel);
        if (names.has(rel.toLowerCase())) throw new Error(`"${kb.id}" has two files named "${rel}" but for upper and lower case.`);
        names.add(rel.toLowerCase());
        const file = path.join(from, "kbs", kb.id, rel);
        if (!existsSync(file) || !lstatSync(file).isFile()) throw new Error(`The backup lacks the file ${kb.id}/${rel}.`);
        const content = readFileSync(file);
        if (sha256(content) !== hash) throw new Error(`The file ${kb.id}/${rel} is not the one that was backed up: its checksum differs.`);
        const to = path.join(incoming, kb.id, rel);
        if (!inside(path.join(incoming, kb.id), to)) throw new Error(`"${rel}" cannot be a file of a knowledge base.`);
        mkdirSync(path.dirname(to), { recursive: true });
        writeFileSync(to, content);
      }
    }
    if (occupied) previous = (await createBackup(freshDir("before-restore"))).dir;

    try {
      await moveFolder(KB_DIR, outgoing);
    } catch (e) {
      throw new Error(`The knowledge bases in "${KB_DIR}" could not be moved aside (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}): a program has that folder open. Close it and restore again; nothing was replaced.`);
    }
    try {
      await moveFolder(incoming, KB_DIR);
      archive.restore(data);
    } catch (e) {
      // Back to what was here: the records are restored all or none, and the old files are still whole.
      if (existsSync(KB_DIR)) clear(KB_DIR);
      await moveFolder(outgoing, KB_DIR);
      throw e;
    }
  } finally {
    clear(incoming);
  }
  clear(outgoing);

  // A clone of a knowledge base that is gone is of no use; one that is back is fetched again when it is updated.
  const ids = new Set(data.kbs.map((kb) => kb.id));
  for (const entry of readdirSync(REPO_DIR)) if (!ids.has(entry)) clear(path.join(REPO_DIR, entry));
  // The index says what the files were; these are other files, also where the stamp is the same.
  resetIndex();
  await syncIndex();
  await writeCatalog();
  return { manifest, kbs: data.kbs.length, chats: data.chats.length, previous, ...settled };
}
