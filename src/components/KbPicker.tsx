import { Combobox } from "@base-ui/react/combobox";
import { Boxes, Check, GitBranch, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Kb } from "@shared/types";
import { repoPath, searchKbs, searchTokens } from "@/lib/kbSearch";
import { cn } from "@/lib/utils";

// A multi-select list of knowledge bases built for hundreds of entries: the usual way in is
// typing a name, the kind chips cut the list down, and only a bounded number of rows is rendered.
// Base UI's Combobox runs the keyboard, the highlighted row and the ARIA wiring; the list is always
// open and in place (`inline`), and what matches a query is decided here (`searchKbs`), not by it.

type View = "all" | "system" | "repo" | "selected";

/** Rows put in the DOM at once. A longer result is narrowed by typing, not by scrolling. */
const MAX_ROWS = 200;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0) return <>{text}</>;
  const parts = text.split(new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-[3px] bg-primary/20 text-inherit">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function KbPicker({
  kbs,
  selected,
  onChange,
  autoFocus,
  listClassName,
  emptySelectionHint,
}: {
  kbs: Kb[];
  selected: string[];
  onChange: (ids: string[]) => void;
  autoFocus?: boolean;
  /** Height of the scrolling list, e.g. "h-64". */
  listClassName?: string;
  /** Shown in the footer while nothing is selected. */
  emptySelectionHint?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("all");

  const input = useRef<HTMLInputElement>(null);

  // The first Escape clears the search; the next one reaches the dialog or popover. Radix listens
  // for Escape on the document while the event goes down, before any handler on the field itself,
  // so the key has to be taken one step earlier, on the window.
  useEffect(() => {
    if (!query) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target !== input.current) return;
      event.preventDefault();
      event.stopPropagation();
      setQuery("");
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [query]);

  const chosen = useMemo(() => new Set(selected), [selected]);
  const tokens = useMemo(() => searchTokens(query), [query]);

  const counts = useMemo(
    () => ({
      all: kbs.length,
      system: kbs.filter((kb) => kb.kind === "system").length,
      repo: kbs.filter((kb) => kb.kind === "repo").length,
      selected: kbs.filter((kb) => chosen.has(kb.id)).length,
    }),
    [kbs, chosen],
  );

  const matches = useMemo(
    () => searchKbs(kbs.filter((kb) => view === "all" || (view === "selected" ? chosen.has(kb.id) : kb.kind === view)), tokens),
    [kbs, tokens, view, chosen],
  );

  const rows = matches.slice(0, MAX_ROWS);
  const grouped = tokens.length === 0 && view === "all";
  const allMatchesChosen = matches.length > 0 && matches.every((kb) => chosen.has(kb.id));

  // Runs of one kind, so that each gets its heading; a search result is one run without a heading.
  const groups: Kb[][] = [];
  for (const kb of rows) {
    const last = groups[groups.length - 1];
    if (last && (!grouped || last[0].kind === kb.kind)) last.push(kb);
    else groups.push([kb]);
  }

  const setMatches = (on: boolean) => {
    const ids = new Set(matches.map((kb) => kb.id));
    onChange(on ? [...selected, ...matches.filter((kb) => !chosen.has(kb.id)).map((kb) => kb.id)] : selected.filter((id) => !ids.has(id)));
  };

  const chips: { view: View; label: string; count: number }[] = [
    { view: "all", label: "All", count: counts.all },
    { view: "system", label: "Systems", count: counts.system },
    { view: "repo", label: "Repositories", count: counts.repo },
    { view: "selected", label: "Selected", count: counts.selected },
  ];

  const row = (kb: Kb) => {
    const checked = chosen.has(kb.id);
    const secondary = kb.kind === "system" ? `${kb.sources.length} sources` : repoPath(kb);
    return (
      <Combobox.Item
        key={kb.id}
        value={kb.id}
        title={kb.description || undefined}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors [contain-intrinsic-size:auto_32px] [content-visibility:auto] data-highlighted:bg-accent"
      >
        <span
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-[5px] border transition-colors",
            checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card",
          )}
        >
          {checked && <Check className="size-3" strokeWidth={3} />}
        </span>
        {kb.kind === "system" ? <Boxes className="size-3.5 shrink-0 text-system" /> : <GitBranch className="size-3.5 shrink-0 text-primary" />}
        <span className="min-w-0 flex-1 truncate">
          <Highlight text={kb.title} tokens={tokens} />
          {secondary && secondary.toLowerCase() !== kb.title.toLowerCase() && (
            <span className="ml-2 text-xs text-muted-foreground">
              {/* Mark the path only for what the title itself does not explain. */}
              <Highlight text={secondary} tokens={tokens.filter((token) => !kb.title.toLowerCase().includes(token))} />
            </span>
          )}
        </span>
      </Combobox.Item>
    );
  };

  return (
    <Combobox.Root
      inline
      open
      multiple
      autoHighlight
      value={selected}
      onValueChange={(ids: string[]) => onChange(ids)}
      inputValue={query}
      // Ticking a row must not empty the search: several matches are often ticked in a row.
      onInputValueChange={(value, details) => {
        if (details.reason === "input-change") setQuery(value);
      }}
    >
      <div className="flex min-h-0 flex-col">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Combobox.Input
            ref={input}
            autoFocus={autoFocus}
            placeholder="Search by name or repository…"
            aria-label="Search knowledge bases"
            spellCheck={false}
            className="h-9 w-full rounded-lg border border-input bg-card pl-8 pr-8 text-sm placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {chips
            .filter((chip) => chip.view === "all" || chip.view === "selected" || chip.count > 0)
            .map((chip) => (
              <button
                key={chip.view}
                type="button"
                onClick={() => setView(chip.view)}
                aria-pressed={view === chip.view}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
                  view === chip.view ? "bg-primary/14 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {chip.label} <span className="tabular-nums opacity-70">{chip.count}</span>
              </button>
            ))}
        </div>

        <Combobox.List aria-label="Knowledge bases" className={cn("mt-1.5 overflow-y-auto", listClassName)}>
          {groups.map((group) =>
            grouped ? (
              <Combobox.Group key={group[0].id}>
                <Combobox.GroupLabel className="sticky top-0 z-10 bg-popover px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group[0].kind === "system" ? "Systems" : "Repositories"}
                </Combobox.GroupLabel>
                {group.map(row)}
              </Combobox.Group>
            ) : (
              group.map(row)
            ),
          )}
          {matches.length > rows.length && (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              Showing the first {rows.length} of {matches.length}. Type a few letters to narrow the list down.
            </p>
          )}
          {matches.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">
              {kbs.length === 0
                ? "No knowledge bases yet."
                : tokens.length > 0
                  ? `Nothing matches “${query.trim()}”.`
                  : view === "selected"
                    ? "Nothing selected."
                    : "Nothing here."}
            </p>
          )}
        </Combobox.List>

        <div className="mt-1.5 flex min-h-7 items-center justify-between gap-3 border-t px-2 pt-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">
            {counts.selected > 0 ? (
              <>
                {counts.selected} selected ·{" "}
                <button type="button" className="font-medium hover:text-foreground" onClick={() => onChange([])}>
                  Clear
                </button>
              </>
            ) : (
              emptySelectionHint
            )}
          </span>
          {tokens.length > 0 && matches.length > 1 && (
            <button type="button" className="shrink-0 font-medium hover:text-foreground" onClick={() => setMatches(!allMatchesChosen)}>
              {allMatchesChosen ? "Deselect" : "Select"} all {matches.length} found
            </button>
          )}
        </div>
      </div>
    </Combobox.Root>
  );
}
