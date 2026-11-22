import type { AgentBackendId, AgentCheck, BackendInfo, ModelList } from "../shared/types.ts";
import { adkBackend } from "./agents/adk.ts";
import { claudeBackend } from "./agents/claude.ts";
import { opencodeBackend } from "./agents/opencode.ts";
import type { AgentBackend, AgentResult, AgentRun } from "./agents/types.ts";
import { getSettings } from "./db.ts";

// The single place the rest of the app talks to an agent through. Jobs and chat call `runAgent`
// and see a small event stream and a final result; which harness does the work is a setting.
// A new harness is one module in `agents/` that implements `AgentBackend`, plus a line here.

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

export function runAgent(run: AgentRun): Promise<AgentResult> {
  return activeBackend().run({ ...run, model: run.model || getSettings().model || null });
}

export const listModels = (): Promise<ModelList> => activeBackend().listModels();

export const checkAgent = (): Promise<AgentCheck> => activeBackend().check(getSettings().model || null);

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
