import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, CheckCircle2, CircleAlert, FolderOpen, KeyRound, Plug, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { AppSettings, Connection } from "@shared/types";
import { Github, Gitlab } from "@/components/icons";
import { Badge, Button, Dialog, DialogBody, DialogFooter, Field, Input, Segmented, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useConnections, useModels, useSettings, useSystem } from "@/lib/queries";
import { effortLabel, timeAgo } from "@/lib/utils";

/** Select value that reveals a free-text field; never stored as a model. */
const CUSTOM_MODEL = "__custom__";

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

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: system } = useSystem();
  const { data: settings } = useSettings();
  const { data: connections = [] } = useConnections();
  const [addOpen, setAddOpen] = useState(false);
  const models = useModels();
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState("");

  const check = useMutation({ mutationFn: api.agentCheck });
  const save = useMutation({
    mutationFn: (patch: Partial<AppSettings>) => api.saveSettings(patch),
    onSuccess: (next, patch) => {
      queryClient.setQueryData(["settings"], next);
      if (patch.backend) {
        // Another backend means another provider, another model list and other chat models.
        check.reset();
        setCustomOpen(false);
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "settings" });
      }
    },
    onError: (e) => toast.error("Could not save", { description: (e as Error).message }),
  });
  const refreshModels = useMutation({
    mutationFn: () => api.models(true),
    // Under the backend the list says it is of: the backend shown here may have changed while it loaded.
    onSuccess: (list) => queryClient.setQueryData(["models", list.backend], list),
    onError: (e) => toast.error("Could not refresh the models", { description: (e as Error).message }),
  });
  const backend = system?.backends.find((b) => b.id === (settings?.backend ?? system.backend));
  const backendLabel = backend?.label ?? "the agent";

  // The stored model is one of the listed ones, or a custom id typed by hand (a provider-specific
  // id, for example). Until the list has loaded, a stored value is shown as it is.
  const stored = settings?.model ?? "";
  const known = models.find(stored);
  const ungrouped = models.models.filter((m) => !m.group);
  const groups = [...new Set(models.models.flatMap((m) => (m.group ? [m.group] : [])))];
  const unlisted = !!stored && !known;
  const isCustom = customOpen || (unlisted && models.isSuccess);
  const selected = isCustom ? CUSTOM_MODEL : unlisted ? stored : (known?.value ?? "");
  useEffect(() => {
    if (!customOpen) setCustomDraft(stored);
  }, [stored, customOpen]);
  // The default effort is one of the levels of the model above; a level that model does not take is
  // not applied to a run, so it is not shown as the choice, and it is cleared when the model changes.
  const levels = models.effortsOf(null);
  const storedEffort = settings?.effort ?? "";
  const effort = levels.includes(storedEffort) ? storedEffort : "";
  const saveModel = (model: string) => {
    const next = model ? (models.find(model)?.efforts ?? []) : models.defaultEfforts;
    save.mutate(!storedEffort || next.includes(storedEffort) ? { model } : { model, effort: "" });
  };
  const saveCustom = () => {
    if (save.isPending) return;
    const next = customDraft.trim();
    if (next) {
      if (next !== stored) saveModel(next);
      return;
    }
    // Left empty: keep a listed model as it was; a custom id that was cleared falls back to the default.
    if (unlisted) saveModel("");
    setCustomOpen(false);
  };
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
                aria-label="Agent backend"
                className="max-w-64"
                value={settings?.backend ?? ""}
                disabled={!settings || !system || save.isPending}
                onChange={(e) => save.mutate({ backend: e.target.value as AppSettings["backend"] })}
              >
                {system?.backends.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                    {b.version ? "" : " (not installed)"}
                  </option>
                ))}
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
                <motion.div key={String(check.data.ok)} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex min-w-0 items-center gap-2 text-sm">
                  {check.data.ok ? (
                    <>
                      <CheckCircle2 className="size-4 shrink-0 text-success" />
                      <span>
                        Agent is ready: <b>{check.data.model}</b>, {backendLabel} {check.data.version}
                      </span>
                    </>
                  ) : (
                    <>
                      <CircleAlert className="size-4 shrink-0 text-destructive" />
                      <span className="text-destructive">{check.data.error}</span>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {check.data && !check.data.ok && check.data.hint && (
            <p className="mt-3 rounded-xl bg-muted/60 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
              {/* The hint comes from the backend as plain text with `code` spans. */}
              {check.data.hint.split("`").map((piece, i) =>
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

          <div className="mt-6 grid gap-4 border-t pt-5 sm:grid-cols-2">
            <Field
              label="Model"
              hint={`Writes the knowledge bases and answers in Ask, unless a chat picks its own model. ${
                models.isSuccess && models.models.length === 0
                  ? models.customAllowed
                    ? `${backendLabel} returned no list of models: choose Custom model id and type the one your provider offers.`
                    : `${backendLabel} returned no list of models.`
                  : `The list comes from ${backendLabel} on this machine.`
              }`}
            >
              {/* min-w-0 twice: a select is as wide as its longest option unless it is told it may shrink. */}
              <div className="flex min-w-0 gap-2">
              {/* Not while a save is under way: after a change of backend the list is still the old backend's. */}
              <Select
                className="min-w-0 flex-1"
                aria-label="Model"
                value={selected}
                disabled={!settings || save.isPending}
                onChange={(e) => {
                  if (e.target.value === CUSTOM_MODEL) {
                    setCustomDraft(known ? "" : stored);
                    setCustomOpen(true);
                  } else {
                    setCustomOpen(false);
                    saveModel(e.target.value);
                  }
                }}
              >
                <option value="">
                  {models.defaultModel ? `Default (${models.defaultModel})` : models.selectionRequired ? "Choose a model…" : "Default"}
                </option>
                {unlisted && !isCustom && <option value={stored}>{stored}</option>}
                {ungrouped.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
                {groups.map((group) => (
                  <optgroup key={group} label={group}>
                    {models.models
                      .filter((m) => m.group === group)
                      .map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
                {models.customAllowed && <option value={CUSTOM_MODEL}>Custom model id…</option>}
              </Select>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Refresh the list of models"
                  title="Ask the backend for its models again"
                  disabled={!models.isSuccess || refreshModels.isPending}
                  onClick={() => refreshModels.mutate()}
                >
                  <RefreshCw className={refreshModels.isPending ? "animate-spin" : undefined} />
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
                  {backendLabel} has no default model. Nothing can be generated or answered until one is chosen here.
                </p>
              )}
              {isCustom && (
                <Input
                  autoFocus={customOpen}
                  placeholder="Model id or alias"
                  aria-label="Custom model id"
                  readOnly={save.isPending}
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
                  ? "How much the model thinks before it answers. Higher levels are slower and use more tokens. Applies to knowledge bases and to Ask, unless a chat picks its own level."
                  : unlisted
                    ? `${backendLabel} lists no effort levels for a model that is not in its list, so it runs at its own default.`
                    : stored || models.defaultModel
                      ? "This model has no effort levels to choose from."
                      : `Choose a model to see its effort levels: the default model of ${backendLabel} is not known here.`
              }
            >
              <Select aria-label="Effort" value={effort} disabled={!settings || levels.length === 0 || save.isPending} onChange={(e) => save.mutate({ effort: e.target.value })}>
                <option value="">Default (the model decides)</option>
                {levels.map((level) => (
                  <option key={level} value={level}>
                    {effortLabel(level)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Parallel jobs" hint="How many repositories are processed at once.">
              <Select value={settings?.maxConcurrentJobs ?? 2} onChange={(e) => save.mutate({ maxConcurrentJobs: Number(e.target.value) })}>
                {[1, 2, 3, 4, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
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
