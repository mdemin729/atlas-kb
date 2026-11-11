import type { Connection, Provider, RemoteRepo } from "../shared/types.ts";

// Thin clients for the two hosting APIs. Only read operations are used:
// "who owns this token" and "which repositories can it see".

export interface ParsedRepo {
  host: string;
  /** "owner/repo" on GitHub, "group/subgroup/project" on GitLab. */
  path: string;
  name: string;
  /** Canonical web URL without ".git" — also used as the clone URL. */
  url: string;
}

export function parseRepoUrl(input: string): ParsedRepo {
  let raw = input.trim();
  // git@host:owner/repo.git -> https://host/owner/repo
  const ssh = /^(?:ssh:\/\/)?git@([^:/]+)[:/](.+)$/.exec(raw);
  if (ssh) raw = `https://${ssh[1]}/${ssh[2]}`;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error(`Not a repository URL: ${input}`);
  }
  let segments = u.pathname.split("/").filter(Boolean);
  // Drop UI suffixes: /tree/main, /blob/..., GitLab's /-/tree/...
  const cut = segments.findIndex((s, i) => s === "-" || (i >= 2 && ["tree", "blob", "commits", "pulls", "issues"].includes(s)));
  if (cut >= 0) segments = segments.slice(0, cut);
  if (segments.length < 2) throw new Error(`The URL has no owner/repo path: ${input}`);
  segments[segments.length - 1] = segments[segments.length - 1].replace(/\.git$/i, "");
  const path = segments.join("/");
  const host = u.host.toLowerCase();
  return { host, path, name: segments[segments.length - 1], url: `${u.protocol}//${host}/${path}` };
}

export function detectProvider(host: string, known?: Connection | null): Provider {
  if (known) return known.provider;
  if (host === "github.com" || host.includes("github")) return "github";
  if (host.includes("gitlab")) return "gitlab";
  return "git";
}

function apiBase(provider: "github" | "gitlab", host: string): string {
  if (provider === "github") return host === "github.com" ? "https://api.github.com" : `https://${host}/api/v3`;
  return `https://${host}/api/v4`;
}

async function api(provider: "github" | "gitlab", host: string, token: string, pathAndQuery: string) {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "User-Agent": "atlas-kb" };
  if (provider === "github") {
    headers.Accept = "application/vnd.github+json";
    headers["X-GitHub-Api-Version"] = "2022-11-28";
  }
  let res: Response;
  try {
    res = await fetch(apiBase(provider, host) + pathAndQuery, { headers, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new Error(`Could not reach ${host}: ${(e as Error).message}`);
  }
  if (res.status === 401) throw new Error("The token was rejected (401). Check that it has not expired and was copied in full.");
  if (res.status === 403) throw new Error("Access denied (403): the token lacks permissions or a rate limit was hit.");
  if (!res.ok) throw new Error(`${host} responded with ${res.status}`);
  return res;
}

/** Checks the token and returns the account it belongs to. */
export async function whoAmI(provider: "github" | "gitlab", host: string, token: string): Promise<string> {
  const user = (await (await api(provider, host, token, "/user")).json()) as { login?: string; username?: string };
  return user.login ?? user.username ?? "unknown";
}

const PAGE_SIZE = 30;
// GitHub has no "search within repos I can access" endpoint, so the accessible
// list is fetched once (up to 1000 repos) and filtered here.
const githubCache = new Map<string, { at: number; repos: RemoteRepo[] }>();

async function githubRepos(conn: Connection, token: string): Promise<RemoteRepo[]> {
  const cached = githubCache.get(conn.id);
  if (cached && Date.now() - cached.at < 120_000) return cached.repos;
  const repos: RemoteRepo[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await api("github", conn.host, token, `/user/repos?per_page=100&page=${page}&sort=pushed`);
    const batch = (await res.json()) as any[];
    for (const r of batch) {
      repos.push({
        fullName: r.full_name,
        url: r.html_url,
        description: r.description,
        defaultBranch: r.default_branch,
        private: r.private,
        updatedAt: r.pushed_at ?? r.updated_at,
      });
    }
    if (batch.length < 100) break;
  }
  githubCache.set(conn.id, { at: Date.now(), repos });
  return repos;
}

export async function listRepos(
  conn: Connection,
  token: string,
  search: string,
  page: number,
): Promise<{ repos: RemoteRepo[]; hasMore: boolean }> {
  if (conn.provider === "github") {
    const q = search.trim().toLowerCase();
    const all = (await githubRepos(conn, token)).filter(
      (r) => !q || r.fullName.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q),
    );
    const start = (page - 1) * PAGE_SIZE;
    return { repos: all.slice(start, start + PAGE_SIZE), hasMore: start + PAGE_SIZE < all.length };
  }
  const params = new URLSearchParams({
    membership: "true",
    simple: "true",
    order_by: "last_activity_at",
    per_page: String(PAGE_SIZE),
    page: String(page),
  });
  if (search.trim()) params.set("search", search.trim());
  const res = await api("gitlab", conn.host, token, `/projects?${params}`);
  const batch = (await res.json()) as any[];
  return {
    repos: batch.map((p) => ({
      fullName: p.path_with_namespace,
      url: p.web_url,
      description: p.description,
      defaultBranch: p.default_branch ?? null,
      private: p.visibility ? p.visibility !== "public" : true,
      updatedAt: p.last_activity_at,
    })),
    hasMore: !!res.headers.get("x-next-page"),
  };
}

export function forgetRepoCache(connectionId: string) {
  githubCache.delete(connectionId);
}

/**
 * Environment that makes git authenticate with the token for one host only.
 * The token travels in an HTTP header configured through GIT_CONFIG_* variables,
 * so it is never written to .git/config, the remote URL or the process arguments.
 */
export function gitAuthEnv(provider: Provider, host: string, token: string): Record<string, string> {
  const user = provider === "gitlab" ? "oauth2" : "x-access-token";
  const basic = Buffer.from(`${user}:${token}`).toString("base64");
  return {
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `http.https://${host}/.extraheader`,
    GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
  };
}

/** Link to a file in the hosting UI, pinned to the commit the wiki was generated from. */
export function blobUrl(provider: Provider | null, repoUrl: string, sha: string, file: string, line?: string): string {
  const mid = provider === "gitlab" ? "/-/blob/" : "/blob/";
  const anchor = line ? `#L${line.replace("-", provider === "gitlab" ? "-" : "-L")}` : "";
  return `${repoUrl}${mid}${sha}/${file.split("/").map(encodeURIComponent).join("/")}${anchor}`;
}
