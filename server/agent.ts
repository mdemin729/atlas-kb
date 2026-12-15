import type { AgentBackendId, AgentCheck, AgentPurpose, BackendInfo, ModelList } from "../shared/types.ts";
import { adkBackend } from "./agents/adk.ts";
import { claudeBackend } from "./agents/claude.ts";
import { opencodeBackend } from "./agents/opencode.ts";
import type { AgentBackend, AgentResult, AgentRun } from "./agents/types.ts";
import { getSettings } from "./db.ts";
import { record } from "./telemetry.ts";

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
 * The backend chosen in Settings, and the model and effort chosen there for this purpose, read
 * together. Writing the knowledge bases and answering in Ask each have a model and an effort of
 * their own, and neither is ever a fallback for the other. A caller that holds a session or a model
 * of its own takes this once and passes `backend` on to `runAgent`, so that a change in Settings
 * halfway cannot hand one backend's session to another.
 */
export function agentSelection(purpose: AgentPurpose): { backend: AgentBackendId; model: string | null; effort: string | null } {
  const settings = getSettings();
  const [model, effort] = purpose === "ask" ? [settings.askModel, settings.askEffort] : [settings.model, settings.effort];
  return { backend: (BACKENDS[settings.backend] ?? claudeBackend).id, model: model || null, effort: effort || null };
}

/**
 * Why no run for this purpose can start right now, as a sentence for the user; null when one can.
 * It is asked before a job is queued or a question is taken, so that a missing choice is reported at
 * once and not after a repository has been cloned. `ownModel` is the model a chat picked for itself.
 */
export function notReady(purpose: AgentPurpose, ownModel?: string | null): string | null {
  const { backend, model } = agentSelection(purpose);
  if (ownModel || model || !BACKENDS[backend].requiresModel?.()) return null;
  const where = purpose === "ask" ? "Ask" : "Knowledge bases";
  return `${BACKENDS[backend].label} has no default model. Choose one in Settings (Agent → ${where} → Model) first.`;
}

/**
 * Runs the agent on the backend, model and effort the run names. Without a backend it is the active
 * one, at its own default model: which of the models in Settings a run is for is its caller's to say.
 * `use` names what the run is for in the metrics (a job's type, "ask"); it changes nothing about the run.
 */
export async function runAgent(run: AgentRun, use: string = "other"): Promise<AgentResult> {
  const backend = run.backend ?? activeBackendId();
  const started = Date.now();
  // The backend names the model it really uses when the run starts.
  let model = typeof run.model === "string" ? run.model : null;
  const seconds = () => (Date.now() - started) / 1000;
  try {
    const result = await BACKENDS[backend].run({
      ...run,
      backend,
      onEvent(event) {
        if (event.type === "init") model = event.model;
        run.onEvent(event);
      },
    });
    record.agentRun({ use, backend, model, outcome: "ok", seconds: seconds(), tokens: result.tokens, costUsd: result.costUsd, turns: result.numTurns });
    return result;
  } catch (e) {
    record.agentRun({ use, backend, model, outcome: run.signal.aborted ? "cancelled" : "failed", seconds: seconds() });
    throw e;
  }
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

/** A one-turn round trip on the model and effort that runs for this purpose would use. */
export function checkAgent(purpose: AgentPurpose): Promise<AgentCheck> {
  const { backend, model, effort } = agentSelection(purpose);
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
