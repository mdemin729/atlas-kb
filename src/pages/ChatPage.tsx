import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Check, ChevronDown, ChevronRight, CircleAlert, Code, Copy, Cpu, FileSearch, FileText, Gauge, Library, MessagesSquare, Plus, Sparkles, Square, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import type { ChatDetail, ChatMessage, ChatStep, Kb } from "@shared/types";
import { KbPicker } from "@/components/KbPicker";
import { Markdown, type SourceRepo } from "@/components/Markdown";
import { Button, EmptyState, PanelToggle, Popover, PopoverContent, PopoverTrigger, Spinner, Tooltip } from "@/components/ui";
import { usePersistentFlag } from "@/lib/hooks";
import { api, streamChat } from "@/lib/api";
import { useCan } from "@/lib/access";
import { useAskModels, useChats, useKbs, useModels, useSettings } from "@/lib/queries";
import { cn, effortLabel, formatCost, formatDuration, formatTokens, timeAgo } from "@/lib/utils";

function stepLabel(step: ChatStep): string {
  if (step.tool === "Read") return `Read ${step.detail}`;
  if (step.tool === "Grep") return `Searched for “${step.detail}”`;
  if (step.tool === "Glob") return `Listed ${step.detail}`;
  return `${step.tool} ${step.detail}`;
}

