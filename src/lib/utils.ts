import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 45) return "just now";
  const units: [number, string][] = [
    [60, "min"],
    [3600, "h"],
    [86400, "d"],
    [86400 * 30, "mo"],
    [86400 * 365, "y"],
  ];
  let label = "";
  for (const [size, unit] of units) {
    if (seconds >= size) label = `${Math.floor(seconds / size)} ${unit} ago`;
  }
  return label;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return "";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function formatCost(usd: number | null | undefined): string {
  if (usd == null) return "";
  if (usd === 0) return "$0";
  return usd < 0.01 ? "<$0.01" : `$${usd.toFixed(2)}`;
}

const compact = (n: number) => (n < 1000 ? String(n) : n < 999_500 ? `${(n / 1000).toFixed(n < 9950 ? 1 : 0)}k` : `${(n / 1_000_000).toFixed(1)}M`);

/** "125k in / 3.2k out": what was sent to the model and what it wrote, in tokens. */
export function formatTokens(tokens: { input: number; output: number } | null | undefined): string {
  return tokens ? `${compact(tokens.input)} in / ${compact(tokens.output)} out` : "";
}

const EFFORT_LABELS: Record<string, string> = {
  none: "None",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

/** An effort level for display; a backend names its levels in lower case ("xhigh"). */
export const effortLabel = (level: string) => EFFORT_LABELS[level] ?? level.charAt(0).toUpperCase() + level.slice(1);

export const shortSha =(sha: string | null | undefined) => (sha ? sha.slice(0, 7) : "");

/** Heading anchor ids; the table of contents and the renderer must agree on this function. */
export function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[`*_~[\]()<>]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

/** Table of contents from Markdown source (h2/h3), skipping fenced code. */
export function extractToc(markdown: string): TocItem[] {
  const items: TocItem[] = [];
  const seen = new Map<string, number>();
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const text = m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*_~]/g, "");
    // Ids are not de-duplicated: the renderer processes blocks independently and cannot count repeats.
    const id = slugifyHeading(text);
    if (seen.has(id)) continue;
    seen.set(id, 1);
    items.push({ id, text, level: m[1].length as 2 | 3 });
  }
  return items;
}

/** Normalises "a/b/../c.md" style paths (no leading slash). Returns null if the path escapes the root. */
export function normalizePath(path: string): string | null {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (out.length === 0) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}
