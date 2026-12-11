import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  Layers,
  MessagesSquare,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { templateName } from "@shared/templates";
import type { KbDepth, KbDetail, KbPageMeta } from "@shared/types";
import { ComposeDialog } from "@/components/ComposeDialog";
import { CoverageSummary, ListingNotice, THOROUGH_COST } from "@/components/Coverage";
import { JobProgress } from "@/components/JobProgress";
import { useCan } from "@/lib/access";
import { RepoNotesDialog } from "@/components/RepoNotesDialog";
import { Markdown } from "@/components/Markdown";
import { Badge, Button, Dialog, DialogFooter, EmptyState, PanelToggle, Popover, PopoverContent, PopoverTrigger, Spinner, Tooltip } from "@/components/ui";
import { api } from "@/lib/api";
import { usePersistentFlag } from "@/lib/hooks";
import { useKb } from "@/lib/queries";
import { cn, extractToc, shortSha, timeAgo, type TocItem } from "@/lib/utils";

function PageNav({ kb, current }: { kb: KbDetail; current: string }) {
  const groups = useMemo(() => {
    const map = new Map<string, KbPageMeta[]>();
    for (const page of kb.pages) {
      const dir = page.path.includes("/") ? page.path.slice(0, page.path.lastIndexOf("/")) : "";
      map.set(dir, [...(map.get(dir) ?? []), page]);
    }
    return [...map.entries()];
  }, [kb.pages]);

  return (
    <nav className="space-y-4">
      {groups.map(([dir, pages]) => (
        <div key={dir}>
          {dir && (
            <div className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {dir.replace(/[-_]/g, " ")}
            </div>
          )}
          {pages.map((page) => {
            const active = page.path === current;
            return (
              <NavLink
                key={page.path}
                to={`/kb/${kb.id}/${page.path}`}
                title={page.summary}
                className={cn(
                  "relative block rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors",
                  active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="page-active"
                    className="absolute inset-0 rounded-lg bg-accent"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span className="relative line-clamp-2">{page.title}</span>
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Toc({ items, activeId }: { items: TocItem[]; activeId: string | null }) {
  if (items.length < 2) return null;
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">On this page</div>
      <ul className="space-y-0.5 border-l">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={cn(
                "-ml-px block border-l py-1 text-[12.5px] leading-snug transition-colors",
                item.level === 3 ? "pl-6" : "pl-3",
                activeId === item.id
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Header({ kb }: { kb: KbDetail }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const system = kb.kind === "system";
  const busy = !!kb.activeJobId;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["kbs"] });
    void queryClient.invalidateQueries({ queryKey: ["kb", kb.id] });
    void queryClient.invalidateQueries({ queryKey: ["jobs"] });
  };
  const manages = useCan("kb.manage");
  const asks = useCan("ask");
  const refresh = useMutation({
    mutationFn: (job: { mode: "update" | "regenerate"; depth?: KbDepth }) => api.refreshKb(kb.id, job.mode, job.depth),
    onSuccess: invalidate,
    onError: (e) => toast.error("Could not start the job", { description: (e as Error).message }),
  });
  const remove = useMutation({
    mutationFn: () => api.removeKb(kb.id),
    onSuccess: () => {
      invalidate();
      navigate("/");
      toast.success(`“${kb.title}” deleted`);
    },
    onError: (e) => toast.error("Could not delete", { description: (e as Error).message }),
  });
  const ask = useMutation({
    mutationFn: () => api.createChat([kb.id]),
    onSuccess: (chat) => {
      void queryClient.invalidateQueries({ queryKey: ["chats"] });
      navigate(`/chat/${chat.id}`);
    },
  });

  /** A large repository whose pages were written as an overview can be deepened where it is. */
  const deepens = !system && !!kb.coverage?.large && kb.coverage.depth !== "thorough";

  const commitUrl = kb.repoUrl && kb.commitSha ? `${kb.repoUrl}${kb.provider === "gitlab" ? "/-/commit/" : "/commit/"}${kb.commitSha}` : null;

  return (
    <header className="border-b bg-background/85 px-8 py-4 backdrop-blur-md">
      <div className="flex items-start gap-4">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", system ? "bg-system/14 text-system" : "bg-primary/12 text-primary")}>
          {system ? <Boxes className="size-5" /> : <GitBranch className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-xl font-semibold">{kb.title}</h1>
            <Badge tone={system ? "system" : "primary"}>{system ? "System" : "Repository"}</Badge>
            {system && (
              <Tooltip label="The architecture description template these pages follow. Change it with Edit.">
                <Badge>{templateName(kb.template)}</Badge>
              </Tooltip>
            )}
            {kb.stale && (
              <Tooltip label="A source knowledge base was regenerated after this one was composed. Recompose to bring it up to date.">
                <Badge tone="warning">
                  <RefreshCw /> sources changed
                </Badge>
              </Tooltip>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {kb.repoUrl && (
              <a href={kb.repoUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-foreground">
                <ExternalLink className="size-3" /> {kb.repoUrl.replace(/^https?:\/\//, "")}
              </a>
            )}
            {kb.branch && (
              <span className="flex items-center gap-1">
                <GitBranch className="size-3" /> {kb.branch}
              </span>
            )}
            {commitUrl && (
              <a href={commitUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono hover:text-foreground">
                <GitCommitHorizontal className="size-3" /> {shortSha(kb.commitSha)}
              </a>
            )}
            {kb.generatedAt && <span>generated {timeAgo(kb.generatedAt)}</span>}
            {kb.pageCount > 0 && <span>{kb.pageCount} pages</span>}
            <CoverageSummary kb={kb} />
          </div>
          {(system ? kb.sources.length > 0 : kb.usedBy.length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">{system ? "Composed from" : "Part of"}</span>
              {(system ? kb.sources : kb.usedBy).map((ref) => (
                <Link
                  key={ref.id}
                  to={`/kb/${ref.id}`}
                  className="rounded-md border bg-card px-2 py-0.5 font-medium transition-colors hover:border-primary/50 hover:text-primary"
                >
                  {ref.title}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {asks && (
            <Button variant="outline" size="sm" onClick={() => ask.mutate()} loading={ask.isPending} disabled={kb.pageCount === 0}>
              <MessagesSquare /> Ask
            </Button>
          )}
          {manages && (system ? (
            <>
              <Tooltip label="Change the sources, the architecture template or what the agent is told">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditOpen(true)}>
                  <SlidersHorizontal /> Edit
                </Button>
              </Tooltip>
              <Button variant="outline" size="sm" disabled={busy} loading={refresh.isPending} onClick={() => refresh.mutate({ mode: "regenerate" })}>
                <RefreshCw /> Recompose
              </Button>
            </>
          ) : (
            <>
            <Tooltip label="Say what this repository is and what the agent should emphasise">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <SlidersHorizontal /> Edit
              </Button>
            </Tooltip>
            <Popover open={menuOpen} onOpenChange={setMenuOpen}>
              <PopoverTrigger render={<Button variant="outline" size="sm" disabled={busy} loading={refresh.isPending} />}>
                  <RefreshCw /> Update <ChevronDown className="!size-3 opacity-60" />
                </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                {[
                  {
                    key: "update",
                    job: { mode: "update" as const },
                    icon: RefreshCw,
                    title: "Update from new commits",
                    text: "Fetch the repository and let the agent revise only the pages affected by what changed.",
                  },
                  // Offered for a large repository whose pages are an overview: the expensive step is asked for, never assumed.
                  ...(deepens
                    ? [
                        {
                          key: "deepen",
                          job: { mode: "update" as const, depth: "thorough" as const },
                          icon: Layers,
                          title: "Deepen",
                          text: `Keep the pages and let the agent read the code of every large part: it writes the pages that are missing and revises the ones written from file listings. ${THOROUGH_COST}`,
                        },
                      ]
                    : []),
                  {
                    key: "regenerate",
                    job: { mode: "regenerate" as const },
                    icon: RotateCcw,
                    title: "Regenerate from scratch",
                    text:
                      kb.depth === "thorough" && kb.coverage?.large
                        ? `Discard the current pages and write the whole knowledge base again, as a thorough wiki. ${THOROUGH_COST}`
                        : "Discard the current pages and write the whole knowledge base again.",
                  },
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => {
                      setMenuOpen(false);
                      refresh.mutate(item.job);
                    }}
                    className="flex w-full gap-3 rounded-lg p-2.5 text-left transition-colors hover:bg-accent"
                  >
                    <item.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>
                      <span className="block text-sm font-medium">{item.title}</span>
                      <span className="block text-xs leading-relaxed text-muted-foreground">{item.text}</span>
                    </span>
                  </button>
                ))}
              </PopoverContent>
            </Popover>
            </>
          ))}
          {manages && (
            <Tooltip label="Delete knowledge base">
              <Button variant="ghost" size="icon" className="size-8" disabled={busy} onClick={() => setConfirmDelete(true)} aria-label="Delete">
                <Trash2 />
              </Button>
            </Tooltip>
          )}
        </div>
      </div>
      {system ? <ComposeDialog open={editOpen} onOpenChange={setEditOpen} system={kb} /> : <RepoNotesDialog open={editOpen} onOpenChange={setEditOpen} kb={kb} />}
      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${kb.title}”?`}
        description={
          kb.usedBy.length > 0
            ? `Its pages and local clone are removed. ${kb.usedBy.map((u) => u.title).join(", ")} will keep the text already composed from it, but links into it will stop working.`
            : "Its pages and the local clone of the repository are removed from disk. The repository itself is not touched."
        }
        className="max-w-md"
      >
        <DialogFooter className="border-t-0">
          <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button variant="destructive" loading={remove.isPending} onClick={() => remove.mutate()}>
            <Trash2 /> Delete
          </Button>
        </DialogFooter>
      </Dialog>
    </header>
  );
}

export function KbPage() {
  const seesJobs = useCan("jobs.read");
  const params = useParams();
  const kbId = params.kbId ?? "";
  const pagePath = params["*"] || "index.md";
  const location = useLocation();
  const { data: kb, isLoading, error } = useKb(kbId);
  const scroller = useRef<HTMLDivElement>(null);
  const [activeHeading, setActiveHeading] = useState<string | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = usePersistentFlag("atlas.kb.pages.collapsed");

  const hasPages = (kb?.pages.length ?? 0) > 0;
  const page = useQuery({
    queryKey: ["kb-page", kbId, pagePath, kb?.generatedAt],
    queryFn: () => api.kbPage(kbId, pagePath),
    enabled: hasPages,
    retry: false,
  });

  const toc = useMemo(() => (page.data ? extractToc(page.data.content) : []), [page.data]);
  const index = kb?.pages.findIndex((p) => p.path === pagePath) ?? -1;
  const prev = index > 0 ? kb!.pages[index - 1] : null;
  const next = index >= 0 && index < (kb?.pages.length ?? 0) - 1 ? kb!.pages[index + 1] : null;

  // New page: back to the top (or to the anchor from the URL once the content is in the DOM).
  useEffect(() => {
    setSourcesOpen(false);
    if (!page.data) return;
    const id = decodeURIComponent(location.hash.slice(1));
    const timer = setTimeout(() => {
      const target = id ? document.getElementById(id) : null;
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      else if (!id) scroller.current?.scrollTo({ top: 0 });
    }, 60);
    return () => clearTimeout(timer);
  }, [page.data, location.hash, pagePath]);

  // Highlight the heading the reader is currently under.
  useEffect(() => {
    const el = scroller.current;
    if (!el || toc.length === 0) return;
    const onScroll = () => {
      let current: string | null = null;
      for (const item of toc) {
        const node = document.getElementById(item.id);
        if (node && node.getBoundingClientRect().top - el.getBoundingClientRect().top < 120) current = item.id;
      }
      setActiveHeading(current);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [toc]);

  if (isLoading)
    return (
      <div className="grid h-full place-items-center">
        <Spinner className="size-6" />
      </div>
    );
  if (error || !kb)
    return (
      <EmptyState icon={<CircleAlert />} title="Knowledge base not found" action={<Link to="/" className="wiki-link text-sm">Back to the library</Link>}>
        It may have been deleted.
      </EmptyState>
    );

  const sourceRepo = kb.kind === "repo" && kb.repoUrl && kb.commitSha ? { url: kb.repoUrl, sha: kb.commitSha, provider: kb.provider } : undefined;
  const base = `${kb.id}/${pagePath.includes("/") ? `${pagePath.slice(0, pagePath.lastIndexOf("/"))}/` : ""}`;

  return (
    <div className="flex h-full flex-col">
      <Header kb={kb} />
      {!hasPages ? (
        <div className="flex-1 overflow-y-auto bg-contours">
          <div className="mx-auto max-w-3xl px-8 py-12">
            {kb.activeJobId ? (
              <>
                <h2 className="font-display text-2xl font-semibold">
                  {kb.kind === "system" ? "Composing the system view" : "Writing the knowledge base"}
                </h2>
                <p className="mt-2 mb-6 text-sm leading-relaxed text-muted-foreground">
                  {kb.kind === "system"
                    ? "The agent reads the source knowledge bases, matches what each part provides and consumes, and writes the level above them."
                    : "The agent clones the repository, explores the code with read-only tools and writes Markdown pages with diagrams. You can leave this page; the job keeps running."}
                </p>
                {/* The log narrates the repository; a reader is told that the pages are on their way. */}
                {seesJobs ? <JobProgress jobId={kb.activeJobId} /> : <p className="text-sm text-muted-foreground">The pages appear here when the job is finished.</p>}
              </>
            ) : (
              <EmptyState icon={<CircleAlert />} title={kb.status === "failed" ? "Generation failed" : "No pages yet"}>
                {kb.lastError ?? (seesJobs ? "Start a generation job with the Update button above." : "This knowledge base has not been written yet.")}
              </EmptyState>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* The page list folds into a strip; the outer element animates and clips, the inner one keeps its width. */}
          <aside
            className={cn(
              "hidden shrink-0 overflow-hidden border-r transition-[width] duration-200 ease-out md:block",
              navCollapsed ? "w-11" : "w-60",
            )}
          >
            {navCollapsed ? (
              <div className="flex justify-center py-4">
                <PanelToggle collapsed onToggle={() => setNavCollapsed(false)} what="the page list" side="right" />
              </div>
            ) : (
              <div className="h-full w-60 overflow-y-auto px-3 py-4">
                <div className="mb-2 flex items-center justify-between pl-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">Pages</span>
                  <PanelToggle collapsed={false} onToggle={() => setNavCollapsed(true)} what="the page list" />
                </div>
                <PageNav kb={kb} current={pagePath} />
              </div>
            )}
          </aside>
          <div ref={scroller} className="min-w-0 flex-1 overflow-y-auto scroll-smooth">
            <div className="mx-auto flex max-w-[1180px] gap-10 px-8 py-8">
              <article className="min-w-0 flex-1">
                <AnimatePresence>
                  {kb.activeJobId && seesJobs && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <JobProgress jobId={kb.activeJobId} title="Updating this knowledge base" className="mb-8" />
                    </motion.div>
                  )}
                </AnimatePresence>
                {kb.status === "ready" && kb.lastError && !kb.activeJobId && (
                  <div className="mb-6 flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm">
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                    <span>
                      The last job failed, so these pages are from the previous run. <span className="text-muted-foreground">{kb.lastError}</span>
                    </span>
                  </div>
                )}
                {page.isLoading ? (
                  <div className="grid place-items-center py-24">
                    <Spinner className="size-5" />
                  </div>
                ) : page.isError || !page.data ? (
                  <EmptyState icon={<CircleAlert />} title="Page not found" action={<Link to={`/kb/${kb.id}`} className="wiki-link text-sm">Open the index</Link>}>
                    <code className="font-mono text-xs">{pagePath}</code> does not exist in this knowledge base.
                  </EmptyState>
                ) : (
                  <motion.div key={pagePath} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
                    <ListingNotice kb={kb} page={pagePath} />
                    <Markdown base={base} sourceRepo={sourceRepo}>
                      {page.data.content}
                    </Markdown>

                    {page.data.sources.length > 0 && (
                      <div className="mt-10 rounded-xl border bg-card">
                        <button
                          onClick={() => setSourcesOpen((o) => !o)}
                          className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] font-medium text-muted-foreground hover:text-foreground"
                        >
                          <FileCode2 className="size-4" />
                          Based on {page.data.sources.length} {kb.kind === "system" ? "source pages" : "source paths"}
                          <ChevronDown className={cn("ml-auto size-4 transition-transform", sourcesOpen && "rotate-180")} />
                        </button>
                        <AnimatePresence initial={false}>
                          {sourcesOpen && (
                            <motion.ul initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden border-t">
                              {page.data.sources.map((source) => (
                                <li key={source} className="border-b px-4 py-1.5 font-mono text-xs last:border-b-0">
                                  {kb.kind === "system" && source.toLowerCase().endsWith(".md") ? (
                                    <Link to={`/kb/${source}`} className="wiki-link">
                                      {source}
                                    </Link>
                                  ) : sourceRepo ? (
                                    <a
                                      className="hover:text-primary"
                                      target="_blank"
                                      rel="noreferrer"
                                      href={`${sourceRepo.url}${sourceRepo.provider === "gitlab" ? "/-/tree/" : "/tree/"}${sourceRepo.sha}/${source}`}
                                    >
                                      {source}
                                    </a>
                                  ) : (
                                    source
                                  )}
                                </li>
                              ))}
                            </motion.ul>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    <div className="mt-8 grid grid-cols-2 gap-3 border-t pt-6">
                      {prev ? (
                        <Link to={`/kb/${kb.id}/${prev.path}`} className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/50">
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5" /> Previous
                          </span>
                          <span className="mt-1 block text-sm font-medium">{prev.title}</span>
                        </Link>
                      ) : (
                        <span />
                      )}
                      {next && (
                        <Link to={`/kb/${kb.id}/${next.path}`} className="group rounded-xl border bg-card p-4 text-right transition-colors hover:border-primary/50">
                          <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                            Next <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                          <span className="mt-1 block text-sm font-medium">{next.title}</span>
                        </Link>
                      )}
                    </div>
                  </motion.div>
                )}
              </article>
              <aside className="sticky top-8 hidden h-fit max-h-[calc(100vh-12rem)] w-52 shrink-0 overflow-y-auto 2xl:block">
                <Toc items={toc} activeId={activeHeading} />
              </aside>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
