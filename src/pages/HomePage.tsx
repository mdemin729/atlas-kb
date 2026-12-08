import { Boxes, CircleAlert, FileText, GitBranch, GitCommitHorizontal, Layers, Plus, RefreshCw, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { templateName } from "@shared/templates";
import type { Kb } from "@shared/types";
import { AddReposDialog } from "@/components/AddReposDialog";
import { ComposeDialog } from "@/components/ComposeDialog";
import { Badge, Button, Checkbox, EmptyState, Input, Segmented, Spinner } from "@/components/ui";
import { useCan } from "@/lib/access";
import { useJobs, useKbs } from "@/lib/queries";
import { cn, shortSha, timeAgo } from "@/lib/utils";

function StatusBadge({ kb }: { kb: Kb }) {
  if (kb.status === "generating")
    return (
      <Badge tone="primary">
        <Spinner className="size-3 text-primary" /> generating
      </Badge>
    );
  if (kb.status === "queued") return <Badge tone="neutral">queued</Badge>;
  if (kb.status === "failed")
    return (
      <Badge tone="danger">
        <CircleAlert /> failed
      </Badge>
    );
  if (kb.stale)
    return (
      <Badge tone="warning">
        <RefreshCw /> sources changed
      </Badge>
    );
  return null;
}

function KbCard({ kb, index, selected, onSelect, selecting, canCompose }: { kb: Kb; index: number; selected: boolean; onSelect: () => void; selecting: boolean; canCompose: boolean }) {
  const system = kb.kind === "system";
  // Selecting is for composing a system from the selection.
  const selectable = canCompose && kb.pageCount > 0;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.4), ease: [0.2, 0.7, 0.2, 1] }}
      whileHover={{ y: -3 }}
      className={cn(
        "group relative flex flex-col rounded-2xl border bg-card shadow-soft transition-[box-shadow,border-color] duration-200 hover:shadow-lift",
        selected && "border-primary ring-2 ring-primary/25",
      )}
    >
      {selectable && (
        <div
          className={cn(
            "absolute right-3 top-3 z-10 transition-opacity",
            selected || selecting ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
          )}
        >
          <Checkbox checked={selected} onCheckedChange={onSelect} aria-label={`Select ${kb.title}`} />
        </div>
      )}
      <Link to={`/kb/${kb.id}`} className="flex flex-1 flex-col gap-3 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              system ? "bg-system/14 text-system" : "bg-primary/12 text-primary",
            )}
          >
            {system ? <Boxes className="size-5" /> : <GitBranch className="size-5" />}
          </span>
          <div className="min-w-0 flex-1 pr-6">
            <h3 className="truncate font-display text-[16px] font-semibold leading-tight">{kb.title}</h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {system ? `System · ${templateName(kb.template)} · ${kb.sources.length} sources` : (kb.repoUrl ?? "").replace(/^https?:\/\//, "")}
            </p>
          </div>
        </div>
        <p className="line-clamp-3 min-h-[3.75rem] text-[13px] leading-5 text-muted-foreground">
          {kb.description ||
            (kb.status === "failed"
              ? (kb.lastError ?? "Generation failed.")
              : kb.pageCount === 0
                ? "The agent is working on this knowledge base…"
                : "No description.")}
        </p>
        <div className="mt-auto flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <FileText className="size-3.5" /> {kb.pageCount}
          </span>
          {kb.commitSha && (
            <span className="flex items-center gap-1 font-mono">
              <GitCommitHorizontal className="size-3.5" /> {shortSha(kb.commitSha)}
            </span>
          )}
          {kb.generatedAt && <span>{timeAgo(kb.generatedAt)}</span>}
          <span className="ml-auto">
            <StatusBadge kb={kb} />
          </span>
        </div>
      </Link>
    </motion.div>
  );
}

