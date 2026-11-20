import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { templateName } from "../shared/templates.ts";
import type { Kb, KbPage, KbPageMeta } from "../shared/types.ts";
import { KB_DIR } from "./config.ts";
import { kbs } from "./db.ts";

// A knowledge base is a folder of Markdown files:
//
//   data/kbs/<kb-id>/
//     kb.json          provenance written by the server (source repo, commit, sources)
//     index.md         entry point: what this is + a catalog of pages with one-line summaries
//     architecture.md, interfaces.md, components/*.md, ...
//
// Every page starts with YAML frontmatter (title, summary, order, sources).
// The same files serve the web UI and any agent that can read a directory.

export const kbDir = (id: string) => path.join(KB_DIR, id);

/** Resolves a relative path inside a root and refuses anything that escapes it. */
export function resolveInside(root: string, rel: string): string | null {
  const full = path.resolve(root, rel);
  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return full;
}

export function isInside(root: string, target: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function walkMarkdown(root: string, dir = root): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkMarkdown(root, full)));
    else if (entry.name.toLowerCase().endsWith(".md")) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  return out;
}

function parsePage(relPath: string, raw: string): KbPage & { order: number } {
  let data: Record<string, unknown> = {};
  let content = raw;
  try {
    const parsed = matter(raw);
    data = parsed.data;
    content = parsed.content;
  } catch {
    // Broken frontmatter must not hide the page: show it as-is.
  }
  const h1 = /^#\s+(.+)$/m.exec(content)?.[1]?.trim();
  const fallbackTitle = path.basename(relPath, ".md").replace(/[-_]/g, " ");
  const isIndex = relPath.toLowerCase() === "index.md";
  const order = typeof data.order === "number" ? data.order : isIndex ? 0 : 500;
  return {
    path: relPath,
    title: String(data.title ?? h1 ?? fallbackTitle),
    summary: String(data.summary ?? ""),
    sources: Array.isArray(data.sources) ? data.sources.map(String) : [],
    content: content.trim(),
    order: isIndex ? Math.min(order, 0) : order,
  };
}

export async function listPages(root: string): Promise<KbPageMeta[]> {
  if (!existsSync(root)) return [];
  const pages: KbPageMeta[] = [];
  for (const rel of await walkMarkdown(root)) {
    const page = parsePage(rel, await readFile(path.join(root, rel), "utf8"));
    pages.push({ path: page.path, title: page.title, summary: page.summary, order: page.order });
  }
  // Top-level pages first, then folders; inside each group by declared order.
  return pages.sort(
    (a, b) =>
      Number(a.path.includes("/")) - Number(b.path.includes("/")) ||
      path.posix.dirname(a.path).localeCompare(path.posix.dirname(b.path)) ||
      a.order - b.order ||
      a.title.localeCompare(b.title),
  );
}

export async function readPage(id: string, relPath: string): Promise<KbPage | null> {
  const full = resolveInside(kbDir(id), relPath);
  if (!full || !full.toLowerCase().endsWith(".md") || !existsSync(full)) return null;
  const { order: _order, ...page } = parsePage(relPath, await readFile(full, "utf8"));
  return page;
}

