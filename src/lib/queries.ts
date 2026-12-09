import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { JobEvent, JobStatus } from "@shared/types";
import { useCan } from "./access";
import { api } from "./api";
import { withBase } from "./base";

// Server state lives in TanStack Query. Lists poll faster while something is running,
// so cards and the sidebar follow job progress without a dedicated push channel.

export function useKbs() {
  return useQuery({
    queryKey: ["kbs"],
    queryFn: api.kbs,
    refetchInterval: (query) => (query.state.data?.some((kb) => kb.activeJobId) ? 2500 : 20_000),
  });
}

export function useKb(id: string | undefined) {
  return useQuery({
    queryKey: ["kb", id],
    queryFn: () => api.kb(id!),
    enabled: !!id,
    refetchInterval: (query) => (query.state.data?.activeJobId ? 2500 : false),
  });
}

// A list the caller may not read is not asked for: it stays empty, and what is built on it is not shown.

export function useJobs() {
  const allowed = useCan("jobs.read");
  return useQuery({
    queryKey: ["jobs"],
    queryFn: api.jobs,
    enabled: allowed,
    refetchInterval: (query) =>
      query.state.data?.some((j) => j.status === "queued" || j.status === "running") ? 2500 : 20_000,
  });
}

export const useConnections = () => useQuery({ queryKey: ["connections"], queryFn: api.connections, enabled: useCan("connections.list") });
export const useSettings = () => useQuery({ queryKey: ["settings"], queryFn: api.settings, enabled: useCan("agent.read") });
export const useSystem = () => useQuery({ queryKey: ["system"], queryFn: api.system, staleTime: 60_000, enabled: useCan("agent.read") });
export const useChats = () => useQuery({ queryKey: ["chats"], queryFn: api.chats, enabled: useCan("ask") });
export const useUsers = () => useQuery({ queryKey: ["users"], queryFn: api.users, enabled: useCan("users.manage") });

/**
 * The models a chat of the caller may pick, for a caller who picks from the list Settings have.
 * Whoever may change Settings picks from everything the backend offers (`useModels`) and does not ask.
 */
export function useAskModels() {
  const free = useCan("settings.manage");
  const allowed = useCan("ask.model");
  const query = useQuery({ queryKey: ["ask-models"], queryFn: api.askModels, staleTime: 60_000, enabled: allowed && !free });
  const models = query.data?.models ?? [];
  /** Matches a value of the list, or the model id one of them stands for. */
  const find = (value: string | null | undefined) => {
    const wanted = value?.toLowerCase();
    return wanted ? models.find((m) => m.value.toLowerCase() === wanted || m.resolved?.toLowerCase() === wanted) : undefined;
  };
  return { models, find, defaultModel: query.data?.defaultModel ?? null };
}

/** The models the active agent backend offers on this machine. The list changes only with the backend. */
export function useModels() {
  const { data: settings } = useSettings();
  const queryKey = ["models", settings?.backend ?? null];
  const query = useQuery({ queryKey, queryFn: () => api.models(), staleTime: Infinity, enabled: !!settings });
  // The server answers for the backend that is active when it is asked; a list of another backend
  // (the setting changed on the way) is not shown as this one's.
  const list = query.data?.backend === settings?.backend ? query.data : undefined;
  const models = list?.models ?? [];
  /** Matches an alias, a full id, or the id an alias stands for; aliases are not case-sensitive. */
  const find = (value: string | null | undefined) => {
    const wanted = value?.toLowerCase();
    if (!wanted) return undefined;
    return (
      models.find((m) => m.value.toLowerCase() === wanted) ?? models.find((m) => m.alias && m.resolved?.toLowerCase() === wanted)
    );
  };
  /**
   * The effort levels of the model a run would use: the one named, otherwise the backend's default.
   * A model that is not in the list has none to offer. Settings have one model for the knowledge
   * bases and one for Ask, so a caller that falls back on Settings names the one it means.
   */
  const effortsOf = (model: string | null | undefined): string[] =>
    model ? (find(model)?.efforts ?? []) : (list?.defaultEfforts ?? []);
  return {
    ...query,
    models,
    find,
    effortsOf,
    defaultEfforts: list?.defaultEfforts ?? [],
    defaultModel: list?.defaultModel ?? null,
    selectionRequired: list?.selectionRequired ?? false,
    customAllowed: list?.customAllowed ?? true,
    /** Why the list is empty, stale or possibly incomplete, in the backend's words. */
    listError: list?.error ?? null,
    queryKey,
  };
}

/**
 * Live event log of a job over Server-Sent Events. The server replays what was
 * already logged, so opening the page mid-run shows the whole history.
 */
export function useJobEvents(jobId: string | null | undefined) {
  const [events, setEvents] = useState<JobEvent[]>([]);
  const [status, setStatus] = useState<JobStatus | "connecting">("connecting");
  const queryClient = useQueryClient();
  const seen = useRef(0);

  useEffect(() => {
    setEvents([]);
    setStatus("connecting");
    seen.current = 0;
    if (!jobId) return;
    const source = new EventSource(withBase(`/api/jobs/${jobId}/events`));
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as JobEvent;
      if (event.seq <= seen.current) return;
      seen.current = event.seq;
      setStatus((s) => (s === "connecting" ? "running" : s));
      setEvents((prev) => [...prev, event]);
    };
    source.addEventListener("end", (message) => {
      setStatus((JSON.parse((message as MessageEvent).data) as { status: JobStatus }).status);
      source.close();
      void queryClient.invalidateQueries({ queryKey: ["kbs"] });
      void queryClient.invalidateQueries({ queryKey: ["kb"] });
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    });
    return () => source.close();
  }, [jobId, queryClient]);

  return { events, status };
}

/** Re-renders every second while `active`, for elapsed-time counters. */
export function useTicker(active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [active]);
}
