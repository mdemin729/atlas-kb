import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, FileSearch, FileText, FolderSearch, Info, PenLine, Quote, Square, Workflow } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import type { JobEvent } from "@shared/types";
import { api } from "@/lib/api";
import { useJobEvents, useTicker } from "@/lib/queries";
import { cn, formatDuration } from "@/lib/utils";
import { Button, Spinner } from "./ui";

function describe(event: JobEvent): { icon: typeof Info; text: string; code?: string; tone?: string } {
  if (event.kind === "tool") {
    const detail = event.detail ?? "";
    switch (event.tool) {
      case "Read":
        return { icon: FileText, text: "Read", code: detail };
      case "Write":
        return { icon: PenLine, text: "Wrote", code: detail, tone: "text-primary" };
      case "Edit":
        return { icon: PenLine, text: "Edited", code: detail, tone: "text-primary" };
      case "Glob":
        return { icon: FolderSearch, text: "Listed files", code: detail };
      case "Grep":
        return { icon: FileSearch, text: "Searched for", code: detail };
      default:
        return { icon: Workflow, text: event.tool ?? "Tool", code: detail };
    }
  }
  if (event.kind === "phase") return { icon: Workflow, text: event.message, tone: "font-medium text-foreground" };
  if (event.kind === "text") return { icon: Quote, text: event.message, tone: "italic" };
  if (event.kind === "error") return { icon: CircleAlert, text: event.message, tone: "text-destructive" };
  if (event.kind === "done") return { icon: CheckCircle2, text: event.message, tone: "text-success font-medium" };
  return { icon: Info, text: event.message };
}

export function EventRow({ event }: { event: JobEvent }) {
  const d = describe(event);
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18 }}
      className={cn("flex gap-2.5 py-1 text-[13px] leading-relaxed text-muted-foreground", d.tone)}
    >
      <d.icon className="mt-[3px] size-3.5 shrink-0 opacity-70" />
      <span className="min-w-0 break-words">
        {d.text}
        {d.code && <code className="ml-1.5 rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground/80">{d.code}</code>}
      </span>
    </motion.li>
  );
}

/** Live view of a running job: current phase, counters, the pages written so far and an activity feed. */
export function JobProgress({ jobId, title, className }: { jobId: string; title?: string; className?: string }) {
  const { events, status } = useJobEvents(jobId);
  const running = status === "running" || status === "queued" || status === "connecting";
  useTicker(running);
  const cancel = useMutation({ mutationFn: () => api.cancelJob(jobId) });
  const feed = useRef<HTMLDivElement>(null);

  const stats = useMemo(() => {
    const pages = new Set<string>();
    let reads = 0;
    let searches = 0;
    let phase = "Waiting in the queue";
    for (const e of events) {
      if (e.kind === "phase") phase = e.message;
      if (e.kind === "tool") {
        if (e.tool === "Read") reads++;
        else if (e.tool === "Glob" || e.tool === "Grep") searches++;
        else if ((e.tool === "Write" || e.tool === "Edit") && e.detail) pages.add(e.detail.replace(/^wiki\//, ""));
      }
    }
    return { pages: [...pages], reads, searches, phase };
  }, [events]);

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" });
  }, [events.length]);

  const startedAt = events[0]?.ts;
  const endedAt = running ? Date.now() : new Date(events[events.length - 1]?.ts ?? Date.now()).getTime();
  const elapsed = startedAt ? endedAt - new Date(startedAt).getTime() : 0;
  const lastTs = events[events.length - 1]?.ts;
  const quietMs = lastTs ? Date.now() - new Date(lastTs).getTime() : 0;

  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-card shadow-soft", className)}>
      <div className="flex items-center gap-3 border-b px-5 py-3.5">
        <div className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          {running ? (
            <>
              <span className="absolute inset-0 animate-ping rounded-xl bg-primary/15 [animation-duration:2.2s]" />
              <Spinner className="size-4 text-primary" />
            </>
          ) : status === "succeeded" ? (
            <CheckCircle2 className="size-4 text-success" />
          ) : (
            <CircleAlert className="size-4 text-destructive" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {title && <div className="text-xs text-muted-foreground">{title}</div>}
          <div className={cn("truncate text-sm font-medium", running && "shimmer-text")}>
            {running ? stats.phase : status === "succeeded" ? "Finished" : status === "cancelled" ? "Cancelled" : "Failed"}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-xs tabular-nums text-muted-foreground">
          <span title="Files read">{stats.reads} read</span>
          <span title="Searches">{stats.searches} searches</span>
          <span title="Pages written">{stats.pages.length} pages</span>
          <span className="w-14 text-right font-medium text-foreground">{formatDuration(elapsed)}</span>
        </div>
        {running && (
          <Button variant="ghost" size="sm" onClick={() => cancel.mutate()} loading={cancel.isPending}>
            <Square className="!size-3" /> Stop
          </Button>
        )}
      </div>

      {stats.pages.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b bg-muted/40 px-5 py-2.5">
          <AnimatePresence initial={false}>
            {stats.pages.map((page) => (
              <motion.span
                key={page}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                className="rounded-md border bg-card px-2 py-0.5 font-mono text-[11.5px]"
              >
                {page}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}

      <div ref={feed} className="max-h-72 overflow-y-auto px-5 py-3">
        <ul>
          {events.slice(-120).map((event) => (
            <EventRow key={event.seq} event={event} />
          ))}
        </ul>
        {events.length === 0 && <p className="py-2 text-sm text-muted-foreground">Connecting…</p>}
        {/* Writing a page is one long tool call with no events in between; say so instead of looking stuck. */}
        {running && quietMs > 12_000 && (
          <p className="flex items-center gap-2.5 py-1 text-[13px] text-muted-foreground">
            <span className="flex w-3.5 justify-center gap-0.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-1 animate-bounce rounded-full bg-primary/70" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </span>
            Thinking or writing a page · quiet for {formatDuration(quietMs)}
          </p>
        )}
      </div>
    </div>
  );
}