/** Atomically replaces a KB folder with the staging folder a job has just finished writing. */
export async function promoteStaging(stagingDir: string, id: string) {
  const target = kbDir(id);
  await rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  try {
    await rename(stagingDir, target);
  } catch {
    // rename fails across volumes or when something still holds the folder open (Windows)
    await cp(stagingDir, target, { recursive: true });
    await rm(stagingDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Starts a staging folder, optionally seeded with the current pages (for incremental updates). */
export async function prepareStaging(stagingDir: string, seedFromKbId?: string) {
  await rm(stagingDir, { recursive: true, force: true });
  await mkdir(stagingDir, { recursive: true });
  if (seedFromKbId && existsSync(kbDir(seedFromKbId))) {
    await cp(kbDir(seedFromKbId), stagingDir, {
      recursive: true,
      filter: (src) => path.basename(src) !== "kb.json",
    });
  }
}

/** Machine-readable provenance next to the pages, so an agent can tell how fresh a wiki is. */
export async function writeManifest(kb: Kb, pages: KbPageMeta[]) {
  const interfaces = kb.kind === "repo" ? await readInterfaces(kbDir(kb.id)) : null;
  const manifest = {
    id: kb.id,
    kind: kb.kind,
    title: kb.title,
    description: kb.description,
    generatedAt: kb.generatedAt,
    repository: kb.kind === "repo" ? { url: kb.repoUrl, branch: kb.branch, commit: kb.commitSha } : undefined,
    composedFrom: kb.kind === "system" ? kb.sources : undefined,
    // Which architecture description template the pages follow (system knowledge bases only).
    template: kb.kind === "system" ? { id: kb.template, name: templateName(kb.template) } : undefined,
    // What the repository provides and consumes, as listed in the frontmatter of interfaces.md.
    interfaces: interfaces?.declared ? { provides: interfaces.provides, consumes: interfaces.consumes } : undefined,
    pages,
  };
  await writeFile(path.join(kbDir(kb.id), "kb.json"), JSON.stringify(manifest, null, 2));
}

/**
 * How knowledge bases nest: a system is the parent of what it is composed from. `top` are the systems
 * that are not part of another system, `loose` the repositories that are not part of any system.
 */
export function hierarchy(all: Kb[]) {
  const parents = new Map<string, string[]>();
  for (const kb of all) {
    for (const source of kb.sources) parents.set(source.id, [...(parents.get(source.id) ?? []), kb.id]);
  }
  return {
    parents,
    top: all.filter((kb) => kb.kind === "system" && !parents.has(kb.id)),
    loose: all.filter((kb) => kb.kind === "repo" && !parents.has(kb.id)),
  };
}

/**
 * CATALOG.md at the root of all knowledge bases: the first file a question-answering agent reads.
 * Catalog -> a KB's index.md -> a page is how the files are navigated. The catalog is a hierarchy,
 * not a list of everything: a repository that belongs to a system appears only as an id under that
 * system, so the file stays short when hundreds of repositories are grouped into systems.
 */
export async function writeCatalog() {
  const ready = kbs.list().filter((kb) => kb.status === "ready" || kb.pageCount > 0);
  const byId = new Map(ready.map((kb) => [kb.id, kb]));
  const { top, loose } = hierarchy(ready);
  const entry = (kb: Kb, origin: string) =>
    `- [${kb.title}](${kb.id}/index.md) — \`${kb.id}/\` — ${kb.description || "no description"} (${origin})`;
  const system = (kb: Kb, indent: string, seen: Set<string>): string[] => {
    const members = kb.sources.map((s) => byId.get(s.id)).filter((m): m is Kb => !!m);
    const repos = members.filter((m) => m.kind === "repo");
    const lines = [indent + entry(kb, templateName(kb.template))];
    if (repos.length > 0) lines.push(`${indent}  - Repositories: ${repos.map((m) => `\`${m.id}/\``).join(", ")}`);
    for (const nested of members.filter((m) => m.kind === "system" && !seen.has(m.id))) {
      lines.push(...system(nested, `${indent}  `, new Set([...seen, nested.id])));
    }
    return lines;
  };
  const section = (title: string, lines: string[]) => (lines.length === 0 ? "" : `## ${title}\n\n${lines.join("\n")}\n\n`);
  const body =
    `# Knowledge base catalog\n\n` +
    `Each knowledge base is a folder \`<id>/\` with an \`index.md\` (what it is, and every page with a one-line summary) ` +
    `and a \`kb.json\` (provenance; for a repository also the interfaces it provides and consumes).\n\n` +
    `The catalog is a hierarchy. A system knowledge base describes how several repositories work together; it follows one ` +
    `architecture template (C4 model, arc42 or 4+1 views), which decides its page names, and \`index.md\` and \`integration.md\` ` +
    `exist in all of them. The repositories of a system are listed under it by id only: the system's \`index.md\` says what ` +
    `each one is, and \`<id>/index.md\` is the repository's own entry page. Start from a system for a question that spans ` +
    `repositories, and from a repository for a question about one codebase.\n\n` +
    section("Systems", top.flatMap((kb) => system(kb, "", new Set([kb.id])))) +
    section(
      "Repositories that are not part of any system",
      loose.map((kb) => entry(kb, `repository ${kb.repoUrl}${kb.commitSha ? ` @ ${kb.commitSha.slice(0, 10)}` : ""}`)),
    );
  await writeFile(path.join(KB_DIR, "CATALOG.md"), body);
}

export async function removeKbFiles(id: string) {
  await rm(kbDir(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// -------------------------------------------------------------- interfaces

// interfaces.md of a repository knowledge base carries, in its frontmatter, the machine-readable form
// of what the repository provides and consumes. The lists are joined across repositories by kind and
// name ("who consumes this topic"), so the kinds are a closed vocabulary and names are normalised.

export const INTERFACES_PAGE = "interfaces.md";

export const INTERFACE_KINDS = [
  "package",
  "http-endpoint",
  "rpc-service",
  "topic",
  "datastore",
  "cli",
  "service",
  "other",
] as const;

export type InterfaceKind = (typeof INTERFACE_KINDS)[number];

export interface InterfaceEntry {
  kind: InterfaceKind;
  /** The identifier as the agent wrote it. */
  name: string;
  note: string;
}

export interface InterfacesReport {
  /** False when the knowledge base has no interfaces.md at all. */
  exists: boolean;
  /** True when the frontmatter has both lists, even if some entries in them are invalid. */
  declared: boolean;
  provides: InterfaceEntry[];
  consumes: InterfaceEntry[];
  /** What is wrong with the lists, in words an agent can act on. Empty when they are valid. */
  problems: string[];
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);

/**
 * The form of an interface name that two repositories are matched on. `qualifier` is the HTTP method
 * of an endpoint (empty when not given, which matches any method) and empty for every other kind.
 */
export function interfaceKey(kind: string, name: string): { key: string; qualifier: string } {
  let key = name
    .trim()
    .replace(/^[`'"]+|[`'"]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  let qualifier = "";
  if (kind === "package") {
    // "fastify-plugin@^6.0.0" and "fastify-plugin ^6.0.0" are the package fastify-plugin.
    key = key
      .split(" ")[0]
      .replace(/[`'"]/g, "")
      .replace(/^(@?[^@]+)@.*$/, "$1");
  } else if (kind === "http-endpoint") {
    const [first, ...rest] = key.split(" ");
    if (rest.length > 0 && (HTTP_METHODS.has(first) || first === "any" || first === "*")) {
      qualifier = HTTP_METHODS.has(first) ? first : "";
      key = rest.join(" ");
    }
    key = key
      .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/, "")
      .replace(/[?#].*$/, "")
      .split("/")
      // Path parameters are spelled :id, {id}, <id> or [id]; they all mean "one segment".
      .map((segment) => (/^(:.+|\{.+\}|<.+>|\[.+\])$/.test(segment) ? "{}" : segment))
      .join("/")
      .replace(/(.)\/$/, "$1");
  }
  return { key, qualifier };
}

function parseEntries(list: unknown, label: string, problems: string[]): InterfaceEntry[] {
  if (!Array.isArray(list)) {
    problems.push(`\`${label}\` is missing from the frontmatter or is not a list (write \`${label}: []\` when there is nothing to list).`);
    return [];
  }
  const entries: InterfaceEntry[] = [];
  const seen = new Set<string>();
  list.forEach((item, i) => {
    const where = `\`${label}\` entry ${i + 1}`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      problems.push(`${where} is not a mapping with \`kind\` and \`name\`.`);
      return;
    }
    const { kind, name, note } = item as Record<string, unknown>;
    if (typeof name !== "string" && typeof name !== "number") {
      problems.push(`${where} has no \`name\` string.`);
      return;
    }
    const text = String(name).trim();
    if (!text) {
      problems.push(`${where} has an empty \`name\`.`);
      return;
    }
    if (typeof kind !== "string" || !(INTERFACE_KINDS as readonly string[]).includes(kind)) {
      problems.push(`${where} ("${text}") has kind "${String(kind)}"; it must be one of ${INTERFACE_KINDS.join(", ")}.`);
      return;
    }
    const { key, qualifier } = interfaceKey(kind, text);
    const id = `${kind} ${qualifier} ${key}`;
    if (seen.has(id)) return;
    seen.add(id);
    entries.push({ kind: kind as InterfaceKind, name: text, note: typeof note === "string" ? note.trim() : "" });
  });
  return entries;
}

/** Reads and checks the interface lists of the knowledge base in `root` (a published folder or a staging one). */
export async function readInterfaces(root: string): Promise<InterfacesReport> {
  const file = path.join(root, INTERFACES_PAGE);
  if (!existsSync(file)) return { exists: false, declared: false, provides: [], consumes: [], problems: [] };
  let data: Record<string, unknown>;
  try {
    data = matter(await readFile(file, "utf8")).data;
  } catch (e) {
    const reason = (e as Error).message.split("\n")[0];
    return { exists: true, declared: false, provides: [], consumes: [], problems: [`The frontmatter is not valid YAML: ${reason}`] };
  }
  const problems: string[] = [];
  const provides = parseEntries(data.provides, "provides", problems);
  const consumes = parseEntries(data.consumes, "consumes", problems);
  return { exists: true, declared: Array.isArray(data.provides) && Array.isArray(data.consumes), provides, consumes, problems };
}
