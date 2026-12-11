import { useQuery } from "@tanstack/react-query";
import { Activity, Boxes, CheckCircle2, ChevronRight, CircleAlert, CircleSlash, Clock, GitBranch } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";
import type { Job } from "@shared/types";
import { EventRow, JobProgress } from "@/components/JobProgress";
import { Markdown } from "@/components/Markdown";
import { Badge, EmptyState, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useJobs, useModels, useSettings, useSystem } from "@/lib/queries";
import { cn, effortLabel, formatCost, formatDuration, formatTokens, timeAgo } from "@/lib/utils";

const TYPE_LABEL: Record<Job["type"], string> = { generate: "Generate", update: "Update", deepen: "Deepen", compose: "Compose" };

function StatusIcon({ status }: { status: Job["status"] }) {
  if (status === "running") return <Spinner className="size-4 text-primary" />;
  if (status === "queued") return <Clock className="size-4 text-muted-foreground" />;
  if (status === "succeeded") return <CheckCircle2 className="size-4 text-success" />;
  if (status === "cancelled") return <CircleSlash className="size-4 text-muted-foreground" />;
  return <CircleAlert className="size-4 text-destructive" />;
}

function FinishedJob({ job }: { job: Job }) {
  const detail = useQuery({ queryKey: ["job", job.id], queryFn: () => api.job(job.id) });
  if (detail.isLoading) return <Spinner className="m-4" />;
  return (
    <div className="grid gap-4 px-5 py-4">
      {job.error && (
        <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> {job.error}
        </div>
      )}
      {job.summary && (
        <div>
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Agent report</div>
          <div className="rounded-xl border bg-background px-4 py-3">
            <Markdown base="" className="prose-chat">
              {job.summary}
            </Markdown>
          </div>
        </div>
      )}
      <div>
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Activity log</div>
        <ul className="max-h-80 overflow-y-auto rounded-xl border bg-background px-4 py-2">
          {(detail.data?.events ?? []).map((event) => (
            <EventRow key={event.seq} event={event} />
          ))}
        </ul>
      </div>
    </div>
  );
}

export function JobsPage() {
  const { data: jobs = [], isLoading } = useJobs();
  const [open, setOpen] = useState<string | null>(null);
  const { data: system } = useSystem();
  const { data: settings } = useSettings();
  const models = useModels();
  /** The agent a job ran on: backend, model and effort, as far as each is known. */
  const agentOf = (job: Job) => {
    // The model list is the active backend's; a job from before backends were recorded is looked up in it as well.
    const listed = !job.backend || job.backend === settings?.backend ? models.find(job.model)?.label : undefined;
    return [
      system?.backends.find((backend) => backend.id === job.backend)?.label,
      job.model && (listed ?? job.model),
      job.effort && `${effortLabel(job.effort).toLowerCase()} effort`,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-8 py-10">
        <h1 className="font-display text-[28px] font-semibold">Jobs</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Every generation, update and composition is a job run by the local agent. Jobs run a few at a time; the rest wait
          in the queue.
        </p>

        <div className="mt-7 space-y-2.5">
          {isLoading && <Spinner className="size-5" />}
          {!isLoading && jobs.length === 0 && (
            <EmptyState icon={<Activity />} title="No jobs yet">
              Add a repository to see the agent at work.
            </EmptyState>
          )}
          {jobs.map((job, i) => {
            const active = job.status === "running" || job.status === "queued";
            const expanded = open === job.id || (active && open === null && i === 0);
            const duration = job.startedAt && job.finishedAt ? new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime() : null;
            const agent = agentOf(job);
            // A backend that reports no price leaves the cost out; the tokens still say what the job consumed.
            const totals = [formatDuration(duration), job.numTurns ? `${job.numTurns} turns` : "", formatTokens(job.tokens), formatCost(job.costUsd)].filter(Boolean).join(" · ");
            return (
              <motion.div
                key={job.id}
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.02, 0.3) }}
                className="overflow-hidden rounded-2xl border bg-card shadow-soft"
              >
                <button onClick={() => setOpen(expanded ? "" : job.id)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
                  <StatusIcon status={job.status} />
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", job.type === "compose" ? "bg-system/14 text-system" : "bg-primary/12 text-primary")}>
                    {job.type === "compose" ? <Boxes className="size-3.5" /> : <GitBranch className="size-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <Link to={`/kb/${job.kbId}`} onClick={(e) => e.stopPropagation()} className="truncate text-sm font-medium hover:text-primary">
                        {job.kbTitle}
                      </Link>
                      <Badge>{TYPE_LABEL[job.type]}</Badge>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {job.status === "queued" ? "queued" : `started ${timeAgo(job.startedAt ?? job.createdAt)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {agent && <span className="block">{agent}</span>}
                    {totals && <span className="block">{totals}</span>}
                  </span>
                  <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")} />
                </button>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden border-t bg-muted/30">
                      {active ? <JobProgress jobId={job.id} className="m-4" /> : <FinishedJob job={job} />}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
