import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import type { KbCoverage, KbCoverageUnit, KbDepth } from "../shared/types.ts";
import { isLarge, isProductSource, OWN_PAGE_SHARE, type Inventory, type Unit } from "./inventory.ts";
import { listPages } from "./kb.ts";

// What the wiki of a repository covers, by the server's count of where the source is: which large
// parts have a page, and how much of a part's code the agent opened before it wrote about it. The
// wiki of a large repository written at the thorough depth is held to it (a part without a page and
// a page written from a listing go back to the agent), and every wiki keeps the summary next to
// its pages. It says what was looked at, never how good a page is. No model is asked here.

/**
 * Pages that describe the repository as a whole or cut across it; naming a directory in `sources`
 * there is not a page about it. These are the pages of fixed name in the page set (prompts.ts).
 */
const WHOLE = new Set(["index.md", "architecture.md", "interfaces.md", "flows.md", "data-model.md", "development.md", "glossary.md"]);

export interface CoverageProblems {
  /** Large parts that no page is about and architecture.md does not mention. */
  missing: Unit[];
  /** Parts that have a page, of whose code the agent opened fewer files than `need`. */
  unread: { unit: Unit; page: string; read: number; need: number }[];
}

/** How many files of a part the agent must have opened before a page about it counts as read from code. */
export const filesToRead = (unit: Unit) => Math.min(12, Math.max(3, Math.ceil(unit.files * 0.03)), unit.files);

const within = (dir: string, file: string) => file === dir || file.startsWith(`${dir}/`);
const tidy = (source: string) => source.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");

/**
 * What a job's reads do to the count of the pages it started from. The earlier count has no paths,
 * so a job that opens the same files again cannot be told from one that opens new ones: an update,
 * which revises the pages a change concerns, leaves the count of a part as it was (`keep`), and
 * only a job that reads a part in order to write about it adds to it (`add`).
 */
export type Carry = "add" | "keep";

/** How many files of each part were opened for the pages as they are; a part cannot have more read than it has. */
function readCounter(reads: Iterable<string>, earlier: KbCoverage | null, carry: Carry): (unit: Unit) => number {
  const opened = [...new Set([...reads].map(tidy))];
  const before = new Map((earlier?.units ?? []).map((unit) => [unit.path, unit.read]));
  return (unit) => {
    const now = opened.filter((file) => within(unit.path, file)).length;
    const was = before.get(unit.path);
    return Math.min(unit.files, was === undefined ? now : carry === "keep" ? was : was + now);
  };
}

/**
 * The Coverage section of architecture.md, where a part without a page is given its reason. Only
 * there does a name count: anywhere else on the page a module called `http` or `core` is named by
 * every other sentence.
 */
