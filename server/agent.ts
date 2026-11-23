import type { AgentBackendId, AgentCheck, BackendInfo, ModelList } from "../shared/types.ts";
import { adkBackend } from "./agents/adk.ts";
import { claudeBackend } from "./agents/claude.ts";
import { opencodeBackend } from "./agents/opencode.ts";
import type { AgentBackend, AgentResult, AgentRun } from "./agents/types.ts";
import { getSettings } from "./db.ts";

// The single place the rest of the app talks to an agent through. Jobs and chat call `runAgent`
// and see a small event stream and a final result; which harness does the work is a setting.
// A new harness is one module in `agents/` that implements `AgentBackend`, plus a line here;
// `agents/README.md` lists what that module has to get right.

export { AgentError } from "./agents/types.ts";
export type { AgentEvent, AgentResult, AgentRun } from "./agents/types.ts";

const BACKENDS: Record<AgentBackendId, AgentBackend> = {
  claude: claudeBackend,
  opencode: opencodeBackend,
  adk: adkBackend,
};

export const BACKEND_IDS = Object.keys(BACKENDS) as [AgentBackendId, ...AgentBackendId[]];

const activeBackend = (): AgentBackend => BACKENDS[getSettings().backend] ?? claudeBackend;

/** The backend chosen in Settings at this moment; a session id is only meaningful to the backend that made it. */
export const activeBackendId = (): AgentBackendId => activeBackend().id;

/**
 * The backend, model and effort chosen in Settings, read together. A caller that holds a session or
 * a model of its own takes this once and passes `backend` on to `runAgent`, so that a change in
 * Settings halfway cannot hand one backend's session to another.
 */
export function agentSelection(): { backend: AgentBackendId; model: string | null; effort: string | null } {
  const settings = getSettings();
  return { backend: (BACKENDS[settings.backend] ?? claudeBackend).id, model: settings.model || null, effort: settings.effort || null };
}

/**
 * Why no run can start right now, as a sentence for the user; null when one can. It is asked before
 * a job is queued or a question is taken, so that a missing choice is reported at once and not after
 * a repository has been cloned. `ownModel` is the model a chat picked for itself.
 */
export function notReady(ownModel?: string | null): string | null {
  const { backend, model } = agentSelection();
  if (ownModel || model || !BACKENDS[backend].requiresModel?.()) return null;
  return `${BACKENDS[backend].label} has no default model. Choose one in Settings (Agent → Model) first.`;
}

export function runAgent(run: AgentRun): Promise<AgentResult> {
  if (run.backend) return BACKENDS[run.backend].run(run);
  const { backend, model, effort } = agentSelection();
  return BACKENDS[backend].run({ ...run, backend, model: run.model || model, effort: run.effort?.length ? run.effort : effort });
}

/** Lets a backend free a session nobody will resume. Never fails: at worst the session stays where it is. */
export function disposeSession(backend: AgentBackendId, sessionId: string): void {
  void Promise.resolve()
    .then(() => BACKENDS[backend]?.disposeSession?.(sessionId))
    .catch(() => {});
}

/** The models of the active backend. Never fails: a list that cannot be loaded comes back empty, with the reason. */
export async function listModels(refresh = false): Promise<ModelList> {
  const backend = activeBackend();
  try {
    return await backend.listModels(refresh);
  } catch (e) {
    return {
      backend: backend.id,
      defaultModel: null,
      selectionRequired: backend.requiresModel?.() ?? false,
      // Typing an id is the way out while the list is unavailable.
      customAllowed: true,
      defaultEfforts: [],
      models: [],
      error: ((e as Error).message ?? String(e)).split("\n")[0].slice(0, 400),
    };
  }
}

export function checkAgent(): Promise<AgentCheck> {
  const { backend, model, effort } = agentSelection();
  return BACKENDS[backend].check(model, effort);
}

export const describeProvider = (): Promise<string> => activeBackend().describeProvider().catch(() => "unknown");

export function listBackends(): Promise<BackendInfo[]> {
  return Promise.all(
    Object.values(BACKENDS).map(async (backend) => ({
      id: backend.id,
      label: backend.label,
      version: await backend.version().catch(() => null),
    })),
  );
}
