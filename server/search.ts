import { db, kbs } from "./db.ts";
import { interfaceKey, kbDir, listPages, readInterfaces, readPage } from "./kb.ts";

// Full-text search over every knowledge base. Navigation by catalog and index stops being enough
// when there are hundreds of knowledge bases, and an agent that reaches the wikis over MCP has no grep.
//
// The same module keeps the relationship graph: who provides and who consumes each interface, from
// the lists in every repository's interfaces.md.
//
// Both are derived data, rebuilt from the Markdown files whenever a knowledge base is published.
// Nothing reads them as a source of truth, so instead of migrating them the tables are dropped and
// rebuilt when SCHEMA_VERSION changes.

// 3: a page whose frontmatter is not YAML has its title and summary read, and its text indexed without the frontmatter.
const SCHEMA_VERSION = "3";
const SCHEMA_KEY = "__schema__";

type Row = Record<string, any>;

{
  let current: string | undefined;
  try {
    current = (db.prepare("SELECT stamp FROM kb_index_state WHERE kb_id = ?").get(SCHEMA_KEY) as Row | undefined)?.stamp;
  } catch {
    // The table does not exist yet.
  }
  if (current !== SCHEMA_VERSION) {
    db.exec("DROP TABLE IF EXISTS kb_sections; DROP TABLE IF EXISTS kb_interfaces; DROP TABLE IF EXISTS kb_index_state;");
  }
}
// `terms` holds the parts of camelCase identifiers found in the body, so that "plugin" finds
// "registerPlugin". Porter stemming makes "hooks" match "hook"; the wikis are written in English.
//
// kb_interfaces is the relationship graph: one row per entry of the `provides` and `consumes` lists
// in a repository's interfaces.md. `key` and `qualifier` are the normalised name (see interfaceKey),
// which is what two repositories are joined on. kb_index_state.interfaces says whether the knowledge
// base declares such lists at all, to tell "consumes nothing" from "written before the lists existed".
db.exec(`
  CREATE TABLE IF NOT EXISTS kb_index_state (
    kb_id TEXT PRIMARY KEY, stamp TEXT NOT NULL, interfaces INTEGER NOT NULL DEFAULT 0
  );
  CREATE VIRTUAL TABLE IF NOT EXISTS kb_sections USING fts5(
    kb_id UNINDEXED, path UNINDEXED, page_title, heading, body, terms,
    tokenize = 'porter unicode61'
  );
  CREATE TABLE IF NOT EXISTS kb_interfaces (
    kb_id TEXT NOT NULL, direction TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
    key TEXT NOT NULL, qualifier TEXT NOT NULL, note TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS kb_interfaces_key ON kb_interfaces(key);
  CREATE INDEX IF NOT EXISTS kb_interfaces_kb ON kb_interfaces(kb_id);
`);
db.prepare("INSERT OR IGNORE INTO kb_index_state (kb_id, stamp) VALUES (?, ?)").run(SCHEMA_KEY, SCHEMA_VERSION);

// ---------------------------------------------------------------- sections

export interface Section {
  /** Heading level, 1-3; 0 for text before the first heading. */
  level: number;
  /** The heading's own text; empty for text before the first heading. */
  title: string;
  /** Headings from level 2 down, joined with " › "; empty for the page's opening section. */
  path: string;
  /** Index of the section's first line (its heading) in the page content. */
  start: number;
  /** Text under the heading, up to the next heading of level 1-3. */
  text: string;
}

const MAX_HEADING_LEVEL = 3;

/** Splits a page into sections at headings of level 1-3. Lines inside code fences are never headings. */
export function splitSections(content: string): Section[] {
  const lines = content.split(/\r?\n/);
  const sections: Section[] = [];
  const trail: string[] = []; // trail[level] = the heading currently open at that level
  let current: Section & { lines: string[] } = { level: 0, title: "", path: "", start: 0, text: "", lines: [] };
  let fence: string | null = null;
  const close = () => {
    current.text = current.lines.join("\n").trim();
    if (current.level > 0 || current.text) sections.push(current);
  };
  lines.forEach((line, i) => {
    const mark = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark) {
      if (!fence) fence = mark[0];
      else if (mark[0] === fence) fence = null;
    }
    const heading = fence || mark ? null : /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!heading || heading[1].length > MAX_HEADING_LEVEL) {
      current.lines.push(line);
      return;
    }
    close();
    const level = heading[1].length;
    trail.length = level;
    trail[level] = heading[2];
    current = {
      level,
      title: heading[2],
      // The level 1 heading repeats the page title, so it is left out of the path.
      path: trail.slice(2).filter(Boolean).join(" › "),
      start: i,
      text: "",
      lines: [],
    };
  });
  close();
  return sections;
}