function coverageSection(architecture: string): string {
  const lines = architecture.split("\n");
  const start = lines.findIndex((line) => /^#{2,4}\s+Coverage\b/i.test(line));
  if (start < 0) return "";
  const level = /^#+/.exec(lines[start])![0].length;
  const end = lines.findIndex((line, i) => i > start && new RegExp(`^#{1,${level}}\\s`).test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

/** Whether a text names a directory as a path of its own, not as part of a longer one (`http` in `http-server`). */
function names(text: string, dir: string): boolean {
  const escaped = dir.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`);
  return new RegExp(`(^|[^\\w./-])${escaped}/?($|[^\\w./-])`, "m").test(text);
}

/**
 * What the pages in a folder have about each large part of the source.
 *
 * @param reads the files of the repository the agent opened in this job, relative to its root
 * @param earlier the summary of the wiki the pages were started from, when they were not written anew
 */
export async function survey(stagingDir: string, inv: Inventory, reads: Iterable<string>, earlier: KbCoverage | null = null, carry: Carry = "add"): Promise<KbCoverageUnit[]> {
  const about = new Map<string, string[]>();
  for (const page of await listPages(stagingDir)) {
    if (WHOLE.has(page.path.toLowerCase())) continue;
    let sources: unknown = [];
    try {
      sources = matter(await readFile(path.join(stagingDir, page.path), "utf8")).data.sources;
    } catch {
      // A page whose frontmatter cannot be read names no sources.
    }
    about.set(page.path, Array.isArray(sources) ? sources.map((s) => tidy(String(s))) : []);
  }
  const reasons = coverageSection(existsSync(path.join(stagingDir, "architecture.md")) ? await readFile(path.join(stagingDir, "architecture.md"), "utf8") : "");
  const read = readCounter(reads, earlier, carry);
  return inv.units.map((unit) => {
    // Of the pages that name the part, the one about the fewest things is the page about it. A
    // page that names a folder above the part (the project a part is an area of) is about it too,
    // when no page names the part itself.
    const narrowest = (pages: [string, string[]][]) => pages.sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    const page =
      narrowest([...about].filter(([, sources]) => sources.some((source) => within(unit.path, source)))) ??
      narrowest([...about].filter(([, sources]) => sources.some((source) => source !== "" && source !== "." && unit.path.startsWith(`${source}/`))));
    return {
      path: unit.path,
      files: unit.files,
      read: read(unit),
      page,
      // A part without a page is accounted for when the Coverage table of architecture.md names it: that is where the reason is given.
      mentioned: !page && names(reasons, unit.path),
      fromListing: !!page && read(unit) < filesToRead(unit),
    };
  });
}

/** What of a survey goes back to the agent. Only a part large enough for a page of its own is asked for. */
export function problemsOf(units: KbCoverageUnit[], inv: Inventory): CoverageProblems {
  return {
    missing: units.filter((unit) => !unit.page && !unit.mentioned && unit.files >= inv.total * OWN_PAGE_SHARE).map(({ path: p, files }) => ({ path: p, files })),
    unread: units
      .filter((unit) => unit.page && unit.fromListing)
      .map((unit) => ({ unit: { path: unit.path, files: unit.files }, page: unit.page!, read: unit.read, need: filesToRead(unit) })),
  };
}

export async function lintCoverage(stagingDir: string, inv: Inventory, reads: Iterable<string>, earlier: KbCoverage | null = null, carry: Carry = "add"): Promise<CoverageProblems> {
  return problemsOf(await survey(stagingDir, inv, reads, earlier, carry), inv);
}

/** The summary kept next to the pages: see `KbCoverage`. */
export async function coverageOf(opts: {
  stagingDir: string;
  inventory: Inventory;
  commit: string;
  /** The depth the pages are written at once this job is done. */
  depth: KbDepth;
  reads: Iterable<string>;
  /** The summary of the wiki the pages were started from; null when they were written anew. */
  earlier: KbCoverage | null;
  /** What this job's reads do to the earlier count; without an earlier summary they are the count. */
  carry?: Carry;
}): Promise<KbCoverage> {
  const inv = opts.inventory;
  const opened = new Set([...opts.reads].map(tidy).filter(isProductSource));
  return {
    commit: opts.commit,
    depth: opts.depth,
    large: isLarge(inv),
    sourceFiles: inv.total,
    filesRead: Math.min(inv.total, !opts.earlier ? opened.size : opts.carry === "keep" ? opts.earlier.filesRead : opts.earlier.filesRead + opened.size),
    units: await survey(opts.stagingDir, inv, opts.reads, opts.earlier, opts.carry),
  };
}

// The summary is read back from a file of the knowledge base, and a restore puts files there that
// this server did not write: what does not have the shape is no summary.
const plainPath = z.string().regex(/^[\w.@+\-/]{1,200}$/);
const count = z.number().int().min(0).max(10_000_000);
const COVERAGE = z.object({
  commit: z.string().regex(/^[0-9a-f]{7,64}$/i),
  depth: z.enum(["overview", "thorough"]),
  large: z.boolean(),
  sourceFiles: count,
  filesRead: count,
  units: z
    .array(z.object({ path: plainPath, files: count, read: count, page: plainPath.nullable(), mentioned: z.boolean(), fromListing: z.boolean() }))
    .max(100),
});

/** The coverage summary in the `kb.json` of a wiki folder; null when there is none or it is not one. */
export async function readCoverage(dir: string): Promise<KbCoverage | null> {
  try {
    const parsed = COVERAGE.safeParse(JSON.parse(await readFile(path.join(dir, "kb.json"), "utf8")).coverage);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const CITATION = /`([\w.@+\-/]+\.[A-Za-z0-9]+)((?::\d+)?)`/g;

/**
 * Rewrites a citation that is not a path from the repository root (a page about a module tends to
 * cite `Rendering/Compositor.cs`) to the one tracked file it can mean. The file is looked for
 * under what the page says it is about (its `sources`); outside of that only a path of three or
 * more folders and a file is taken for a shorthand, because a short one (`resources/application.yml`)
 * is as likely advice to a user of the library as a file of this repository. A citation that could
 * mean several files, or none, is left as it is. Returns how many were rewritten and how many remain.
 *
 * @param only the pages to look at, when a job wrote some and left the others as they were
 */
export async function fixCitations(stagingDir: string, tracked: string[], only?: ReadonlySet<string>): Promise<{ fixed: number; unknown: number }> {
  // A cited directory is a path of the repository as well: a module is often named this way, and its name can have a dot in it.
  const known = new Set(tracked);
  for (const file of tracked) {
    for (let at = file.lastIndexOf("/"); at > 0; at = file.lastIndexOf("/", at - 1)) {
      const dir = file.slice(0, at);
      if (known.has(dir)) break;
      known.add(dir);
    }
  }
  const ending = new Map<string, string[]>();
  const resolve = (cited: string, sources: string[]): string | null => {
    if (!ending.has(cited)) ending.set(cited, tracked.filter((file) => file.endsWith(`/${cited}`)));
    const matches = ending.get(cited)!;
    const near = matches.filter((file) => sources.some((source) => within(source, file)));
    if (near.length === 1) return near[0];
    return near.length === 0 && matches.length === 1 && cited.split("/").length >= 4 ? matches[0] : null;
  };
  let fixed = 0;
  let unknown = 0;
  for (const page of await listPages(stagingDir)) {
    if (only && !only.has(page.path)) continue;
    const file = path.join(stagingDir, page.path);
    const before = await readFile(file, "utf8");
    let sources: string[] = [];
    try {
      const named: unknown = matter(before).data.sources;
      // The root of the repository narrows nothing down.
      if (Array.isArray(named)) sources = named.map((source) => tidy(String(source))).filter((source) => source !== "" && source !== ".");
    } catch {
      // A page whose frontmatter cannot be read names no sources.
    }
    let fenced = false;
    const after = before
      .split("\n")
      .map((line) => {
        if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
        if (fenced) return line;
        return line.replace(CITATION, (whole, cited: string, at: string) => {
          if (!cited.includes("/") || known.has(cited)) return whole;
          const target = resolve(cited.replace(/^\.\//, ""), sources);
          if (!target) {
            unknown++;
            return whole;
          }
          fixed++;
          return `\`${target}${at}\``;
        });
      })
      .join("\n");
    if (after !== before) await writeFile(file, after);
  }
  return { fixed, unknown };
}
