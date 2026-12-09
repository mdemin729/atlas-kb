import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, CheckCircle2, CircleAlert, FolderOpen, KeyRound, Plug, Plus, RefreshCw, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { AgentCheck, AgentPurpose, AppSettings, AskModelChoice, Connection } from "@shared/types";
import { AccessSettings } from "@/components/AccessSettings";
import { Github, Gitlab } from "@/components/icons";
import { Badge, Button, Checkbox, Dialog, DialogBody, DialogFooter, Field, Input, Label, Segmented } from "@/components/ui";
import { useMe } from "@/lib/access";
import { api } from "@/lib/api";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConnections, useModels, useSettings, useSystem } from "@/lib/queries";
import { effortLabel, timeAgo } from "@/lib/utils";

/** Select value that reveals a free-text field; never stored as a model. */
const CUSTOM_MODEL = "__custom__";
/**
 * Select value of "no model stored". The select takes an empty value for "nothing chosen yet" and
 * greys the field out, while the backend's default is a choice like any other.
 */
const DEFAULT_MODEL = "__default__";
/** The same for the effort: "the model decides" is a choice too. */
const DEFAULT_EFFORT = "__default__";

/** A backend as the select names it. */
const backendOption = (b: { label: string; version?: string | null } | undefined) => b && `${b.label}${b.version ? "" : " (not installed)"}`;

function Section({ icon, title, description, children, action }: { icon: ReactNode; title: string; description: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border bg-card shadow-soft">
      <div className="flex items-start gap-3 border-b px-6 py-4">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary [&_svg]:size-4">{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[17px] font-semibold">{title}</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      <div className="px-6 py-5">{children}</div>
    </motion.section>
  );
}

const TOKEN_HELP = {
  github: {
    host: "github.com",
    link: "https://github.com/settings/personal-access-tokens/new",
    text: (
      <>
        Create a <b>fine-grained personal access token</b> with repository permissions <b>Contents: Read-only</b> and{" "}
        <b>Metadata: Read-only</b>. Choose which repositories it covers; organisation repositories may need an owner's approval.
      </>
    ),
  },
  gitlab: {
    host: "gitlab.com",
    link: "https://gitlab.com/-/user_settings/personal_access_tokens",
    text: (
      <>
        Create a <b>personal access token</b> with the scopes <b>read_api</b> (to list projects) and <b>read_repository</b>{" "}
        (to clone). For a self-managed instance, enter its host below.
      </>
    ),
  },
};

function AddConnectionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<"github" | "gitlab">("github");
  const [host, setHost] = useState("");
  const [token, setToken] = useState("");
  const help = TOKEN_HELP[provider];

  useEffect(() => {
    if (open) {
      setHost("");
      setToken("");
    }
  }, [open]);

  const add = useMutation({
    mutationFn: () => api.addConnection({ provider, host: host.trim() || undefined, token: token.trim() }),
    onSuccess: (conn) => {
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
      toast.success(`Connected as ${conn.username}`);
      onOpenChange(false);
    },
    onError: (e) => toast.error("Could not connect", { description: (e as Error).message }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add a connection" description="A read-only access token lets Atlas list your repositories and clone private ones.">
      <DialogBody className="grid gap-4 pb-4">
        <Segmented
          id="provider"
          value={provider}
          onChange={setProvider}
          options={[
            { value: "github", label: (<><Github className="size-3.5" /> GitHub</>) },
            { value: "gitlab", label: (<><Gitlab className="size-3.5" /> GitLab</>) },
          ]}
        />
        <div className="rounded-xl border bg-muted/50 px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
          {help.text}{" "}
          <a href={help.link} target="_blank" rel="noreferrer" className="wiki-link">
            Open the token page
          </a>
        </div>
        <Field label="Host" hint="Leave empty for the public service. Use your own host for GitHub Enterprise Server or self-managed GitLab.">
          <Input placeholder={help.host} value={host} onChange={(e) => setHost(e.target.value)} spellCheck={false} />
        </Field>
        <Field label="Access token" hint="Verified against the API, then stored encrypted (AES-256-GCM) on this machine. It is never sent back to the browser.">
          <Input type="password" autoComplete="off" placeholder={provider === "github" ? "github_pat_…" : "glpat-…"} value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" disabled={token.trim().length < 8} loading={add.isPending} onClick={() => add.mutate()}>
          Verify and save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

function ConnectionRow({ connection }: { connection: Connection }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.removeConnection(connection.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["connections"] }),
  });
  const Icon = connection.provider === "github" ? Github : Gitlab;
  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 py-3">
      <span className="grid size-9 place-items-center rounded-xl border bg-background">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          {connection.username} <span className="font-normal text-muted-foreground">@ {connection.host}</span>
        </div>
        <div className="text-xs text-muted-foreground">
          token ••••{connection.tokenHint} · added {timeAgo(connection.createdAt)}
        </div>
      </div>
      <Button variant="ghost" size="icon" className="size-8" onClick={() => remove.mutate()} loading={remove.isPending} aria-label="Remove connection">
        {!remove.isPending && <Trash2 />}
      </Button>
    </motion.li>
  );
}

