import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { GitBranch, Link2, Lock, Plug, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useConnections } from "@/lib/queries";
import { cn, timeAgo } from "@/lib/utils";
import type { KbDepth } from "@shared/types";
import { ContextField, EmphasisField } from "./AgentNotes";
import { THOROUGH_COST } from "./Coverage";
import { Badge, Button, Checkbox, Dialog, DialogBody, DialogFooter, Field, Input, Segmented, Spinner, Textarea } from "./ui";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function RepoPicker({
  connectionId,
  selected,
  onToggle,
}: {
  connectionId: string;
  selected: Map<string, string>;
  onToggle: (url: string, name: string) => void;
}) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search, 300);
  const repos = useInfiniteQuery({
    queryKey: ["connection-repos", connectionId, query],
    queryFn: ({ pageParam }) => api.connectionRepos(connectionId, query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
  });
  const items = repos.data?.pages.flatMap((p) => p.repos) ?? [];

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search repositories…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="h-72 overflow-y-auto rounded-xl border bg-card">
        {repos.isLoading && (
          <div className="grid h-full place-items-center">
            <Spinner />
          </div>
        )}
        {repos.isError && <p className="p-4 text-sm text-destructive">{(repos.error as Error).message}</p>}
        {!repos.isLoading && !repos.isError && items.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">No repositories found.</p>
        )}
        {items.map((repo) => {
          const checked = selected.has(repo.url);
          return (
            <label
              key={repo.url}
              className={cn(
                "flex cursor-pointer items-start gap-3 border-b px-3 py-2.5 last:border-b-0 transition-colors hover:bg-accent/50",
                repo.kbId && "cursor-default opacity-60 hover:bg-transparent",
              )}
            >
              <Checkbox
                className="mt-0.5"
                checked={checked || !!repo.kbId}
                disabled={!!repo.kbId}
                onCheckedChange={() => onToggle(repo.url, repo.fullName)}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="truncate">{repo.fullName}</span>
                  {repo.private && <Lock className="size-3 shrink-0 text-muted-foreground" />}
                  {repo.kbId && <Badge tone="success">added</Badge>}
                </span>
                {repo.description && <span className="line-clamp-1 text-xs text-muted-foreground">{repo.description}</span>}
              </span>
              <span className="shrink-0 pt-0.5 text-[11px] text-muted-foreground">{timeAgo(repo.updatedAt)}</span>
            </label>
          );
        })}
        {repos.hasNextPage && (
          <div className="p-2 text-center">
            <Button variant="ghost" size="sm" onClick={() => repos.fetchNextPage()} loading={repos.isFetchingNextPage}>
              Load more
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AddReposDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: connections = [] } = useConnections();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"url" | "browse">("url");
  const [urls, setUrls] = useState("");
  const [branch, setBranch] = useState("");
  const [context, setContext] = useState("");
  const [focus, setFocus] = useState("");
  const [depth, setDepth] = useState<KbDepth>("overview");
  const [connectionId, setConnectionId] = useState("");
  const [selected, setSelected] = useState<Map<string, string>>(new Map());

  const activeConnection = connections.find((c) => c.id === connectionId) ?? connections[0];
  const urlList = urls
    .split(/[\s,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
  const count = mode === "url" ? urlList.length : selected.size;

  useEffect(() => {
    if (!open) return;
    setUrls("");
    setBranch("");
    setContext("");
    setFocus("");
    setDepth("overview");
    setSelected(new Map());
  }, [open]);

  const add = useMutation({
    mutationFn: () =>
      api.addRepos({
        repos:
          mode === "url"
            ? // What is said about one repository is not said about several: the fields are shown for one URL only.
              urlList.map((url) =>
                urlList.length === 1 ? { url, branch: branch || null, context: context.trim() || null, focus: focus.trim() || null, depth } : { url },
              )
            : [...selected.keys()].map((url) => ({ url, connectionId: activeConnection?.id })),
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["kbs"] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
      toast.success(
        `${result.created.length} ${result.created.length === 1 ? "repository" : "repositories"} queued for generation`,
        { description: result.skipped.length ? `${result.skipped.length} skipped: ${result.skipped[0].reason}` : undefined },
      );
      onOpenChange(false);
    },
    onError: (e) => toast.error("Could not add repositories", { description: (e as Error).message }),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add repositories"
      description="Each repository gets its own knowledge base. Atlas clones it, and a local agent reads the code and writes the wiki."
    >
      <DialogBody className="grid gap-4 pb-4">
        <Segmented
          id="add-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "url", label: (<><Link2 className="size-3.5" /> By URL</>) },
            { value: "browse", label: (<><Plug className="size-3.5" /> From GitHub / GitLab</>) },
          ]}
        />

        {mode === "url" ? (
          <>
            <Field
              label="Repository URLs"
              hint="One per line. Public repositories work as is; private ones use the token of a connection for the same host."
            >
              <Textarea
                rows={4}
                autoFocus
                spellCheck={false}
                className="font-mono text-[13px]"
                placeholder={"https://github.com/owner/repo\nhttps://gitlab.com/group/project"}
                value={urls}
                onChange={(e) => setUrls(e.target.value)}
              />
            </Field>
            {urlList.length <= 1 ? (
              <>
                <Field label="Branch (optional)" hint="Defaults to the repository's default branch.">
                  <div className="relative">
                    <GitBranch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-9" placeholder="main" value={branch} onChange={(e) => setBranch(e.target.value)} />
                  </div>
                </Field>
                <ContextField kind="repo" value={context} onChange={setContext} />
                <EmphasisField kind="repo" value={focus} onChange={setFocus} />
                <Field
                  label="Depth"
                  hint={
                    depth === "thorough"
                      ? `For a large repository: a page for every large part, each written after its code was read. ${THOROUGH_COST} A small repository is written the same either way.`
                      : "A handful of pages from a survey of the code. A large repository can be deepened later from its page."
                  }
                >
                  <Segmented
                    id="add-depth"
                    value={depth}
                    onChange={setDepth}
                    options={[
                      { value: "overview", label: "Overview" },
                      { value: "thorough", label: "Thorough" },
                    ]}
                  />
                </Field>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                What a repository is, what to emphasise and how deep to go can be said for one repository at a time: here with a single URL, or later on its page. Several at once are written as overviews.
              </p>
            )}
          </>
        ) : connections.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            <p>No connections yet. Add a GitHub or GitLab access token to browse the repositories you have access to.</p>
            <Link
              to="/settings"
              onClick={() => onOpenChange(false)}
              className="mt-3 inline-flex h-8 items-center rounded-lg border bg-card px-3 text-[13px] font-medium text-foreground hover:bg-accent"
            >
              Open settings
            </Link>
          </div>
        ) : (
          <>
            <Field label="Connection">
              <Select value={activeConnection?.id ?? null} onValueChange={(value) => value && (setConnectionId(value), setSelected(new Map()))}>
                <SelectTrigger aria-label="Connection" className="w-full">
                  <SelectValue>{() => (activeConnection ? `${activeConnection.label} (${activeConnection.provider})` : "")}</SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  <SelectGroup>
                    {connections.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label} ({c.provider})
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            {activeConnection && (
              <RepoPicker
                key={activeConnection.id}
                connectionId={activeConnection.id}
                selected={selected}
                onToggle={(url, name) =>
                  setSelected((prev) => {
                    const next = new Map(prev);
                    if (next.has(url)) next.delete(url);
                    else next.set(url, name);
                    return next;
                  })
                }
              />
            )}
          </>
        )}

      </DialogBody>
      <DialogFooter>
        <span className="mr-auto text-xs text-muted-foreground">{count > 0 ? `${count} selected` : ""}</span>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" disabled={count === 0} loading={add.isPending} onClick={() => add.mutate()}>
          Generate {count > 1 ? `${count} knowledge bases` : "knowledge base"}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
