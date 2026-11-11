import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Boxes, GitBranch } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useKbs } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { Button, Checkbox, Dialog, DialogBody, DialogFooter, Field, Input, Textarea } from "./ui";

/** Composes a system-level knowledge base (C4 context/container level) out of existing ones. */
export function ComposeDialog({
  open,
  onOpenChange,
  initialSourceIds = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSourceIds?: string[];
}) {
  const { data: kbs = [] } = useKbs();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [focus, setFocus] = useState("");
  const [sourceIds, setSourceIds] = useState<Set<string>>(new Set());

  const candidates = kbs.filter((kb) => kb.pageCount > 0);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDescription("");
    setFocus("");
    setSourceIds(new Set(initialSourceIds));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const compose = useMutation({
    mutationFn: () =>
      api.composeSystem({ title: title.trim(), description: description.trim() || undefined, focus: focus.trim() || undefined, sourceIds: [...sourceIds] }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["kbs"] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
      onOpenChange(false);
      navigate(`/kb/${result.id}`);
    },
    onError: (e) => toast.error("Could not start composition", { description: (e as Error).message }),
  });

  const toggle = (id: string) =>
    setSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Compose a system knowledge base"
      description="Pick the knowledge bases that make up a system. The agent reads them and writes the level above: system context, how the parts connect, and end-to-end flows."
    >
      <DialogBody className="grid gap-4 pb-4">
        <Field label="System name">
          <Input autoFocus placeholder="e.g. Payments platform" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What is this system? (optional)" hint="One or two sentences of context the repositories themselves may not state.">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={`Sources (${sourceIds.size} selected)`} hint="Other system knowledge bases can be sources too, which gives you more than two levels.">
          <div className="max-h-56 overflow-y-auto rounded-xl border bg-card">
            {candidates.length === 0 && <p className="p-4 text-sm text-muted-foreground">No finished knowledge bases yet.</p>}
            {candidates.map((kb) => (
              <label
                key={kb.id}
                className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 last:border-b-0 transition-colors hover:bg-accent/50"
              >
                <Checkbox checked={sourceIds.has(kb.id)} onCheckedChange={() => toggle(kb.id)} />
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-md", kb.kind === "system" ? "bg-system/14 text-system" : "bg-primary/12 text-primary")}>
                  {kb.kind === "system" ? <Boxes className="size-3.5" /> : <GitBranch className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{kb.title}</span>
                  {kb.description && <span className="line-clamp-1 text-xs text-muted-foreground">{kb.description}</span>}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{kb.pageCount} pages</span>
              </label>
            ))}
          </div>
        </Field>
        <Field label="Emphasis (optional)" hint="Anything the agent should pay special attention to, e.g. “data flows between billing and ledger”.">
          <Textarea rows={2} value={focus} onChange={(e) => setFocus(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={title.trim().length < 2 || sourceIds.size < 2}
          loading={compose.isPending}
          onClick={() => compose.mutate()}
        >
          <Boxes /> Compose from {sourceIds.size} sources
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
