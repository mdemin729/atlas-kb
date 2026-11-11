import { readFile } from "node:fs/promises";
import path from "node:path";
import { JSDOM } from "jsdom";
import { listPages } from "./kb.ts";

// LLMs get Mermaid syntax wrong often enough that an unchecked wiki ships broken
// diagrams. The server therefore parses every diagram with the same Mermaid
// version the browser renders with and hands the failures back to the agent.

export interface MermaidProblem {
  /** Page path relative to the wiki root. */
  page: string;
  /** 1-based index of the mermaid block within the page. */
  block: number;
  /** Line of the page where the block starts. */
  line: number;
  error: string;
  code: string;
}

type Mermaid = (typeof import("mermaid"))["default"];
let mermaidPromise: Promise<Mermaid> | null = null;

function loadMermaid(): Promise<Mermaid> {
  mermaidPromise ??= (async () => {
    // Mermaid sanitises labels with DOMPurify, which needs a DOM even for parsing.
    const dom = new JSDOM("<!doctype html><html><body></body></html>");
    const g = globalThis as Record<string, unknown>;
    g.window ??= dom.window;
    g.document ??= dom.window.document;
    const mermaid = (await import("mermaid")).default;
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
    return mermaid;
  })();
  return mermaidPromise;
}

export function extractMermaidBlocks(markdown: string): { code: string; line: number }[] {
  const blocks: { code: string; line: number }[] = [];
  const lines = markdown.split(/\r?\n/);
  let start = -1;
  let fence = "";
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (start < 0) {
      const open = /^(`{3,}|~{3,})\s*mermaid\s*$/i.exec(trimmed);
      if (open) {
        start = i;
        fence = open[1];
      }
    } else if (trimmed.startsWith(fence) && trimmed.replace(/[`~]/g, "") === "") {
      blocks.push({ code: lines.slice(start + 1, i).join("\n"), line: start + 1 });
      start = -1;
    }
  }
  return blocks;
}

export async function lintMermaid(wikiDir: string): Promise<MermaidProblem[]> {
  const mermaid = await loadMermaid();
  const problems: MermaidProblem[] = [];
  for (const page of await listPages(wikiDir)) {
    const text = await readFile(path.join(wikiDir, page.path), "utf8");
    const blocks = extractMermaidBlocks(text);
    for (let i = 0; i < blocks.length; i++) {
      try {
        await mermaid.parse(blocks[i].code);
      } catch (e) {
        const error = String((e as Error).message ?? e)
          .split("\n")
          .slice(0, 4)
          .join("\n");
        problems.push({ page: page.path, block: i + 1, line: blocks[i].line, error, code: blocks[i].code });
      }
    }
  }
  return problems;
}
