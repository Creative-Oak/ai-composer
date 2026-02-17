import type { Agent, OrchestratorEvent, ProviderId } from "../shared/contracts";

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
