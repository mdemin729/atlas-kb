import type { KbKind } from "@shared/types";
import { Field, Textarea } from "./ui";

// What the user tells the agent about a knowledge base, in the two dialogs that create one and the
// two that edit one. The limits are the ones the API has.

export const CONTEXT_MAX = 600;
export const FOCUS_MAX = 1000;

/** The hint of a field, with how much of its limit is used once that is worth knowing: a longer text is cut. */
function Hint({ text, note, length, max }: { text: string; note?: string; length: number; max: number }) {
  return (
    <>
      {text}
      {note && <span className="mt-1 block text-warning">{note}</span>}
      {length >= max * 0.8 && (
        <span className={length >= max ? "mt-1 block font-medium text-destructive" : "mt-1 block"}>
          {length} of {max} characters{length >= max ? ": the limit is reached, and a longer text is cut." : "."}
        </span>
      )}
    </>
  );
}

/** What the repository or system is, where its sources may not say it. */
export function ContextField({ kind, value, onChange, note }: { kind: KbKind; value: string; onChange: (value: string) => void; note?: string }) {
  return (
    <Field
      label={kind === "system" ? "What is this system? (optional)" : "What is this repository? (optional)"}
      hint={
        <Hint
          text={
            kind === "system"
              ? "One or two sentences of context the repositories themselves may not state."
              : "One or two sentences the code may not state: who uses it, what it belongs to, what its names stand for."
          }
          note={note}
          length={value.length}
          max={CONTEXT_MAX}
        />
      }
    >
      <Textarea rows={2} maxLength={CONTEXT_MAX} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** What the agent should look at more closely. */
export function EmphasisField({ kind, value, onChange }: { kind: KbKind; value: string; onChange: (value: string) => void }) {
  return (
    <Field
      label="Emphasis (optional)"
      hint={
        <Hint
          text={
            kind === "system"
              ? "Anything the agent should pay special attention to, e.g. “data flows between billing and ledger”."
              : "Anything the agent should pay special attention to, e.g. “the permission model and every role”, or a page it should add."
          }
          length={value.length}
          max={FOCUS_MAX}
        />
      }
    >
      <Textarea rows={2} maxLength={FOCUS_MAX} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
