import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Boxes, Check, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { ARCH_TEMPLATES, DEFAULT_TEMPLATE, type ArchTemplate } from "@shared/templates";
import type { Kb } from "@shared/types";
import { api } from "@/lib/api";
import { useKbs } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { KbPicker } from "./KbPicker";
import { Button, Dialog, DialogBody, DialogFooter, Field, Input, Label, Textarea } from "./ui";

function TemplatePicker({ value, onChange }: { value: ArchTemplate; onChange: (value: ArchTemplate) => void }) {
  const current = ARCH_TEMPLATES.find((t) => t.id === value) ?? ARCH_TEMPLATES[0];
  return (
    <div className="grid gap-1.5">
      <Label>Architecture template</Label>
      <div role="radiogroup" aria-label="Architecture template" className="grid grid-cols-3 gap-2">
        {ARCH_TEMPLATES.map((template) => {
          const active = template.id === value;
          return (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(template.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors",
                active ? "border-primary bg-primary/8 text-foreground" : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {template.name}
              <Check className={cn("size-4 shrink-0 text-primary", !active && "invisible")} />
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {current.summary} <span className="text-muted-foreground/80">Pages: {current.pages.join(", ")}.</span>
      </p>
    </div>
  );
}

/**
 * Composes a system-level knowledge base out of existing ones. Given `system`, it edits that
 * system instead: other sources or another architecture template, followed by a recomposition.
 */
export function ComposeDialog({
  open,
  onOpenChange,
  initialSourceIds = [],
  system,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSourceIds?: string[];
  system?: Kb;
}) {
  const { data: kbs = [] } = useKbs();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [focus, setFocus] = useState("");
  const [template, setTemplate] = useState<ArchTemplate>(DEFAULT_TEMPLATE);
  const [sourceIds, setSourceIds] = useState<string[]>([]);

  // Anything with pages can be a source, except the system itself and systems built on it (that would be a cycle).
  const candidates = useMemo(() => {
    const byId = new Map(kbs.map((kb) => [kb.id, kb]));
    const buildsOn = (id: string, target: string, seen = new Set<string>()): boolean => {
      if (id === target) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return (byId.get(id)?.sources ?? []).some((s) => buildsOn(s.id, target, seen));
    };
    return kbs.filter((kb) => kb.pageCount > 0 && !(system && buildsOn(kb.id, system.id)));
  }, [kbs, system]);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDescription("");
    setFocus(system?.focus ?? "");
    setTemplate(system?.template ?? DEFAULT_TEMPLATE);
    // A source that was deleted since the last composition cannot be kept.
    const available = new Set(candidates.map((kb) => kb.id));
    setSourceIds((system ? system.sources.map((s) => s.id) : initialSourceIds).filter((id) => available.has(id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["kbs"] });
    void queryClient.invalidateQueries({ queryKey: ["kb"] });
    void queryClient.invalidateQueries({ queryKey: ["jobs"] });
  };
  const compose = useMutation({
    mutationFn: () =>
      api.composeSystem({ title: title.trim(), description: description.trim() || undefined, focus: focus.trim() || undefined, template, sourceIds }),
    onSuccess: (result) => {
      invalidate();
      onOpenChange(false);
      navigate(`/kb/${result.id}`);
    },
    onError: (e) => toast.error("Could not start composition", { description: (e as Error).message }),
  });
  const recompose = useMutation({
    mutationFn: () => api.recomposeSystem(system!.id, { sourceIds, template, focus: focus.trim() }),
    onSuccess: () => {
      invalidate();
      onOpenChange(false);
    },
    onError: (e) => toast.error("Could not start composition", { description: (e as Error).message }),
  });

  const before = new Set(system?.sources.map((s) => s.id));
  const added = sourceIds.filter((id) => !before.has(id)).length;
  const removed = [...before].filter((id) => !sourceIds.includes(id)).length;
  const changes = [
    added > 0 && `${added} added`,
    removed > 0 && `${removed} removed`,
    system && template !== system.template && "template changed",
  ].filter(Boolean);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={system ? `Edit “${system.title}”` : "Compose a system knowledge base"}
      description={
        system
          ? "Add or remove sources, or switch the architecture template. The agent then writes the system pages again from the selected sources."
          : "Pick the knowledge bases that make up a system. The agent reads them and writes the level above: the system in its context, how the parts connect, and end-to-end flows."
      }
    >
      <DialogBody className="grid gap-4 pb-4">
        {!system && (
          <>
            <Field label="System name">
              <Input autoFocus placeholder="e.g. Payments platform" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="What is this system? (optional)" hint="One or two sentences of context the repositories themselves may not state.">
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Sources" hint="Other system knowledge bases can be sources too, which gives you more than two levels.">
          <div className="rounded-xl border p-2">
            <KbPicker
              kbs={candidates}
              selected={sourceIds}
              onChange={setSourceIds}
              autoFocus={!!system}
              listClassName="h-52"
              emptySelectionHint="Select at least two."
            />
          </div>
        </Field>
        <TemplatePicker value={template} onChange={setTemplate} />
        <Field label="Emphasis (optional)" hint="Anything the agent should pay special attention to, e.g. “data flows between billing and ledger”.">
          <Textarea rows={2} value={focus} onChange={(e) => setFocus(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        {system && <span className="mr-auto text-xs text-muted-foreground">{changes.length > 0 ? changes.join(" · ") : "No changes yet"}</span>}
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        {system ? (
          <Button variant="primary" disabled={sourceIds.length < 2} loading={recompose.isPending} onClick={() => recompose.mutate()}>
            <RefreshCw /> Recompose from {sourceIds.length} sources
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={title.trim().length < 2 || sourceIds.length < 2}
            loading={compose.isPending}
            onClick={() => compose.mutate()}
          >
            <Boxes /> Compose from {sourceIds.length} sources
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}
