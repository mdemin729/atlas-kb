import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { KbDepth, KbDetail } from "@shared/types";
import { api } from "@/lib/api";
import { ContextField, EmphasisField } from "./AgentNotes";
import { THOROUGH_COST } from "./Coverage";
import { Button, Dialog, DialogBody, DialogFooter, Field, Segmented } from "./ui";

/**
 * Edits what the user tells the agent about a repository. Saving starts nothing, because writing the
 * pages again costs usage; the second button saves and regenerates.
 */
export function RepoNotesDialog({ open, onOpenChange, kb }: { open: boolean; onOpenChange: (open: boolean) => void; kb: KbDetail }) {
  const queryClient = useQueryClient();
  const [context, setContext] = useState("");
  const [focus, setFocus] = useState("");
  const [depth, setDepth] = useState<KbDepth>("overview");

  useEffect(() => {
    if (!open) return;
    setContext(kb.context ?? "");
    setFocus(kb.focus ?? "");
    setDepth(kb.depth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = useMutation({
    // Two steps with two outcomes: what is saved stays saved when the regeneration is refused.
    mutationFn: async (regenerate: boolean) => {
      await api.updateKb(kb.id, { context: context.trim(), focus: focus.trim(), depth });
      if (!regenerate) return { regenerate, refused: null };
      try {
        await api.refreshKb(kb.id, "regenerate");
        return { regenerate, refused: null };
      } catch (e) {
        return { regenerate, refused: (e as Error).message };
      }
    },
    onSuccess: ({ regenerate, refused }) => {
      void queryClient.invalidateQueries({ queryKey: ["kbs"] });
      void queryClient.invalidateQueries({ queryKey: ["kb", kb.id] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
      if (refused) toast.error("Saved, but the regeneration did not start", { description: refused });
      else if (!regenerate) toast.success("Saved", { description: "The agent reads it the next time it writes this knowledge base." });
      onOpenChange(false);
    },
    onError: (e) => toast.error("Could not save", { description: (e as Error).message }),
  });

  const changed = context.trim() !== (kb.context ?? "") || focus.trim() !== (kb.focus ?? "") || depth !== kb.depth;
  const busy = !!kb.activeJobId;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit “${kb.title}”`}
      description="What the agent is told when it writes this knowledge base. A regeneration applies it to every page; an update from new commits applies it only to the pages it revises."
    >
      <DialogBody className="grid gap-4 pb-4">
        <ContextField kind="repo" value={context} onChange={setContext} />
        <EmphasisField kind="repo" value={focus} onChange={setFocus} />
        <Field
          label="Depth of a regeneration"
          hint={
            depth === "thorough"
              ? `A regeneration writes a page for every large part of a large repository, each after its code was read. ${THOROUGH_COST} A small repository is written the same either way.`
              : "A regeneration writes a handful of pages from a survey of the code. Saving this changes no page; to deepen the pages a large repository has, use Update, then Deepen."
          }
        >
          <Segmented
            id="edit-depth"
            value={depth}
            onChange={setDepth}
            options={[
              { value: "overview", label: "Overview" },
              { value: "thorough", label: "Thorough" },
            ]}
          />
        </Field>
        {kb.usedBy.length > 0 && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {kb.usedBy.map((u) => u.title).join(", ")} {kb.usedBy.length === 1 ? "is" : "are"} composed from this knowledge base and read what you say
            it is. Saving alone does not mark {kb.usedBy.length === 1 ? "it" : "them"} as out of date: recompose after a change that matters there.
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="outline" disabled={!changed || save.isPending} onClick={() => save.mutate(false)}>
          Save
        </Button>
        <Button variant="primary" disabled={busy} loading={save.isPending} onClick={() => save.mutate(true)}>
          <RotateCcw /> Save and regenerate
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
