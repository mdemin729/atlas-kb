import { code } from "@streamdown/code";
import { mermaid } from "@streamdown/mermaid";
import { ArrowUpRight } from "lucide-react";
import { memo, useMemo, type ComponentProps } from "react";
import { Link } from "react-router";
import { harden } from "rehype-harden";
import { defaultRehypePlugins, Streamdown, type StreamdownProps } from "streamdown";
import type { Provider } from "@shared/types";
import { useTheme } from "@/lib/theme";
import { cn, slugifyHeading } from "@/lib/utils";

// One renderer for wiki pages and chat answers: GitHub-flavoured Markdown, Shiki
// highlighting and Mermaid diagrams via Streamdown, which also tolerates the
// half-finished Markdown that arrives while an answer is streaming.

/** Fake origin used to resolve relative links between wiki pages into library paths. */
const KB_ORIGIN = "https://kb.invalid";

export interface SourceRepo {
  url: string;
  sha: string;
  provider: Provider | null;
}

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const textOf = (node: HastNode): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

const FILE_REF = /^((?:[\w.@+-]+\/)*[\w.@+-]+\.[A-Za-z][A-Za-z0-9]{0,9}|(?:[\w.@+-]+\/)+[\w.@+-]+)(?::(\d+(?:-\d+)?))?$/;
const BARE_FILE_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|rb|php|c|h|cpp|hpp|swift|scala|sql|sh|ps1|ya?ml|json|toml|xml|gradle|md|proto|tf|css|scss|html|vue|svelte|lock|mod|sum|csproj|sln|ini|cfg|conf|env|dockerfile)$/i;

function blobUrl(repo: SourceRepo, file: string, lines?: string): string {
  const gitlab = repo.provider === "gitlab";
  const anchor = lines ? `#L${gitlab ? lines : lines.replace("-", "-L")}` : "";
  return `${repo.url}${gitlab ? "/-/blob/" : "/blob/"}${repo.sha}/${file.split("/").map(encodeURIComponent).join("/")}${anchor}`;
}

/**
 * Adds anchor ids to headings and turns inline code that names a repository file
 * (`src/app.ts:42`) into a link to that file at the commit the wiki was built from. A chat answer
 * is about many repositories and names the one it means first (`orders-api/src/app.ts:42`): there
 * the first part of the path chooses among `sourceRepos`.
 */
