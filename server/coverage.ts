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
 * How many files of each part were opened: by this job, and before it by the jobs that wrote the
 * pages it started from. The earlier figure is a count without the paths, so the two are added
 * and can name a file twice; a part cannot have more files read than it has.
 */
function readCounter(reads: Iterable<string>, earlier: KbCoverage | null): (unit: Unit) => number {
  const opened = [...new Set([...reads].map(tidy))];
  const before = new Map((earlier?.units ?? []).map((unit) => [unit.path, unit.read]));
  return (unit) => Math.min(unit.files, opened.filter((file) => within(unit.path, file)).length + (before.get(unit.path) ?? 0));
}

/**
 * What the pages in a folder have about each large part of the source.
 *
 * @param reads the files of the repository the agent opened in this job, relative to its root
 * @param earlier the summary of the wiki the pages were started from, when they were not written anew
 */
export async function survey(stagingDir: string, inv: Inventory, reads: Iterable<string>, earlier: KbCoverage | null = null): Promise<KbCoverageUnit[]> {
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
  const architecture = existsSync(path.join(stagingDir, "architecture.md")) ? await readFile(path.join(stagingDir, "architecture.md"), "utf8") : "";
  const read = readCounter(reads, earlier);
  return inv.units.map((unit) => {
    // Of the pages that name the part, the one about the fewest things is the page about it.
    const page =
      [...about]
        .filter(([, sources]) => sources.some((source) => within(unit.path, source)))
        .sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    return {
      path: unit.path,
      files: unit.files,
      read: read(unit),
      page,
      // A part without a page is accounted for when architecture.md names it: its Coverage table is where the reason is given.
      mentioned: !page && architecture.includes(unit.path),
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

export async function lintCoverage(stagingDir: string, inv: Inventory, reads: Iterable<string>, earlier: KbCoverage | null = null): Promise<CoverageProblems> {
  return problemsOf(await survey(stagingDir, inv, reads, earlier), inv);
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
}): Promise<KbCoverage> {
  const inv = opts.inventory;
  const opened = new Set([...opts.reads].map(tidy).filter(isProductSource));
  return {
    commit: opts.commit,
    depth: opts.depth,
    large: isLarge(inv),
    sourceFiles: inv.total,
    filesRead: Math.min(inv.total, opened.size + (opts.earlier?.filesRead ?? 0)),
    units: await survey(opts.stagingDir, inv, opts.reads, opts.earlier),
  };
}

// The summary is read back from a file of the knowledge base, and a restore puts files there that
// this server did not write: what does not have the shape is no summary.
const plainPath = z.string().regex(/^[\w.@+\-/ ]{1,200}$/);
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
 * cite `Rendering/Compositor.cs`) to the one tracked file it can mean. A citation that could mean
 * several files, or none, is left as it is. Returns how many were rewritten and how many remain.
 */
export async function fixCitations(stagingDir: string, tracked: string[]): Promise<{ fixed: number; unknown: number }> {
  // A cited directory is a path of the repository as well: a module is often named this way, and its name can have a dot in it.
  const known = new Set(tracked);
  for (const file of tracked) {
    for (let at = file.lastIndexOf("/"); at > 0; at = file.lastIndexOf("/", at - 1)) {
      const dir = file.slice(0, at);
      if (known.has(dir)) break;
      known.add(dir);
    }
  }
  const resolved = new Map<string, string | null>();
  const resolve = (cited: string): string | null => {
    if (!resolved.has(cited)) {
      const matches = tracked.filter((file) => file.endsWith(`/${cited}`));
      resolved.set(cited, matches.length === 1 ? matches[0] : null);
    }
    return resolved.get(cited)!;
  };
  let fixed = 0;
  let unknown = 0;
  for (const page of await listPages(stagingDir)) {
    const file = path.join(stagingDir, page.path);
    const before = await readFile(file, "utf8");
    let fenced = false;
    const after = before
      .split("\n")
      .map((line) => {
        if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
        if (fenced) return line;
        return line.replace(CITATION, (whole, cited: string, at: string) => {
          if (!cited.includes("/") || known.has(cited)) return whole;
          const target = resolve(cited.replace(/^\.\//, ""));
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
