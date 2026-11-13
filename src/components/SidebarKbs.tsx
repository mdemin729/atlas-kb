import { Boxes, ChevronRight, GitBranch, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import type { Kb, KbKind } from "@shared/types";
import { searchKbs, searchTokens } from "@/lib/kbSearch";
import { useKbs } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { Highlight } from "./KbPicker";
import { Spinner } from "./ui";

// The list of knowledge bases in the sidebar, built for hundreds of them: a filter that doubles
// as a quick jump (Ctrl+K, type, Enter), sections that fold, and a bounded number of rows.

/** Rows a section shows before "Show all". */
const SECTION_ROWS = 30;
/** Rows a section shows while filtering; a longer result is narrowed by typing. */
const MATCH_ROWS = 50;
const COLLAPSED_KEY = "atlas.sidebar.collapsed";

const SECTIONS: { kind: KbKind; title: string; icon: typeof Boxes }[] = [
  { kind: "system", title: "Systems", icon: Boxes },
  { kind: "repo", title: "Repositories", icon: GitBranch },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function KbDot({ kb }: { kb: Kb }) {
  if (kb.activeJobId) return <Spinner className="size-3 text-primary" />;
  return (
    <span
      className={cn("size-1.5 rounded-full", kb.status === "failed" ? "bg-destructive" : kb.kind === "system" ? "bg-system" : "bg-primary/70")}
    />
  );
}

function readCollapsed(): Set<KbKind> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]") as KbKind[]);
  } catch {
    return new Set();
  }
}

export function SidebarKbs() {
  const { data: kbs = [] } = useKbs();
  const navigate = useNavigate();
  const location = useLocation();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [showAll, setShowAll] = useState<Set<KbKind>>(new Set());

  const tokens = useMemo(() => searchTokens(query), [query]);
  const filtering = tokens.length > 0;
  const currentId = location.pathname.startsWith("/kb/") ? decodeURIComponent(location.pathname.split("/")[2] ?? "") : null;

  const sections = useMemo(
    () =>
      SECTIONS.map((section) => {
        const all = kbs.filter((kb) => kb.kind === section.kind);
        if (filtering) {
          const found = searchKbs(all, tokens);
          return { ...section, total: all.length, count: found.length, rows: found.slice(0, MATCH_ROWS), hidden: Math.max(0, found.length - MATCH_ROWS) };
        }
        if (collapsed.has(section.kind)) return { ...section, total: all.length, count: all.length, rows: [], hidden: 0 };
        // Whatever is being generated right now floats to the top, so it stays in sight in a long list.
        const ordered = [...all].sort((a, b) => Number(!a.activeJobId) - Number(!b.activeJobId));
        let rows = showAll.has(section.kind) ? ordered : ordered.slice(0, SECTION_ROWS);
        // The knowledge base that is open stays in the list even when it is beyond the cut.
        const current = ordered.find((kb) => kb.id === currentId);
        if (current && !rows.includes(current)) rows = [...rows, current];
        return { ...section, total: all.length, count: all.length, rows, hidden: ordered.length - rows.length };
      }).filter((section) => section.total > 0),
    [kbs, tokens, filtering, collapsed, showAll, currentId],
  );
  const flat = sections.flatMap((section) => section.rows);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    if (filtering) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, filtering]);

  // Ctrl+K (Cmd+K on a Mac) from anywhere in the app puts the cursor into the filter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleSection = (kind: KbKind) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
      } catch {
        // The choice is a convenience; without storage it lasts until the page is reloaded.
      }
      return next;
    });

  if (kbs.length === 0) return <div className="min-h-0 flex-1" />;

  return (
    <>
      <div className="relative mx-3 mt-4">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, flat.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
              const target = filtering ? flat[active] : undefined;
              if (target) navigate(`/kb/${target.id}`);
            } else if (e.key === "Escape") {
              setQuery("");
              e.currentTarget.blur();
            }
          }}
          placeholder="Find a knowledge base…"
          aria-label="Find a knowledge base"
          spellCheck={false}
          className="h-8 w-full rounded-lg border border-input bg-card/60 pl-8 pr-14 text-[13px] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        {query ? (
          <button
            type="button"
            onClick={() => (setQuery(""), input.current?.focus())}
            aria-label="Clear the filter"
            className="absolute right-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border bg-background px-1 font-sans text-[10px] leading-4 text-muted-foreground">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        )}
      </div>

      <div ref={list} className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3">
        {sections
          .filter((section) => !filtering || section.count > 0)
          .map((section) => {
            const open = filtering || !collapsed.has(section.kind);
            return (
              <div key={section.kind}>
                <button
                  type="button"
                  disabled={filtering}
                  aria-expanded={open}
                  onClick={() => toggleSection(section.kind)}
                  className="mb-1 flex w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80 transition-colors enabled:hover:text-foreground"
                >
                  <section.icon className="size-3" />
                  {section.title}
                  <span className="font-normal tabular-nums opacity-70">{filtering ? `${section.count}/${section.total}` : section.total}</span>
                  {!filtering && <ChevronRight className={cn("ml-auto size-3 transition-transform", open && "rotate-90")} />}
                </button>
                {section.rows.map((kb) => {
                  const highlighted = filtering && flat[active] === kb;
                  return (
                    <NavLink
                      key={kb.id}
                      to={`/kb/${kb.id}`}
                      data-active={highlighted || undefined}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors [contain-intrinsic-size:auto_32px] [content-visibility:auto]",
                          isActive ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                          highlighted && !isActive && "bg-accent/60 text-foreground",
                        )
                      }
                    >
                      <span className="grid w-3 shrink-0 place-items-center">
                        <KbDot kb={kb} />
                      </span>
                      <span className="truncate">
                        <Highlight text={kb.title} tokens={tokens} />
                      </span>
                    </NavLink>
                  );
                })}
                {section.hidden > 0 &&
                  (filtering ? (
                    <p className="px-2 py-1 text-xs text-muted-foreground">{section.hidden} more match. Keep typing to narrow down.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAll((prev) => new Set(prev).add(section.kind))}
                      className="w-full rounded-md px-2 py-1 text-left text-xs font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    >
                      Show all {section.total}
                    </button>
                  ))}
              </div>
            );
          })}
        {filtering && flat.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Nothing matches “{query.trim()}”.</p>}
      </div>
    </>
  );
}