/** What the agent looked at to produce an answer: collapsed to one line, expandable. */
function Steps({ steps, live }: { steps: ChatStep[]; live?: boolean }) {
  const [open, setOpen] = useState(false);
  if (steps.length === 0) {
    return live ? (
      <div className="mb-2 flex items-center gap-2 text-[13px]">
        <Spinner className="size-3.5" /> <span className="shimmer-text">Opening the knowledge base catalog…</span>
      </div>
    ) : null;
  }
  // A read in the code of a repository is a source file; any other read is a page of the library.
  const pages = steps.filter((s) => s.tool === "Read" && !s.code).length;
  const files = steps.filter((s) => s.tool === "Read" && s.code).length;
  const searches = steps.length - pages - files;
  const summary = [
    pages && `${pages} ${pages === 1 ? "page" : "pages"} read`,
    files && `${files} source ${files === 1 ? "file" : "files"} read`,
    searches && `${searches} ${searches === 1 ? "search" : "searches"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="mb-2.5">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-md py-0.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        {live ? <Spinner className="size-3.5" /> : <Library className="size-3.5" />}
        <span className={cn(live && "shimmer-text")}>{live ? stepLabel(steps[steps.length - 1]) : summary}</span>
        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {steps.map((step, i) => (
              <li key={i} className="flex items-center gap-2 py-0.5 pl-1 font-mono text-[12px] text-muted-foreground">
                {step.tool !== "Read" ? <FileSearch className="size-3 shrink-0" /> : step.code ? <Code className="size-3 shrink-0" /> : <FileText className="size-3 shrink-0" />}
                <span className="truncate">{step.detail || step.tool}</span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Tooltip label="Copy the answer as Markdown">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          } catch {
            toast.error("Clipboard is not available");
          }
        }}
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={copied ? "y" : "n"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.12 }}>
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          </motion.span>
        </AnimatePresence>
        {copied ? "Copied" : "Copy"}
      </button>
    </Tooltip>
  );
}

function AssistantAvatar() {
  return (
    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
      <Sparkles className="size-3.5" />
    </span>
  );
}

/**
 * The repositories an answer can cite code of, by knowledge base id: `orders-api/src/app.ts:42` in
 * an answer then opens that file on the git host. The commit is the one the answer's steps read the
 * code at, which can be newer than the pages; for a repository no step names, the commit of the pages.
 */
function useSourceRepos(steps: ChatStep[]): Record<string, SourceRepo> {
  const { data: kbs } = useKbs();
  // The steps of an answer being written grow; the commits they name change only with a new repository.
  const read = steps
    .filter((step) => step.kb && step.commit)
    .map((step) => `${step.kb}@${step.commit}`)
    .filter((entry, i, all) => all.indexOf(entry) === i)
    .join(" ");
  return useMemo(() => {
    const commits = new Map(read.split(" ").filter(Boolean).map((entry) => entry.split("@") as [string, string]));
    return Object.fromEntries(
      (kbs ?? [])
        .filter((kb) => kb.kind === "repo" && kb.repoUrl && (commits.has(kb.id) || kb.commitSha))
        .map((kb) => [kb.id, { url: kb.repoUrl!, sha: commits.get(kb.id) ?? kb.commitSha!, provider: kb.provider }]),
    );
  }, [kbs, read]);
}

/** The text of an answer while it arrives, with its code citations linked like those of a finished one. */
function StreamingAnswer({ text, steps }: { text: string; steps: ChatStep[] }) {
  const sourceRepos = useSourceRepos(steps);
  return (
    <Markdown base="" streaming sourceRepos={sourceRepos} className="prose-chat">
      {text}
    </Markdown>
  );
}

function Message({ message }: { message: ChatMessage }) {
  const models = useModels();
  const offered = useAskModels();
  const sourceRepos = useSourceRepos(message.steps);
  if (message.role === "user") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] leading-relaxed">{message.content}</div>
      </motion.div>
    );
  }
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="group flex gap-3">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <Steps steps={message.steps} />
        {message.content && (
          <Markdown base="" sourceRepos={sourceRepos} className="prose-chat">
            {message.content}
          </Markdown>
        )}
        {message.error &&
          (message.error === "Cancelled by user" ? (
            <p className="mt-2 text-[13px] italic text-muted-foreground">Stopped before the answer was finished.</p>
          ) : (
            <div className="mt-2 flex gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> {message.error}
            </div>
          ))}
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          {message.content && <CopyButton text={message.content} />}
          {/* Always shown: what an answer was written with and what it cost is for the asker to see, on a touch screen too. */}
          <span>
            {[
              message.model && (models.find(message.model)?.label ?? offered.find(message.model)?.label ?? message.model),
              message.effort && `${effortLabel(message.effort).toLowerCase()} effort`,
              formatDuration(message.durationMs),
              formatTokens(message.tokens),
              formatCost(message.costUsd),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

function ScopePicker({ kbs, scope, onChange }: { kbs: Kb[]; scope: string[]; onChange: (scope: string[]) => void }) {
  const label =
    scope.length === 0 ? "All knowledge bases" : scope.length === 1 ? (kbs.find((kb) => kb.id === scope[0])?.title ?? "1 knowledge base") : `${scope.length} knowledge bases`;
  return (
    <Popover>
      <PopoverTrigger render={<button className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" />}>
          <Library className="size-3.5 shrink-0" /> <span className="truncate">{label}</span>
        </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-[26rem] max-w-[calc(100vw-1.5rem)] p-2">
        <div className="px-1 pb-2 text-xs text-muted-foreground">Limit the answer to the knowledge bases you select.</div>
        <KbPicker
          kbs={kbs}
          selected={scope}
          onChange={onChange}
          autoFocus
          listClassName="h-72 max-h-[45vh]"
          emptySelectionHint="Nothing selected: all knowledge bases are used."
        />
      </PopoverContent>
    </Popover>
  );
}

/** Which model answers in this chat: the one Settings have for Ask, or one picked for this conversation. */
function ModelPicker({ model, onChange }: { model: string | null; onChange: (model: string | null) => void }) {
  const [open, setOpen] = useState(false);
  // Whoever may change Settings picks from what the backend offers; everyone else from the list Settings have.
  const free = useCan("settings.manage");
  const models = useModels();
  const offered = useAskModels();
  const { data: settings } = useSettings();
  const inherited = !free
    ? (offered.defaultModel ?? "Default model")
    : settings?.askModel
      ? (models.find(settings.askModel)?.label ?? settings.askModel)
      : (models.defaultModel ?? (models.selectionRequired ? "No model chosen" : "Default model"));
  const current: { value: string; label: string } | undefined = model ? (free ? models.find(model) : offered.find(model)) : undefined;
  const label = model ? (current?.label ?? model) : inherited;
  // The short list: version-less aliases where the backend has them, otherwise everything it offers.
  const aliases = models.models.filter((m) => m.alias);
  const options: { value: string; label: string; description: string }[] = !free ? offered.models : aliases.length > 0 ? aliases : models.models;
  const pick = (value: string | null) => {
    onChange(value);
    setOpen(false);
  };
  const row = "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent";
  const mark = (on: boolean) => <Check className={cn("mt-0.5 size-3.5 shrink-0 text-primary", !on && "invisible")} />;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button aria-label="Model" className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" />}>
          <Cpu className="size-3.5 shrink-0" /> <span className="max-w-40 truncate">{label}</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" />
        </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-72 p-1.5">
        <div className="px-2 py-1.5 text-xs text-muted-foreground">The model that answers in this chat. It can be changed between questions.</div>
        <div role="listbox" aria-label="Model" className="max-h-72 overflow-y-auto">
          <button role="option" aria-selected={!model} className={row} onClick={() => pick(null)}>
            {mark(!model)}
            <span className="min-w-0">
              {/* Settings are a page of those who may read them; to everyone else this is the default. */}
              <span className="block">{free ? "Same as Settings" : "Default"}</span>
              <span className="block truncate text-xs text-muted-foreground">{inherited}</span>
            </span>
          </button>
          {options.map((m) => (
            <button key={m.value} role="option" aria-selected={current?.value === m.value} className={row} onClick={() => pick(m.value)}>
              {mark(current?.value === m.value)}
              <span className="min-w-0">
                <span className="block">{m.label}</span>
                {m.description && <span className="block truncate text-xs text-muted-foreground">{m.description}</span>}
              </span>
            </button>
          ))}
          {model && !options.some((m) => m.value === current?.value) && (
            <div className={cn(row, "hover:bg-transparent")}>
              {mark(true)}
              <span className="min-w-0 truncate">{label}</span>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * How hard the model thinks in this chat: the level Settings have for Ask, or one picked for this
 * conversation. `levels` are the ones the chat's model takes; a model without levels has no picker.
 */
function EffortPicker({ effort, levels, onChange }: { effort: string | null; levels: string[]; onChange: (effort: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const { data: settings } = useSettings();
  if (levels.length === 0) return null;
  // A level the model does not take is not applied, so it is not shown as the choice either.
  const own = effort && levels.includes(effort) ? effort : null;
  const fromSettings = settings?.askEffort && levels.includes(settings.askEffort) ? settings.askEffort : null;
  const inherited = fromSettings ? effortLabel(fromSettings) : "The model's default";
  const label = own ? effortLabel(own) : fromSettings ? effortLabel(fromSettings) : "Default effort";
  const pick = (value: string | null) => {
    onChange(value);
    setOpen(false);
  };
  const row = "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent";
  const mark = (on: boolean) => <Check className={cn("mt-0.5 size-3.5 shrink-0 text-primary", !on && "invisible")} />;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button aria-label="Effort" className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" />}>
          <Gauge className="size-3.5 shrink-0" /> <span className="max-w-28 truncate">{label}</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" />
        </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-1.5">
        <div className="px-2 py-1.5 text-xs leading-relaxed text-muted-foreground">
          How much the model thinks before it answers. Higher levels are slower and use more tokens.
        </div>
        <div role="listbox" aria-label="Effort" className="max-h-72 overflow-y-auto">
          <button role="option" aria-selected={!own} className={row} onClick={() => pick(null)}>
            {mark(!own)}
            <span className="min-w-0">
              <span className="block">Same as Settings</span>
              <span className="block truncate text-xs text-muted-foreground">{inherited}</span>
            </span>
          </button>
          {levels.map((level) => (
            <button key={level} role="option" aria-selected={own === level} className={row} onClick={() => pick(level)}>
              {mark(own === level)}
              <span className="min-w-0">{effortLabel(level)}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface Pending {
  question: string;
  text: string;
  steps: ChatStep[];
}

export function ChatPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: chats = [] } = useChats();
  // Without the right to choose, an answer is written with the model and effort of Settings. The
  // model is any for whoever may change Settings, and one of the list Settings have for the others.
  const choosesModel = useCan("ask.model");
  const choosesEffort = useCan("ask.effort");
  const anyModel = useCan("settings.manage");
  const offered = useAskModels();
  const readsCode = useCan("code.read");
  const { data: allKbs = [] } = useKbs();
  const kbs = useMemo(() => allKbs.filter((kb) => kb.pageCount > 0), [allKbs]);
  const chat = useQuery({
    queryKey: ["chat", chatId],
    queryFn: () => api.chat(chatId!),
    enabled: !!chatId,
    // An answer started earlier (or in another tab) is still being written on the server: wait for it.
    refetchInterval: (query) => (query.state.data?.busy ? 2000 : false),
  });

  const [draft, setDraft] = useState("");
  const [newScope, setNewScope] = useState<string[]>([]);
  const [newModel, setNewModel] = useState<string | null>(null);
  const [newEffort, setNewEffort] = useState<string | null>(null);
  const models = useModels();
  const { data: settings } = useSettings();
  /** The levels of the model that answers: the chat's own, otherwise the one Settings have for Ask. */
  const effortsOf = (own: string | null) => models.effortsOf(own || settings?.askModel);
  const [pending, setPending] = useState<Pending | null>(null);
  const [listCollapsed, setListCollapsed] = usePersistentFlag("atlas.chat.list.collapsed");
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const input = useRef<HTMLTextAreaElement>(null);

  const scope = chatId ? (chat.data?.scope ?? []) : newScope;
  // A chat keeps what was chosen in it, but only a choice its owner may still make is applied, so
  // only that one is shown as the choice.
  const storedModel = chatId ? (chat.data?.model ?? null) : newModel;
  const model = storedModel && (anyModel || offered.models.some((m) => m.value === storedModel)) ? storedModel : null;
  const effort = !choosesEffort ? null : chatId ? (chat.data?.effort ?? null) : newEffort;

  const send = useCallback(
    async (id: string, text: string) => {
      const controller = new AbortController();
      abort.current = controller;
      stick.current = true;
      setPending({ question: text, text: "", steps: [] });
      try {
        await streamChat(
          id,
          text,
          (event) => {
            // The server names the chat after its first question as soon as it starts answering.
            if (event.type === "start") void queryClient.invalidateQueries({ queryKey: ["chats"] });
            else if (event.type === "delta") setPending((p) => p && { ...p, text: p.text + event.text });
            else if (event.type === "step") setPending((p) => p && { ...p, steps: [...p.steps, event.step] });
            else if (event.type === "error") toast.error("The agent could not answer", { description: event.message });
            else if (event.type === "done") {
              // Put the final message into the cache first so the streamed text is replaced without a flash.
              queryClient.setQueryData<ChatDetail>(["chat", id], (old) =>
                old
                  ? {
                      ...old,
                      ...event.chat,
                      messages: [
                        ...old.messages,
                        ...(old.messages.some((m) => m.role === "user" && m.content === text && m.createdAt >= event.chat.createdAt && old.messages.at(-1) === m)
                          ? []
                          : [{ id: `local-${Date.now()}`, role: "user" as const, content: text, steps: [], costUsd: null, tokens: null, durationMs: null, model: null, effort: null, error: null, createdAt: new Date().toISOString() }]),
                        event.message,
                      ],
                    }
                  : old,
              );
            }
          },
          controller.signal,
        );
      } catch (e) {
        if (!controller.signal.aborted) toast.error("Could not send the message", { description: (e as Error).message });
      } finally {
        abort.current = null;
        setPending(null);
        void queryClient.invalidateQueries({ queryKey: ["chat", id] });
        void queryClient.invalidateQueries({ queryKey: ["chats"] });
      }
    },
    [queryClient],
  );

  // A chat created from the empty state arrives here with its first question in router state.
  const initial = (location.state as { ask?: string } | null)?.ask;
  useEffect(() => {
    if (chatId && initial) {
      navigate(location.pathname, { replace: true, state: null });
      void send(chatId, initial);
    }
  }, [chatId, initial, navigate, location.pathname, send]);

  // Leaving the chat only stops reading the stream; the server finishes and stores the answer.
  useEffect(() => () => abort.current?.abort(), [chatId]);

  // Follow the stream while the reader is at the bottom; stop following once they scroll up.
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [pending?.text, pending?.steps.length, chat.data?.messages.length]);

  // A new chat is made with the choice as it is shown: a model that is no longer offered is not sent.
  const create = useMutation({
    mutationFn: (text: string) => api.createChat(newScope, model, effort).then((created) => ({ created, text })),
    onSuccess: ({ created, text }) => {
      void queryClient.invalidateQueries({ queryKey: ["chats"] });
      navigate(`/chat/${created.id}`, { state: { ask: text } });
    },
    onError: (e) => toast.error("Could not start a chat", { description: (e as Error).message }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.removeChat(id),
    onSuccess: (_r, id) => {
      void queryClient.invalidateQueries({ queryKey: ["chats"] });
      if (id === chatId) navigate("/chat");
    },
  });
  const setScope = (next: string[]) => {
    if (!chatId) return setNewScope(next);
    queryClient.setQueryData<ChatDetail>(["chat", chatId], (old) => (old ? { ...old, scope: next } : old));
    void api.updateChat(chatId, { scope: next });
  };
  /** Shows a choice at once and sends it; when the server refuses, the chat is shown as it really is. */
  const patchChat = (id: string, patch: { model?: string | null; effort?: string | null }, what: string) => {
    queryClient.setQueryData<ChatDetail>(["chat", id], (old) => (old ? { ...old, ...patch } : old));
    api.updateChat(id, patch).catch((e) => {
      toast.error(`Could not change the ${what}`, { description: (e as Error).message });
      void queryClient.invalidateQueries({ queryKey: ["chat", id] });
    });
  };
  const setModel = (next: string | null) => {
    // An effort picked for the previous model goes with it, unless the new model takes it too.
    const keepsEffort = !effort || effortsOf(next).includes(effort);
    if (!chatId) {
      setNewModel(next);
      if (!keepsEffort) setNewEffort(null);
    } else patchChat(chatId, keepsEffort ? { model: next } : { model: next, effort: null }, "model");
  };
  const setEffort = (next: string | null) => {
    if (!chatId) setNewEffort(next);
    else patchChat(chatId, { effort: next }, "effort");
  };

  const submit = (text = draft) => {
    const question = text.trim();
    if (!question || pending || create.isPending) return;
    setDraft("");
    if (chatId) void send(chatId, question);
    else create.mutate(question);
  };

  const suggestions = useMemo(() => {
    const scoped = scope.length > 0 ? kbs.filter((kb) => scope.includes(kb.id)) : kbs;
    const system = scoped.find((kb) => kb.kind === "system");
    const repo = scoped.find((kb) => kb.kind === "repo");
    return [
      repo && `Give me a high-level overview of ${repo.title}: what it does and how it is structured.`,
      repo && `Draw a diagram of the main components of ${repo.title} and how they interact.`,
      system && `How does a request flow end to end through ${system.title}? Show a sequence diagram.`,
      scoped.length > 1 && "Which of these repositories depend on each other, and through which interfaces?",
    ].filter((s): s is string => !!s);
  }, [kbs, scope]);

  const messages = chat.data?.messages ?? [];
  // Busy on the server but not streaming into this tab: the page was reopened mid-answer.
  const remoteBusy = !pending && !!chat.data?.busy;
  const busy = !!pending || create.isPending || remoteBusy;
  const empty = messages.length === 0 && !pending && !remoteBusy;
  // While streaming, the question is shown from local state until the server copy arrives.
  const showPendingQuestion = pending && !(messages.at(-1)?.role === "user" && messages.at(-1)?.content === pending.question);
  // What the conversation has cost so far, from what each answer says of itself. A backend may name
  // no price, and an answer that failed or was stopped names none: the sum is then a lower bound.
  const spent = useMemo(() => {
    const answers = messages.filter((m) => m.role === "assistant");
    const priced = answers.filter((m) => m.costUsd != null);
    const counted = answers.filter((m) => m.tokens);
    return {
      answers: answers.length,
      cost: priced.length > 0 ? priced.reduce((sum, m) => sum + m.costUsd!, 0) : null,
      partial: priced.length < answers.length,
      tokens: counted.length > 0 ? { input: counted.reduce((sum, m) => sum + m.tokens!.input, 0), output: counted.reduce((sum, m) => sum + m.tokens!.output, 0) } : null,
    };
  }, [messages]);

  return (
    <div className="flex h-full">
      {/* The chat list folds into a strip that keeps "New chat" at hand. */}
      <aside
        className={cn("flex shrink-0 flex-col overflow-hidden border-r transition-[width] duration-200 ease-out", listCollapsed ? "w-12" : "w-64")}
      >
        <div className={cn("flex items-center gap-2 p-3", listCollapsed ? "flex-col-reverse px-0" : "w-64")}>
          {listCollapsed ? (
            <Tooltip label="New chat" side="right">
              <Button variant="ghost" size="icon-sm" aria-label="New chat" onClick={() => (navigate("/chat"), input.current?.focus())}>
                <Plus />
              </Button>
            </Tooltip>
          ) : (
            <Button variant="outline" className="min-w-0 flex-1 justify-start" onClick={() => (navigate("/chat"), input.current?.focus())}>
              <Plus /> New chat
            </Button>
          )}
          <PanelToggle collapsed={listCollapsed} onToggle={() => setListCollapsed(!listCollapsed)} what="the chat list" side={listCollapsed ? "right" : "bottom"} />
        </div>
        <div className={cn("min-h-0 w-64 flex-1 overflow-y-auto px-2 pb-3", listCollapsed && "hidden")}>
          <AnimatePresence initial={false}>
            {chats.map((c) => (
              <motion.div key={c.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} className="group relative">
                <NavLink
                  to={`/chat/${c.id}`}
                  className={({ isActive }) =>
                    cn("block rounded-lg px-2.5 py-2 pr-8 transition-colors", isActive ? "bg-accent" : "hover:bg-accent/60")
                  }
                >
                  <span className="line-clamp-1 text-[13.5px] font-medium">{c.title}</span>
                  <span className="text-[11px] text-muted-foreground">{timeAgo(c.updatedAt)}</span>
                </NavLink>
                <button
                  onClick={() => remove.mutate(c.id)}
                  aria-label="Delete chat"
                  className="absolute right-1.5 top-2 grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          {chats.length === 0 && <p className="px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">Your conversations will appear here.</p>}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        {chatId && spent.answers > 0 && (
          <div className="flex items-center justify-between gap-4 border-b px-6 py-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate font-medium text-foreground">{chat.data?.title}</span>
            <Tooltip label={spent.cost == null ? "The agent backend names no price for its answers." : spent.partial ? "Not every answer has a price: one that failed or was stopped names none." : "What the agent backend says the answers of this chat cost."}>
              <span className="shrink-0">
                {[
                  `${spent.answers} ${spent.answers === 1 ? "answer" : "answers"}`,
                  formatTokens(spent.tokens),
                  spent.cost != null && `${spent.partial ? "at least " : ""}${formatCost(spent.cost)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </Tooltip>
          </div>
        )}
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className={cn("min-h-0 flex-1 overflow-y-auto", empty && "bg-contours")}
        >
          <div className="mx-auto max-w-4xl px-6 py-8">
            {chatId && chat.isLoading ? (
              <div className="grid place-items-center py-24">
                <Spinner className="size-5" />
              </div>
            ) : empty ? (
              <EmptyState icon={<MessagesSquare />} title="Ask the knowledge bases">
                {kbs.length === 0
                  ? "Generate at least one knowledge base first; then questions are answered from its pages."
                  : "An agent reads the relevant wiki pages and answers with links to them. Ask for a diagram when structure is the point."}
              </EmptyState>
            ) : (
              <div className="space-y-7">
                {messages.map((m) => (
                  <Message key={m.id} message={m} />
                ))}
                {remoteBusy && (
                  <div className="flex gap-3">
                    <AssistantAvatar />
                    <div className="flex items-center gap-2 pt-1 text-[13px]">
                      <Spinner className="size-3.5" /> <span className="shimmer-text">The agent is still writing this answer; it will appear here when finished.</span>
                    </div>
                  </div>
                )}
                {pending && (
                  <>
                    {showPendingQuestion && (
                      <div className="flex justify-end">
                        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] leading-relaxed">{pending.question}</div>
                      </div>
                    )}
                    <div className="flex gap-3">
                      <AssistantAvatar />
                      <div className="min-w-0 flex-1">
                        <Steps steps={pending.steps} live />
                        {pending.text && <StreamingAnswer text={pending.text} steps={pending.steps} />}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
            {empty && suggestions.length > 0 && (
              <div className="mx-auto -mt-6 grid max-w-2xl gap-2 sm:grid-cols-2">
                {suggestions.map((s, i) => (
                  <motion.button
                    key={s}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.06 }}
                    whileHover={{ y: -2 }}
                    onClick={() => submit(s)}
                    className="rounded-xl border bg-card p-3.5 text-left text-[13.5px] leading-snug shadow-soft transition-colors hover:border-primary/50"
                  >
                    {s}
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="border-t bg-background px-6 py-4">
          <div className="mx-auto max-w-4xl rounded-2xl border bg-card shadow-soft transition-shadow focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25">
            <textarea
              ref={input}
              autoFocus
              rows={1}
              value={draft}
              placeholder={kbs.length === 0 ? "Generate a knowledge base first…" : "Ask about architecture, flows, interfaces…"}
              disabled={kbs.length === 0}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                  (e.target as HTMLTextAreaElement).style.height = "auto";
                }
              }}
              className="block max-h-[200px] w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/70"
            />
            <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
              <div className="flex min-w-0 items-center gap-0.5">
                <ScopePicker kbs={kbs} scope={scope} onChange={setScope} />
                {choosesModel && (anyModel || offered.models.length > 0) && <ModelPicker model={model} onChange={setModel} />}
                {choosesEffort && <EffortPicker effort={effort} levels={effortsOf(model)} onChange={setEffort} />}
              </div>
              {pending || remoteBusy ? (
                <Button size="icon" variant="secondary" className="size-8 rounded-full" onClick={() => chatId && void api.stopChat(chatId)} aria-label="Stop">
                  <Square className="!size-3 fill-current" />
                </Button>
              ) : (
                <Button size="icon" variant="primary" className="size-8 rounded-full" disabled={!draft.trim() || busy} onClick={() => submit()} aria-label="Send">
                  <ArrowUp />
                </Button>
              )}
            </div>
          </div>
          <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-muted-foreground">
            {readsCode
              ? "Answers come from the generated knowledge bases and are checked against the code they were generated from."
              : "Answers come from the generated knowledge bases, not from the live code."}{" "}
            Enter to send, Shift+Enter for a new line.
          </p>
        </div>
      </section>
    </div>
  );
}