export function HomePage() {
  const { data: kbs = [], isLoading } = useKbs();
  const { data: jobs = [] } = useJobs();
  const manages = useCan("kb.manage");
  const [filter, setFilter] = useState<"all" | "system" | "repo">("all");
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kbs.filter(
      (kb) =>
        (filter === "all" || kb.kind === filter) &&
        (!q || kb.title.toLowerCase().includes(q) || kb.description.toLowerCase().includes(q) || (kb.repoUrl ?? "").toLowerCase().includes(q)),
    );
  }, [kbs, filter, search]);

  const stats = [
    { label: "Repositories", value: kbs.filter((kb) => kb.kind === "repo").length, icon: GitBranch },
    { label: "Systems", value: kbs.filter((kb) => kb.kind === "system").length, icon: Boxes },
    { label: "Pages", value: kbs.reduce((sum, kb) => sum + kb.pageCount, 0), icon: FileText },
    { label: "Jobs running", value: jobs.filter((j) => j.status === "running" || j.status === "queued").length, icon: Layers },
  ];

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="relative h-full">
     <div className="h-full overflow-y-auto">
      <header className="bg-contours border-b">
        <div className="mx-auto max-w-6xl px-8 pt-10 pb-8">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <h1 className="font-display text-[34px] font-semibold leading-tight">Knowledge bases</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              Architecture wikis written by a coding agent from your repositories, and system-level wikis composed on top of
              them. Markdown and Mermaid on disk, readable by people and by other agents.
            </p>
            {manages && (
              <div className="mt-6 flex flex-wrap gap-2">
                <Button variant="primary" size="lg" onClick={() => setAddOpen(true)}>
                  <Plus /> Add repositories
                </Button>
                <Button variant="outline" size="lg" onClick={() => setComposeOpen(true)} disabled={kbs.filter((kb) => kb.pageCount > 0).length < 2}>
                  <Boxes /> Compose a system
                </Button>
              </div>
            )}
          </motion.div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 + i * 0.05 }}
                className="rounded-xl border bg-card/70 px-4 py-3 backdrop-blur-sm"
              >
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <stat.icon className="size-3.5" /> {stat.label}
                </div>
                <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{stat.value}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-8 py-6">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Segmented
            id="kb-filter"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "system", label: "Systems" },
              { value: "repo", label: "Repositories" },
            ]}
          />
          <div className="relative ml-auto w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Filter…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-24">
            <Spinner className="size-6" />
          </div>
        ) : kbs.length === 0 ? (
          <EmptyState
            icon={<GitBranch />}
            title="No knowledge bases yet"
            action={
              manages ? (
                <Button variant="primary" onClick={() => setAddOpen(true)}>
                  <Plus /> Add your first repository
                </Button>
              ) : undefined
            }
          >
            {manages
              ? "Point Atlas at a GitHub or GitLab repository. The agent explores the code and writes an architecture wiki with diagrams; it usually takes a few minutes per repository."
              : "Nothing has been added to this installation yet. An editor or an administrator adds repositories."}
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState icon={<Search />} title="Nothing matches the filter" />
        ) : (
          <div className="grid gap-4 pb-24 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {visible.map((kb, i) => (
                <KbCard key={kb.id} kb={kb} index={i} selected={selected.has(kb.id)} selecting={selected.size > 0} onSelect={() => toggle(kb.id)} canCompose={manages} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
     </div>

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center"
          >
            <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border bg-popover py-2 pl-5 pr-2 shadow-lift">
              <span className="text-sm">
                <span className="font-semibold">{selected.size}</span> selected
              </span>
              <Button variant="primary" disabled={selected.size < 2} onClick={() => setComposeOpen(true)}>
                <Boxes /> Compose a system
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setSelected(new Set())} aria-label="Clear selection">
                <X />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AddReposDialog open={addOpen} onOpenChange={setAddOpen} />
      <ComposeDialog
        open={composeOpen}
        onOpenChange={(open) => {
          setComposeOpen(open);
          if (!open) setSelected(new Set());
        }}
        initialSourceIds={[...selected]}
      />
    </div>
  );
}
