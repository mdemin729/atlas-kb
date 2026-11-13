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
    pages,
  };
  await writeFile(path.join(kbDir(kb.id), "kb.json"), JSON.stringify(manifest, null, 2));
}

/**
 * CATALOG.md at the root of all knowledge bases: the first file a question-answering
 * agent reads. Catalog -> a KB's index.md -> a page is the whole retrieval strategy.
 */
export async function writeCatalog() {
  const ready = kbs.list().filter((kb) => kb.status === "ready" || kb.pageCount > 0);
  const section = (title: string, items: Kb[]) =>
    items.length === 0
      ? ""
      : `## ${title}\n\n` +
        items
          .map((kb) => {
            const origin =
              kb.kind === "repo"
                ? `repository ${kb.repoUrl}${kb.commitSha ? ` @ ${kb.commitSha.slice(0, 10)}` : ""}`
                : `${templateName(kb.template)}, composed from: ${kb.sources.map((s) => s.id).join(", ")}`;
            return `- [${kb.title}](${kb.id}/index.md) — \`${kb.id}/\` — ${kb.description || "no description"} (${origin})`;
          })
          .join("\n") +
        "\n\n";
  const body =
    `# Knowledge base catalog\n\n` +
    `Each entry is a folder with an \`index.md\` (page catalog with summaries) and a \`kb.json\` (provenance).\n` +
    `System knowledge bases describe how several repositories work together; repository knowledge bases describe one codebase.\n` +
    `A system knowledge base follows one architecture template (C4 model, arc42 or 4+1 views), which decides its page names; ` +
    `\`index.md\` and \`integration.md\` exist in all of them.\n\n` +
    section("System knowledge bases", ready.filter((kb) => kb.kind === "system")) +
    section("Repository knowledge bases", ready.filter((kb) => kb.kind === "repo"));
  await writeFile(path.join(KB_DIR, "CATALOG.md"), body);
}

export async function removeKbFiles(id: string) {
  await rm(kbDir(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