function atlasRehype(options: { sourceRepo?: SourceRepo; sourceRepos?: Record<string, SourceRepo> }) {
  const visit = (node: HastNode, parent: HastNode | null) => {
    if (node.type === "element" && (node.tagName === "h2" || node.tagName === "h3")) {
      node.properties = { ...node.properties, id: slugifyHeading(textOf(node)) };
    }
    if (
      (options.sourceRepo || options.sourceRepos) &&
      node.type === "element" &&
      node.tagName === "code" &&
      parent?.tagName !== "pre" &&
      parent?.tagName !== "a" &&
      node.children?.length === 1 &&
      node.children[0].type === "text"
    ) {
      const match = FILE_REF.exec(node.children[0].value ?? "");
      const slash = match ? match[1].indexOf("/") : -1;
      const id = match && slash > 0 ? match[1].slice(0, slash) : "";
      // The name comes from the text of an answer: only a repository's own id is one, never `constructor`.
      const named = id && options.sourceRepos && Object.hasOwn(options.sourceRepos, id) ? options.sourceRepos[id] : undefined;
      const repo = named ?? options.sourceRepo;
      if (repo && match && (match[1].includes("/") || BARE_FILE_EXT.test(match[1])) && !match[1].startsWith("http")) {
        const original = { ...node };
        node.tagName = "a";
        node.properties = {
          href: blobUrl(repo, named ? match[1].slice(slash + 1) : match[1].replace(/^\.\//, ""), match[2]),
          className: ["source-ref"],
          title: named ? "Open in the repository at the commit that was read" : "Open in the repository at the documented commit",
        };
        node.children = [original];
        return;
      }
    }
    for (const child of node.children ?? []) visit(child, node);
  };
  return (tree: HastNode) => visit(tree, null);
}

function Anchor({ href, children, className, node: _node, ...rest }: ComponentProps<"a"> & { node?: unknown }) {
  if (!href) return <span>{children}</span>;
  if (href.startsWith("#")) {
    return (
      <a href={href} className="wiki-link" {...rest}>
        {children}
      </a>
    );
  }
  // Relative links were resolved against the page location by the URL-hardening step:
  // they arrive either as "/kb-id/page.md" or as "https://kb.invalid/kb-id/page.md".
  const internal = href.startsWith(`${KB_ORIGIN}/`) ? href.slice(KB_ORIGIN.length) : href.startsWith("/") ? href : null;
  if (internal !== null) {
    const url = new URL(internal, KB_ORIGIN);
    const [kbId, ...rest2] = decodeURIComponent(url.pathname).split("/").filter(Boolean);
    if (!kbId) return <span>{children}</span>;
    const page = rest2.join("/");
    const target = page.toLowerCase().endsWith(".md") ? `/kb/${kbId}/${page}` : `/kb/${kbId}`;
    return (
      <Link to={`${target}${url.hash}`} className="wiki-link">
        {children}
      </Link>
    );
  }
  const isSourceRef = typeof className === "string" && className.includes("source-ref");
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={isSourceRef ? "source-ref" : "wiki-link"} title={rest.title}>
      {children}
      {!isSourceRef && <ArrowUpRight className="ml-0.5 inline size-3 align-baseline opacity-60" />}
    </a>
  );
}

const MERMAID_FONT = '"Onest Variable", ui-sans-serif, system-ui, sans-serif';

// Diagrams use Mermaid's "base" theme tinted with the app palette, one set per colour scheme.
const mermaidThemes = {
  light: {
    theme: "base" as const,
    themeVariables: {
      fontFamily: MERMAID_FONT,
      fontSize: "14px",
      background: "#ffffff",
      primaryColor: "#fdf3ee",
      primaryBorderColor: "#c8623c",
      primaryTextColor: "#2a2420",
      secondaryColor: "#e9f4f4",
      secondaryBorderColor: "#3f8c93",
      secondaryTextColor: "#2a2420",
      tertiaryColor: "#f6f3ee",
      tertiaryBorderColor: "#d9d2c8",
      tertiaryTextColor: "#2a2420",
      lineColor: "#8b7f75",
      textColor: "#2a2420",
      mainBkg: "#fdf3ee",
      nodeBorder: "#c8623c",
      clusterBkg: "#faf8f4",
      clusterBorder: "#d9d2c8",
      edgeLabelBackground: "#ffffff",
      actorBkg: "#fdf3ee",
      actorBorder: "#c8623c",
      signalColor: "#5d534b",
      signalTextColor: "#2a2420",
      labelBoxBkgColor: "#f6f3ee",
      labelBoxBorderColor: "#d9d2c8",
      noteBkgColor: "#fff6d9",
      noteBorderColor: "#e3c56a",
      noteTextColor: "#2a2420",
      activationBkgColor: "#f3d9cc",
      activationBorderColor: "#c8623c",
    },
  },
  dark: {
    theme: "base" as const,
    themeVariables: {
      darkMode: true,
      fontFamily: MERMAID_FONT,
      fontSize: "14px",
      background: "#1c1a18",
      primaryColor: "#33271f",
      primaryBorderColor: "#e08e66",
      primaryTextColor: "#ece7e0",
      secondaryColor: "#1f3033",
      secondaryBorderColor: "#6fbcc2",
      secondaryTextColor: "#ece7e0",
      tertiaryColor: "#26231f",
      tertiaryBorderColor: "#4a443d",
      tertiaryTextColor: "#ece7e0",
      lineColor: "#a59b90",
      textColor: "#ece7e0",
      mainBkg: "#33271f",
      nodeBorder: "#e08e66",
      clusterBkg: "#211f1c",
      clusterBorder: "#4a443d",
      edgeLabelBackground: "#1c1a18",
      actorBkg: "#33271f",
      actorBorder: "#e08e66",
      signalColor: "#c9c0b5",
      signalTextColor: "#ece7e0",
      labelBoxBkgColor: "#26231f",
      labelBoxBorderColor: "#4a443d",
      noteBkgColor: "#3a3320",
      noteBorderColor: "#8f7a33",
      noteTextColor: "#ece7e0",
      activationBkgColor: "#4a3327",
      activationBorderColor: "#e08e66",
    },
  },
};

function MermaidError({ error, chart, retry }: { error: string; chart: string; retry: () => void }) {
  return (
    <div className="my-4 rounded-xl border border-warning/40 bg-warning/8 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">This diagram has a syntax error and could not be rendered.</p>
        <button onClick={retry} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-accent">
          Retry
        </button>
      </div>
      <p className="mt-1 font-mono text-xs text-muted-foreground">{error.split("\n")[0]}</p>
      <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed">{chart}</pre>
    </div>
  );
}

const components = { a: Anchor } as StreamdownProps["components"];
const plugins = { code, mermaid };
// Inline diagrams scale to the column width; pan and zoom are for the fullscreen view.
const controls = { mermaid: { fullscreen: true, download: true, copy: true, panZoom: false }, table: true, code: true };

export interface MarkdownProps {
  children: string;
  /** Location of the document inside the library, e.g. "orders-api/components/" ("" for chat answers). */
  base: string;
  /** True while the text is still arriving. */
  streaming?: boolean;
  sourceRepo?: SourceRepo;
  /** For a chat answer: the repositories by knowledge base id, so that `<kb-id>/<path>:<line>` links to the file. Keep the object stable. */
  sourceRepos?: Record<string, SourceRepo>;
  className?: string;
}

export const Markdown = memo(function Markdown({ children, base, streaming, sourceRepo, sourceRepos, className }: MarkdownProps) {
  const { theme } = useTheme();
  const repoUrl = sourceRepo?.url;
  const repoSha = sourceRepo?.sha;
  const repoProvider = sourceRepo?.provider ?? null;

  const rehypePlugins = useMemo(() => {
    const hardening = [
      harden,
      {
        defaultOrigin: `${KB_ORIGIN}/${base}`,
        // Links may go anywhere (they open in a new tab); images may only come from the
        // library itself or be inline data, so rendered content cannot call out to a third party.
        allowedLinkPrefixes: ["*"],
        allowedImagePrefixes: [`${KB_ORIGIN}/`],
        allowDataImages: true,
      },
    ];
    const repo = repoUrl && repoSha ? { url: repoUrl, sha: repoSha, provider: repoProvider } : undefined;
    return [...Object.values({ ...defaultRehypePlugins, harden: hardening }), [atlasRehype, { sourceRepo: repo, sourceRepos }]];
  }, [base, repoUrl, repoSha, repoProvider, sourceRepos]) as StreamdownProps["rehypePlugins"];

  const mermaidOptions = useMemo(
    () => ({ config: { ...mermaidThemes[theme], securityLevel: "strict" as const }, errorComponent: MermaidError }),
    [theme],
  );

  return (
    <Streamdown
      // Diagrams are rendered to SVG with baked-in colours, so a theme change needs a fresh render.
      key={theme}
      className={cn("prose-atlas", className)}
      mode={streaming ? "streaming" : "static"}
      isAnimating={!!streaming}
      parseIncompleteMarkdown={!!streaming}
      plugins={plugins}
      components={components}
      rehypePlugins={rehypePlugins}
      mermaid={mermaidOptions}
      controls={controls}
      shikiTheme={["github-light", "github-dark"]}
      lineNumbers={false}
      // Reference tables (interfaces, relationships) are the core of a wiki page: show them whole.
      tableMaxHeight={0}
    >
      {children}
    </Streamdown>
  );
});