/**
 * What a run is for, as Settings show it. Each purpose has a model and an effort of its own, under
 * its own keys, and neither stands in for the other.
 */
const PURPOSES = {
  kb: {
    title: "Knowledge bases",
    description: "The agent that writes the wikis: generation, updates and compositions.",
    model: "model",
    effort: "effort",
  },
  ask: {
    title: "Ask",
    description: "The agent that answers questions. A chat can pick its own model, as far as its owner may.",
    model: "askModel",
    effort: "askEffort",
  },
} as const satisfies Record<AgentPurpose, { title: string; description: string; model: keyof AppSettings; effort: keyof AppSettings }>;

/** The model and the effort of one purpose, as two fields of a grid. */
function ModelEffortFields({
  purpose,
  backendLabel,
  saving,
  onSave,
  refreshing,
  onRefresh,
}: {
  purpose: AgentPurpose;
  backendLabel: string;
  saving: boolean;
  onSave: (patch: Partial<AppSettings>) => void;
  /** The list of models is one for both purposes, and so is asking for it again. */
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { data: settings } = useSettings();
  const models = useModels();
  const keys = PURPOSES[purpose];
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  // Another backend has another list of models: an id being typed was meant for the one before.
  useEffect(() => setCustomOpen(false), [settings?.backend]);

  // The stored model is one of the listed ones, or a custom id typed by hand (a provider-specific
  // id, for example). Until the list has loaded, a stored value is shown as it is.
  const stored = settings?.[keys.model] ?? "";
  const known = models.find(stored);
  const ungrouped = models.models.filter((m) => !m.group);
  const groups = [...new Set(models.models.flatMap((m) => (m.group ? [m.group] : [])))];
  const unlisted = !!stored && !known;
  const isCustom = customOpen || (unlisted && models.isSuccess);
  const selected = isCustom ? CUSTOM_MODEL : unlisted ? stored : (known?.value ?? "");
  useEffect(() => {
    if (!customOpen) setCustomDraft(stored);
  }, [stored, customOpen]);
  // The effort is one of the levels of the model above; a level that model does not take is not
  // applied to a run, so it is not shown as the choice, and it is cleared when the model changes.
  const levels = models.effortsOf(stored);
  const storedEffort = settings?.[keys.effort] ?? "";
  const effort = levels.includes(storedEffort) ? storedEffort : "";
  const saveModel = (model: string) => {
    const keepsEffort = !storedEffort || models.effortsOf(model).includes(storedEffort);
    onSave(keepsEffort ? { [keys.model]: model } : { [keys.model]: model, [keys.effort]: "" });
  };
  const saveCustom = () => {
    if (saving) return;
    const next = customDraft.trim();
    if (next) {
      if (next !== stored) saveModel(next);
      return;
    }
    // Left empty: keep a listed model as it was; a custom id that was cleared falls back to the default.
    if (unlisted) saveModel("");
    setCustomOpen(false);
  };
  const ask = purpose === "ask";
  const defaultLabel = models.defaultModel ? `Default (${models.defaultModel})` : models.selectionRequired ? "Choose a model…" : "Default";
  // What the closed field shows: the list knows a model by a label, anything else is shown as it is stored.
  const labelOf = (value: string) => (value === DEFAULT_MODEL ? defaultLabel : value === CUSTOM_MODEL ? "Custom model id…" : (models.find(value)?.label ?? value));

  return (
    <>
      <Field
        label="Model"
        hint={`${ask ? "Answers in Ask, unless a chat picks its own model." : "Writes the knowledge bases."}${
          models.isSuccess && models.models.length === 0
            ? models.customAllowed
              ? ` ${backendLabel} returned no list of models: choose Custom model id and type the one your provider offers.`
              : ` ${backendLabel} returned no list of models.`
            : // Said once, with the first of the two fields that show the same list.
              ask
              ? ""
              : ` The list comes from ${backendLabel} on this machine.`
        }`}
      >
        {/* min-w-0 twice: the field is as wide as its longest label unless it is told it may shrink. */}
        <div className="flex min-w-0 gap-2">
          {/* Not while a save is under way: after a change of backend the list is still the old backend's. */}
          <Select
            value={selected || DEFAULT_MODEL}
            onValueChange={(value) => {
              if (value === CUSTOM_MODEL) {
                setCustomDraft(known ? "" : stored);
                setCustomOpen(true);
              } else {
                setCustomOpen(false);
                saveModel(!value || value === DEFAULT_MODEL ? "" : value);
              }
            }}
            disabled={!settings || saving}
          >
            <SelectTrigger aria-label={`${keys.title}: model`} className="min-w-0 flex-1">
              <SelectValue className="block min-w-0 truncate">{(value: string) => labelOf(value)}</SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} align="start" className="max-h-[min(var(--available-height),24rem)]">
              <SelectGroup>
                <SelectItem value={DEFAULT_MODEL}>{defaultLabel}</SelectItem>
                {unlisted && !isCustom && <SelectItem value={stored}>{stored}</SelectItem>}
                {ungrouped.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectGroup>
              {groups.map((group) => (
                <SelectGroup key={group}>
                  <SelectLabel>{group}</SelectLabel>
                  {models.models
                    .filter((m) => m.group === group)
                    .map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
              {models.customAllowed && (
                <>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectItem value={CUSTOM_MODEL}>Custom model id…</SelectItem>
                  </SelectGroup>
                </>
              )}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh the list of models"
            title="Ask the backend for its models again"
            disabled={!models.isSuccess || refreshing}
            onClick={onRefresh}
          >
            <RefreshCw className={refreshing ? "animate-spin" : undefined} />
          </Button>
        </div>
        {models.listError && (
          <p className="flex gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
            {models.listError}
          </p>
        )}
        {models.selectionRequired && !stored && !isCustom && (
          <p className="flex gap-1.5 text-xs leading-relaxed text-destructive">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
            {backendLabel} has no default model.{" "}
            {ask
              ? "A question can be answered only in a chat that picks its own model, until one is chosen here."
              : "No knowledge base can be written until one is chosen here."}
          </p>
        )}
        {isCustom && (
          <Input
            autoFocus={customOpen}
            placeholder="Model id or alias"
            aria-label={`${keys.title}: custom model id`}
            readOnly={saving}
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onBlur={saveCustom}
            onKeyDown={(e) => e.key === "Enter" && saveCustom()}
            spellCheck={false}
            className="font-mono text-[13px]"
          />
        )}
      </Field>
      <Field
        label="Effort"
        hint={
          levels.length > 0
            ? `How much the model thinks before it ${ask ? "answers" : "writes"}. Higher levels are slower and use more tokens.${ask ? " A chat can pick its own level." : ""}`
            : unlisted
              ? `${backendLabel} lists no effort levels for a model that is not in its list, so it runs at its own default.`
              : stored || models.defaultModel
                ? "This model has no effort levels to choose from."
                : `Choose a model to see its effort levels: the default model of ${backendLabel} is not known here.`
        }
      >
        <Select
          value={effort || DEFAULT_EFFORT}
          disabled={!settings || levels.length === 0 || saving}
          onValueChange={(value) => onSave({ [keys.effort]: !value || value === DEFAULT_EFFORT ? "" : value })}
        >
          <SelectTrigger aria-label={`${keys.title}: effort`} className="w-full">
            <SelectValue>{(value: string) => (value === DEFAULT_EFFORT ? "Default (the model decides)" : effortLabel(value))}</SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="start">
            <SelectGroup>
              <SelectItem value={DEFAULT_EFFORT}>Default (the model decides)</SelectItem>
              {levels.map((level) => (
                <SelectItem key={level} value={level}>
                  {effortLabel(level)}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
    </>
  );
}

const CHOOSERS: { value: AskModelChoice; label: string; text: string }[] = [
  { value: "editors", label: "Editors", text: "Editors pick one of these models in a chat. Members and guests are answered by the model for Ask." },
  { value: "members", label: "Signed in", text: "Whoever is signed in picks one of these models in a chat. Guests are answered by the model for Ask." },
  { value: "everyone", label: "Everyone", text: "A visitor without an account who may ask picks one of these models too." },
];

/**
 * Which models a chat may pick in place of the one for Ask, and who may pick. It is the limit on
 * what an answer can cost for everyone but an administrator, who picks any model and any effort.
 */
function AskModelChoiceFields({ saving, onSave }: { saving: boolean; onSave: (patch: Partial<AppSettings>) => void }) {
  const { data: settings } = useSettings();
  const models = useModels();
  const [draft, setDraft] = useState("");
  const allowed = settings?.askModels ?? [];
  const chosen = settings?.askModelChoice ?? "editors";
  // What the backend lists, and before it what is allowed without being listed: an id typed by hand.
  const rows = [
    ...allowed.filter((value) => !models.models.some((m) => m.value === value)).map((value) => ({ value, label: value, group: "Typed by hand" })),
    ...models.models.map((m) => ({ value: m.value, label: m.label, group: m.group })),
  ];
  const toggle = (value: string, on: boolean) => onSave({ askModels: on ? [...allowed, value] : allowed.filter((v) => v !== value) });
  const add = () => {
    const value = draft.trim();
    if (!value || saving) return;
    if (!allowed.includes(value)) toggle(value, true);
    setDraft("");
  };
  return (
    <div className="mt-5 grid gap-4">
      <Field
        label="Models a chat may pick"
        hint={
          allowed.length === 0
            ? "None: every answer is written by the model for Ask, except in a chat of an administrator, who picks any model and effort."
            : "A chat can be answered by one of these in place of the model for Ask. An administrator picks any model and effort; everyone else gets the effort for Ask."
        }
      >
        {rows.length > 0 && (
          <div className="grid max-h-52 gap-0.5 overflow-y-auto rounded-xl border bg-background p-1.5">
            {rows.map((row) => (
              <label key={row.value} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-accent">
                <Checkbox checked={allowed.includes(row.value)} disabled={!settings || saving} onCheckedChange={(on) => toggle(row.value, on)} aria-label={row.label} />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                {row.group && <span className="shrink-0 text-xs text-muted-foreground">{row.group}</span>}
              </label>
            ))}
          </div>
        )}
        {models.customAllowed && (
          <Input
            placeholder="Add a model id or alias"
            aria-label="Add a model a chat may pick"
            value={draft}
            readOnly={saving}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            onBlur={add}
            spellCheck={false}
            className="font-mono text-[13px]"
          />
        )}
      </Field>
      <div>
        <Label>Who may pick</Label>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <Segmented id="ask-model-choice" value={chosen} onChange={(next) => next !== chosen && onSave({ askModelChoice: next })} options={CHOOSERS.map(({ value, label }) => ({ value, label }))} />
          <span className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">{CHOOSERS.find((option) => option.value === chosen)?.text}</span>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: system } = useSystem();
  const { data: settings } = useSettings();
  const { data: me } = useMe();
  const { data: connections = [] } = useConnections();
  const models = useModels();
  const [addOpen, setAddOpen] = useState(false);
  const refreshModels = useMutation({
    mutationFn: () => api.models(true),
    // Under the backend the list says it is of: the backend shown here may have changed while it loaded.
    onSuccess: (list) => queryClient.setQueryData(["models", list.backend], list),
    onError: (e) => toast.error("Could not refresh the models", { description: (e as Error).message }),
  });

  // The knowledge bases and Ask each have a model and an effort, so each is checked; when the two
  // are the same choice, one round trip says it for both. One after the other: a harness is not
  // asked to start two sessions at once for a check.
  const check = useMutation({
    mutationFn: async () => {
      // A stored level the model does not take is not applied to a run, so it makes no difference
      // here either. Without the list of models nothing says which levels apply: compare as stored.
      const applied = (model = "", effort = "") => (!models.isSuccess || models.effortsOf(model).includes(effort) ? effort : "");
      const same =
        settings?.model === settings?.askModel &&
        applied(settings?.model, settings?.effort) === applied(settings?.askModel, settings?.askEffort);
      const results: { purpose: AgentPurpose; label: string | null; result: AgentCheck }[] = [];
      for (const purpose of same ? (["kb"] as const) : (["kb", "ask"] as const)) {
        results.push({ purpose, label: same ? null : PURPOSES[purpose].title, result: await api.agentCheck(purpose) });
      }
      return results;
    },
    onError: (e) => toast.error("Could not run the agent check", { description: (e as Error).message }),
  });
  const save = useMutation({
    mutationFn: (patch: Partial<AppSettings>) => api.saveSettings(patch),
    onSuccess: (next, patch) => {
      queryClient.setQueryData(["settings"], next);
      // A check says something about the models it ran on, not about the ones chosen after it.
      if (patch.backend || "model" in patch || "effort" in patch || "askModel" in patch || "askEffort" in patch) check.reset();
      if (patch.backend) {
        // Another backend means another provider, another model list and other chat models.
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "settings" });
      }
    },
    onError: (e) => toast.error("Could not save", { description: (e as Error).message }),
  });
  const backend = system?.backends.find((b) => b.id === (settings?.backend ?? system.backend));
  const backendLabel = backend?.label ?? "the agent";
  const failedCheck = check.data?.find(({ result }) => !result.ok && result.hint)?.result;
  const importGh = useMutation({
    mutationFn: api.importGhConnection,
    onSuccess: (conn) => {
      void queryClient.invalidateQueries({ queryKey: ["connections"] });
      toast.success(`Connected as ${conn.username} using the GitHub CLI login`);
    },
    onError: (e) => toast.error("Could not import", { description: (e as Error).message }),
  });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-3xl gap-5 px-8 py-10">
        <div>
          <h1 className="font-display text-[28px] font-semibold">Settings</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">How Atlas reaches your repositories and which agent does the writing.</p>
        </div>

        <Section
          icon={<Plug />}
          title="Connections"
          description="Access tokens for GitHub and GitLab. Public repositories need none; private ones use the connection for their host."
          action={
            <div className="flex shrink-0 gap-2">
              {system?.ghCliAvailable && (
                <Button variant="outline" size="sm" onClick={() => importGh.mutate()} loading={importGh.isPending}>
                  <Github /> Use GitHub CLI login
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                <Plus /> Add
              </Button>
            </div>
          }
        >
          {connections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No connections yet.</p>
          ) : (
            <ul className="-my-3 divide-y">
              <AnimatePresence initial={false}>
                {connections.map((c) => (
                  <ConnectionRow key={c.id} connection={c} />
                ))}
              </AnimatePresence>
            </ul>
          )}
          <div className="mt-5 flex gap-2.5 rounded-xl bg-muted/60 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            <span>
              Tokens are read-only by design, encrypted at rest and passed to <code className="font-mono">git</code> through
              environment variables for a single host, so they never end up in a clone's config, a URL or a process list.
            </span>
          </div>
        </Section>

        <Section
          icon={<Bot />}
          title="Agent"
          description="Knowledge bases are written by a coding agent running on this machine. The backend is the program that drives it; each one uses whichever model providers it is configured for here."
        >
          <dl className="grid grid-cols-[9rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted-foreground">Backend</dt>
            <dd>
              <Select
                value={settings?.backend ?? null}
                disabled={!settings || !system || save.isPending}
                onValueChange={(value) => value && save.mutate({ backend: value })}
              >
                <SelectTrigger aria-label="Agent backend" className="max-w-64">
                  <SelectValue>{(value: AppSettings["backend"] | null) => backendOption(system?.backends.find((b) => b.id === value)) ?? value ?? "…"}</SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  <SelectGroup>
                    {system?.backends.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {backendOption(b)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </dd>
            <dt className="text-muted-foreground">Version</dt>
            <dd>{system ? (backend?.version ?? <span className="text-destructive">not found: install it or choose another backend</span>) : "…"}</dd>
            <dt className="text-muted-foreground">Model provider</dt>
            <dd className="font-medium">{system?.provider ?? "…"}</dd>
            <dt className="text-muted-foreground">git</dt>
            <dd>{system ? (system.gitVersion ?? <span className="text-destructive">not found: install git to clone repositories</span>) : "…"}</dd>
          </dl>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => check.mutate()} loading={check.isPending}>
              <KeyRound /> Run agent check
            </Button>
            <AnimatePresence mode="wait">
              {check.data && !check.isPending && (
                <motion.div
                  key={check.data.map(({ purpose, result }) => `${purpose}:${result.ok}`).join()}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="grid min-w-0 gap-1 text-sm"
                >
                  {check.data.map(({ purpose, label, result }) => (
                    <div key={purpose} className="flex min-w-0 items-center gap-2">
                      {result.ok ? (
                        <>
                          <CheckCircle2 className="size-4 shrink-0 text-success" />
                          <span>
                            {label ? `${label}: ready, ` : "Agent is ready: "}
                            <b>{result.model}</b>, {backendLabel} {result.version}
                          </span>
                        </>
                      ) : (
                        <>
                          <CircleAlert className="size-4 shrink-0 text-destructive" />
                          <span className="text-destructive">
                            {label ? `${label}: ` : ""}
                            {result.error}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {failedCheck?.hint && (
            <p className="mt-3 rounded-xl bg-muted/60 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
              {/* The hint comes from the backend as plain text with `code` spans. */}
              {failedCheck.hint.split("`").map((piece, i) =>
                i % 2 ? (
                  <code key={i} className="font-mono">
                    {piece}
                  </code>
                ) : (
                  piece
                ),
              )}
            </p>
          )}

          <div className="mt-6 grid gap-6 border-t pt-5">
            {(["kb", "ask"] as const).map((purpose) => (
              <div key={purpose}>
                <h3 className="text-sm font-semibold">{PURPOSES[purpose].title}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{PURPOSES[purpose].description}</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <ModelEffortFields purpose={purpose} backendLabel={backendLabel} saving={save.isPending} onSave={save.mutate} refreshing={refreshModels.isPending} onRefresh={() => refreshModels.mutate()} />
                  {purpose === "kb" && (
                    <Field label="Parallel jobs" hint="How many repositories are processed at once.">
                      <Select value={settings?.maxConcurrentJobs ?? 2} onValueChange={(value) => value != null && save.mutate({ maxConcurrentJobs: value })}>
                        <SelectTrigger aria-label="Parallel jobs" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false} align="start">
                          <SelectGroup>
                            {[1, 2, 3, 4, 6, 8].map((n) => (
                              <SelectItem key={n} value={n}>
                                {n}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </div>
                {/* Without accounts there is one user, who picks any model: there is nobody to limit. */}
                {purpose === "ask" && me?.accounts && <AskModelChoiceFields saving={save.isPending} onSave={save.mutate} />}
              </div>
            ))}
          </div>
        </Section>

        <Section icon={<UsersRound />} title="Access" description="Who may use this installation, and what each of them may do.">
          <AccessSettings />
        </Section>

        <Section icon={<FolderOpen />} title="Storage" description="Everything Atlas produces lives in one folder: knowledge bases as Markdown files, local clones, and a small SQLite database for jobs and chats.">
          <code className="block overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-[13px]">{system?.dataDir ?? "…"}</code>
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
            The <code className="font-mono">kbs/</code> subfolder is the product: point any agent at it (start from{" "}
            <code className="font-mono">CATALOG.md</code>) or commit it to a repository. <Badge>kbs/&lt;id&gt;/index.md</Badge> is the entry
            page of each knowledge base.
          </p>
        </Section>
      </div>
      <AddConnectionDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