/**
 * The part of a page under one heading, including its subsections. The heading is matched by its
 * own text or by its full path, ignoring case. Returns null when the page has no such heading.
 */
export function extractSection(content: string, heading: string): string | null {
  const wanted = heading.trim().replace(/^#+\s*/, "").toLowerCase();
  const sections = splitSections(content);
  const index = sections.findIndex(
    (s) => s.level > 0 && (s.title.toLowerCase() === wanted || s.path.toLowerCase() === wanted),
  );
  if (index < 0) return null;
  const next = sections.findIndex((s, i) => i > index && s.level > 0 && s.level <= sections[index].level);
  const lines = content.split(/\r?\n/);
  return lines
    .slice(sections[index].start, next < 0 ? lines.length : sections[next].start)
    .join("\n")
    .trim();
}

// ---------------------------------------------------------------- indexing

function identifierParts(text: string): string {
  const parts = new Set<string>();
  for (const word of text.match(/\b[A-Za-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+\b/g) ?? []) {
    for (const part of word.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(" ")) {
      if (part.length > 2) parts.add(part);
    }
  }
  return [...parts].join(" ");
}

const stampOf = (kb: { generatedAt: string | null; pageCount: number }) => `${kb.generatedAt ?? ""}|${kb.pageCount}`;

export function removeKbIndex(id: string) {
  db.prepare("DELETE FROM kb_sections WHERE kb_id = ?").run(id);
  db.prepare("DELETE FROM kb_interfaces WHERE kb_id = ?").run(id);
  db.prepare("DELETE FROM kb_index_state WHERE kb_id = ?").run(id);
}

/**
 * Forgets the index of every knowledge base, so that `syncIndex` builds it again from the files.
 * For when the files were replaced as a whole (a restored backup): the stamp of a knowledge base
 * says when it was generated, not what its files are.
 */
export function resetIndex() {
  db.exec("DELETE FROM kb_sections; DELETE FROM kb_interfaces;");
  db.prepare("DELETE FROM kb_index_state WHERE kb_id <> ?").run(SCHEMA_KEY);
}

/** Rebuilds the index rows of one knowledge base from its files. */
export async function indexKb(id: string): Promise<number> {
  const kb = kbs.get(id);
  if (!kb) {
    removeKbIndex(id);
    return 0;
  }
  const rows: [string, string, string, string, string][] = [];
  for (const meta of await listPages(kbDir(id))) {
    const page = await readPage(id, meta.path);
    if (!page) continue;
    const sections = splitSections(page.content);
    // The summary is the best one-line description of a page; it is indexed with the opening section.
    const opening = sections.find((s) => s.path === "");
    if (opening) opening.text = `${page.summary}\n\n${opening.text}`.trim();
    else if (page.summary) sections.unshift({ level: 0, title: "", path: "", start: 0, text: page.summary });
    for (const section of sections) {
      if (section.text) rows.push([page.path, page.title, section.path, section.text, identifierParts(section.text)]);
    }
  }
  const interfaces = await readInterfaces(kbDir(id));
  const insert = db.prepare(
    "INSERT INTO kb_sections (kb_id, path, page_title, heading, body, terms) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const insertInterface = db.prepare(
    "INSERT INTO kb_interfaces (kb_id, direction, kind, name, key, qualifier, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  db.exec("BEGIN");
  try {
    removeKbIndex(id);
    for (const row of rows) insert.run(id, ...row);
    for (const direction of ["provides", "consumes"] as const) {
      for (const entry of interfaces[direction]) {
        const { key, qualifier } = interfaceKey(entry.kind, entry.name);
        insertInterface.run(id, direction, entry.kind, entry.name, key, qualifier, entry.note);
      }
    }
    db.prepare("INSERT INTO kb_index_state (kb_id, stamp, interfaces) VALUES (?, ?, ?)").run(
      id,
      stampOf(kb),
      interfaces.declared ? 1 : 0,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return rows.length;
}

/**
 * Brings the index in line with the knowledge bases that exist: indexes the ones that are new or
 * were published since they were last indexed, and forgets the ones that were deleted.
 */
export async function syncIndex(): Promise<{ indexed: number; removed: number }> {
  const state = new Map(
    (db.prepare("SELECT kb_id, stamp FROM kb_index_state WHERE kb_id <> ?").all(SCHEMA_KEY) as Row[]).map((r) => [
      r.kb_id as string,
      r.stamp as string,
    ]),
  );
  let indexed = 0;
  let removed = 0;
  for (const kb of kbs.list()) {
    const stamp = state.get(kb.id);
    state.delete(kb.id);
    if (kb.pageCount === 0) {
      if (stamp !== undefined) (removeKbIndex(kb.id), removed++);
    } else if (stamp !== stampOf(kb)) {
      await indexKb(kb.id);
      indexed++;
    }
  }
  for (const id of state.keys()) (removeKbIndex(id), removed++);
  return { indexed, removed };
}

// --------------------------------------------------------------- searching

export interface SearchHit {
  kbId: string;
  /** Page path inside the knowledge base. */
  path: string;
  pageTitle: string;
  /** Heading path of the matching section; empty for the page's opening section. */
  heading: string;
  snippet: string;
}

/** Words that say nothing about what is being looked for. */
export const STOPWORDS = new Set(
  "a an and are as at be by do does for from how in is it of on or that the this to what when where which who why with".split(" "),
);

/**
 * Turns free text into an FTS5 query. Every word becomes a quoted phrase, so punctuation in it is
 * never read as query syntax ("/api/kbs/:id" matches the tokens api, kbs, id next to each other).
 * The words are joined with OR and left to BM25: a section with all of them still ranks first, and
 * a rare name is not lost because the question around it used a word the section does not.
 */
function matchExpression(query: string): string | null {
  const words = query
    .split(/\s+/)
    .map((word) => word.replace(/"/g, ""))
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const significant = words.filter((word) => !STOPWORDS.has(word.toLowerCase()));
  const chosen = (significant.length > 0 ? significant : words).slice(0, 16);
  return chosen.length > 0 ? chosen.map((word) => `"${word}"`).join(" OR ") : null;
}

/** Every knowledge base in the list plus, for systems, everything they are composed from. */
export function expandScope(ids: string[]): string[] {
  const all = new Map(kbs.list().map((kb) => [kb.id, kb]));
  const seen = new Set<string>();
  const visit = (id: string) => {
    const kb = all.get(id);
    if (!kb || seen.has(id)) return;
    seen.add(id);
    kb.sources.forEach((s) => visit(s.id));
  };
  ids.forEach(visit);
  return [...seen];
}

const MAX_HITS_PER_PAGE = 2;

/**
 * Ranked sections matching the query. `scope` is a list of knowledge base ids, already expanded;
 * an empty list searches everything.
 */
export function search(query: string, scope: string[] = [], limit = 8): SearchHit[] {
  const match = matchExpression(query);
  if (!match) return [];
  const inScope = scope.length > 0 ? `AND kb_id IN (${scope.map(() => "?").join(", ")})` : "";
  // Column weights: a match in a heading counts most, then the page title and identifier parts, then the body.
  const rows = db
    .prepare(
      `SELECT kb_id, path, page_title, heading, snippet(kb_sections, 4, '', '', ' … ', 40) AS snippet
       FROM kb_sections
       WHERE kb_sections MATCH ? ${inScope}
       ORDER BY bm25(kb_sections, 0.0, 0.0, 2.0, 6.0, 1.0, 2.0)
       LIMIT ?`,
    )
    // Extra rows are fetched because the per-page cap drops some.
    .all(match, ...scope, limit * 4) as Row[];
  const hits: SearchHit[] = [];
  const perPage = new Map<string, number>();
  for (const r of rows) {
    const page = `${r.kb_id}/${r.path}`;
    if ((perPage.get(page) ?? 0) >= MAX_HITS_PER_PAGE) continue;
    perPage.set(page, (perPage.get(page) ?? 0) + 1);
    hits.push({
      kbId: r.kb_id,
      path: r.path,
      pageTitle: r.page_title,
      heading: r.heading,
      snippet: String(r.snippet).replace(/\s+/g, " ").trim(),
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

// ----------------------------------------------------------- relationships

export interface InterfaceRow {
  kbId: string;
  direction: "provides" | "consumes";
  kind: string;
  name: string;
  key: string;
  qualifier: string;
  note: string;
}

/** One repository consuming what another provides. */
export interface Edge {
  consumer: InterfaceRow;
  provider: InterfaceRow;
}

export interface Relationships {
  /** Both ends are inside the set that was asked about. */
  internal: Edge[];
  /** Consumed inside the set, provided by a knowledge base outside it. */
  outbound: Edge[];
  /** Provided inside the set, consumed by a knowledge base outside it. */
  inbound: Edge[];
  /** Consumed inside the set and provided by no knowledge base: external, or not generated yet. */
  unprovided: InterfaceRow[];
  /** Provided inside the set with no known consumer. */
  unconsumed: InterfaceRow[];
  /** Provided and consumed by the same repository (a monorepo whose parts talk to each other), and by no other. */
  withinRepository: InterfaceRow[];
}

const toInterface = (r: Row): InterfaceRow => ({
  kbId: r.kb_id,
  direction: r.direction,
  kind: r.kind,
  name: r.name,
  key: r.key,
  qualifier: r.qualifier,
  note: r.note,
});

function interfaceRows(column: "kb_id" | "key", values: string[]): InterfaceRow[] {
  const rows: InterfaceRow[] = [];
  // SQLite limits the number of bound parameters, so long lists go in slices.
  for (let i = 0; i < values.length; i += 400) {
    const slice = values.slice(i, i + 400);
    const found = db
      .prepare(`SELECT * FROM kb_interfaces WHERE ${column} IN (${slice.map(() => "?").join(", ")}) ORDER BY kb_id, kind, name`)
      .all(...slice) as Row[];
    rows.push(...found.map(toInterface));
  }
  return rows;
}

/** An endpoint written without a method matches any method; everything else must be identical. */
const sameInterface = (a: InterfaceRow, b: InterfaceRow) =>
  a.kind === b.kind && a.key === b.key && (a.qualifier === b.qualifier || !a.qualifier || !b.qualifier);

/** Of the given knowledge bases, the ones whose interfaces.md has no machine-readable lists. */
export function withoutInterfaceLists(ids: string[]): string[] {
  const declared = new Set(
    (db.prepare("SELECT kb_id FROM kb_index_state WHERE interfaces = 1").all() as Row[]).map((r) => r.kb_id as string),
  );
  return ids.filter((id) => !declared.has(id));
}

/**
 * The relationships of a set of knowledge bases, by joining what one repository consumes with what
 * another provides. A match needs the same kind and the same normalised name; nothing is inferred.
 */
export function relationships(ids: string[]): Relationships {
  const inside = new Set(ids);
  const own = interfaceRows("kb_id", ids);
  const candidates = interfaceRows("key", [...new Set(own.map((row) => row.key))]);
  const result: Relationships = { internal: [], outbound: [], inbound: [], unprovided: [], unconsumed: [], withinRepository: [] };
  for (const row of own) {
    const opposite = row.direction === "consumes" ? "provides" : "consumes";
    const matching = candidates.filter((c) => c.direction === opposite && sameInterface(c, row));
    const others = matching.filter((c) => c.kbId !== row.kbId);
    if (others.length === 0 && matching.length > 0) {
      // Its only counterpart is the repository itself; reported once, from the consuming side.
      if (row.direction === "consumes") result.withinRepository.push(row);
    } else if (others.length === 0) {
      (row.direction === "consumes" ? result.unprovided : result.unconsumed).push(row);
    } else if (row.direction === "consumes") {
      for (const provider of others) (inside.has(provider.kbId) ? result.internal : result.outbound).push({ consumer: row, provider });
    } else {
      // Consumers inside the set were recorded as internal edges from their own side.
      for (const consumer of others) if (!inside.has(consumer.kbId)) result.inbound.push({ consumer, provider: row });
    }
  }
  return result;
}

/**
 * Who provides and who consumes an interface with this name, in any knowledge base. `similar` is
 * filled only when nothing has exactly this name: entries whose name contains it.
 */
export function findInterfaces(name: string): { exact: InterfaceRow[]; similar: InterfaceRow[] } {
  // The same text normalises differently by kind ("GET /orders/:id" as an endpoint, "pkg@1" as a package).
  const keys = [...new Set(["package", "http-endpoint", "other"].map((kind) => interfaceKey(kind, name).key))].filter(Boolean);
  const exact = interfaceRows("key", keys);
  if (exact.length > 0 || keys.length === 0) return { exact, similar: [] };
  const pattern = `%${interfaceKey("other", name).key.replace(/[\\%_]/g, "\\$&")}%`;
  const similar = db
    .prepare("SELECT * FROM kb_interfaces WHERE key LIKE ? ESCAPE '\\' ORDER BY kb_id, kind, name LIMIT 40")
    .all(pattern) as Row[];
  return { exact: [], similar: similar.map(toInterface) };
}
