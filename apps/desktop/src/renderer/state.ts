import type { Agent, OrchestratorEvent, ProviderId, UiSessionState, Workspace } from "../shared/contracts";

export interface CreateAgentFormState {
  providerId: ProviderId;
  name: string;
  cwd: string;
}

export function defaultCreateAgentForm(cwd: string): CreateAgentFormState {
  return {
    providerId: "codex",
    name: "codex-agent",
    cwd
  };
}

export function applyEventToAgents(agents: Agent[], event: OrchestratorEvent): Agent[] {
  if (event.type === "AgentStateChanged") {
    return agents.map((agent) => {
      if (agent.id !== event.agentId) {
        return agent;
      }
      return {
        ...agent,
        status: event.status,
        paneRef: event.paneRef ?? agent.paneRef
      };
    });
  }

  if (event.type === "PaneAttached") {
    return agents.map((agent) => {
      if (agent.id !== event.agentId) {
        return agent;
      }
      return {
        ...agent,
        paneRef: event.pane
      };
    });
  }

  if (event.type === "PaneDetached") {
    return agents.map((agent) => {
      if (agent.id !== event.agentId) {
        return agent;
      }
      return {
        ...agent,
        paneRef: undefined
      };
    });
  }

  return agents;
}

export function mergeUiSessionState(
  current: UiSessionState,
  workspace: Workspace | undefined,
  selectedAgentId: string | undefined
): UiSessionState {
  if (!workspace) {
    return current;
  }
  return {
    lastWorkspaceId: workspace.id,
    selectedAgentByWorkspace: {
      ...current.selectedAgentByWorkspace,
      [workspace.id]: selectedAgentId
    }
  };
}

export function resolvePreferredAgentId(
  sessionState: UiSessionState,
  workspaceId: string,
  agents: Agent[]
): string | undefined {
  const preferred = sessionState.selectedAgentByWorkspace[workspaceId];
  if (preferred && agents.some((agent) => agent.id === preferred)) {
    return preferred;
  }
  return agents[0]?.id;
}
